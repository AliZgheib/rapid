"""Endpoints for the REAL Windsor map: streets with risk, incidents, and click snapping.

The home page still uses the mock map. These feed the /map page.
"""

import csv
import json
from functools import lru_cache

from typing import Literal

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


@lru_cache(maxsize=1)
def _incidents() -> tuple[list[str], list[list]]:
    """Incidents inside the map area: categories, and [lat, lon, category index, 'YYYY-MM']."""
    path = DATA / "windsor_incidents.csv"
    if not path.exists():
        raise FileNotFoundError(path)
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
    try:
        categories, rows = _incidents()
    except FileNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="windsor_incidents.csv is missing. Run scripts/pull_incident_data.py first.",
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
