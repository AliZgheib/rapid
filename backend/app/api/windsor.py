"""Endpoints for the REAL Windsor map: streets with risk, incidents, and click snapping.

The home page still uses the mock map. These feed the /map page.
"""

import csv
import json
import urllib.parse
from functools import lru_cache
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException

from app.algorithms.astar import a_star_windsor
from app.algorithms.dijkstra import dijkstra_windsor
from app.graph.windsor_graph import DATA, load_graph

router = APIRouter(prefix="/windsor")


@lru_cache(maxsize=1)
def _streets() -> list[list]:
    """One entry per street: [lat1, lon1, lat2, lon2, risk, name]."""
    graph = load_graph()
    seen: set[tuple[int, int]] = set()
    out: list[list] = []
    for u, streets in graph.adjacency.items():
        for s in streets:
            key = (min(u, s.to), max(u, s.to))
            if key in seen:
                continue
            seen.add(key)
            (la1, lo1), (la2, lo2) = graph.nodes[u], graph.nodes[s.to]
            out.append([la1, lo1, la2, lo2, s.risk, s.name])
    return out


def _fetch_incidents_from_api() -> None:
    """Fetch incidents from Windsor Police ArcGIS API and save to CSV."""
    path = DATA / "windsor_incidents.csv"
    path.parent.mkdir(parents=True, exist_ok=True)

    LAYER = "https://services5.arcgis.com/QFS1kYToUwENLBg0/arcgis/rest/services/Incident_Reporting/FeatureServer/0/query"
    PAGE = 2000

    rows = []
    offset = 0

    with httpx.Client(timeout=60) as client:
        while True:
            params = {
                "where": "1=1",
                "outFields": "OBJECTID,occ_num,incident_datetime,category,location_block",
                "outSR": 4326,
                "orderByFields": "OBJECTID ASC",
                "resultOffset": offset,
                "resultRecordCount": PAGE,
                "f": "json",
            }

            try:
                res = client.get(LAYER, params=params)
                res.raise_for_status()
                data = res.json()
            except Exception as e:
                print(f"Warning: Could not fetch incidents from ArcGIS API (offset {offset}): {e}")
                if not rows:
                    raise
                break

            if not data.get("features"):
                break

            for feature in data["features"]:
                attrs = feature["attributes"]
                geom = feature.get("geometry", {})
                if not geom:
                    continue

                incident_time = attrs.get("incident_datetime")
                if isinstance(incident_time, (int, float)):
                    from datetime import datetime, timezone
                    incident_time = datetime.fromtimestamp(incident_time / 1000, tz=timezone.utc).isoformat()

                rows.append({
                    "occ_num": attrs.get("occ_num", ""),
                    "datetime_utc": incident_time or "",
                    "category": attrs.get("category", ""),
                    "location_block": attrs.get("location_block", ""),
                    "lat": geom.get("y", 0),
                    "lon": geom.get("x", 0),
                })

            offset += PAGE
            if len(data.get("features", [])) < PAGE:
                break

    with path.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=["occ_num", "datetime_utc", "category", "location_block", "lat", "lon"])
        writer.writeheader()
        writer.writerows(rows)

    print(f"Fetched {len(rows)} incidents to {path}")


@lru_cache(maxsize=1)
def _incidents() -> tuple[list[str], list[list]]:
    """Incidents inside the map area: categories, and [lat, lon, category index, 'YYYY-MM']."""
    path = DATA / "windsor_incidents.csv"

    if not path.exists():
        try:
            _fetch_incidents_from_api()
        except Exception as e:
            print(f"Error fetching incidents: {e}")
            return [], []

    meta = json.loads((DATA / "windsor_streets.json").read_text(encoding="utf-8"))
    lats = [n["lat"] for n in meta["nodes"]]
    lons = [n["lon"] for n in meta["nodes"]]
    south, north, west, east = min(lats), max(lats), min(lons), max(lons)

    categories: list[str] = []
    rows: list[list] = []
    with path.open(encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            lat, lon = float(r["lat"]), float(r["lon"])
            if not (south <= lat <= north and west <= lon <= east):
                continue
            if r["category"] not in categories:
                categories.append(r["category"])
            # The case number and the block address are left out on purpose.
            rows.append([lat, lon, categories.index(r["category"]), r["datetime_utc"][:7]])
    return categories, rows


@router.get("/graph")
def windsor_graph() -> dict:
    """Every street as a line between two intersections, with its risk."""
    graph = load_graph()
    lats = [lat for lat, _ in graph.nodes.values()]
    lons = [lon for _, lon in graph.nodes.values()]
    return {
        "bounds": [[min(lats), min(lons)], [max(lats), max(lons)]],
        "nodes": {node: [lat, lon] for node, (lat, lon) in graph.nodes.items()},
        "streets": _streets(),
    }


@router.get("/incidents")
def windsor_incidents() -> dict:
    """Police-reported incidents inside the map area (approximate, block level)."""
    categories, rows = _incidents()
    if not rows:
        raise HTTPException(
            status_code=503,
            detail="Incident data could not be loaded. The service may be temporarily unavailable.",
        )
    return {"categories": categories, "incidents": rows}


@router.get("/route")
def windsor_route(
    start: int,
    goal: int,
    objective: Literal["shortest", "safest"] = "safest",
    algorithm: Literal["astar", "dijkstra"] = "astar",
    risk_weight: float = 1.0,
) -> dict:
    """Run A* between two Windsor intersections."""
    graph = load_graph()
    if start not in graph.nodes or goal not in graph.nodes:
        raise HTTPException(status_code=404, detail="Unknown Windsor intersection")
    if risk_weight < 0:
        raise HTTPException(status_code=422, detail="Risk weight must be non-negative")

    result = (
        dijkstra_windsor(start, goal, objective, graph, risk_weight)
        if algorithm == "dijkstra"
        else a_star_windsor(start, goal, objective, graph, risk_weight)
    )
    return {
        "algorithm": algorithm,
        "objective": objective,
        "risk_weight": risk_weight,
        "start": start,
        "goal": goal,
        "visited": result["visited"],
        "path": result["path"],
        "metrics": result["metrics"],
    }


@router.get("/nearest")
def windsor_nearest(lat: float, lon: float) -> dict:
    """The intersection closest to a clicked point."""
    graph = load_graph()
    node = graph.nearest_node(lat, lon)
    nlat, nlon = graph.nodes[node]
    return {"node": node, "lat": nlat, "lon": nlon, "distance_m": round(graph.distance_m_to(node, lat, lon))}
