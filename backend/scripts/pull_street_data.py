"""Download the Windsor street network from OpenStreetMap and save it as JSON.

Run it once (needs the `osmnx` package, which the API itself does not need):

    pip install osmnx
    python scripts/pull_street_data.py

Output: app/graph/data/windsor_streets.json

Each intersection is a node (id, lat, lon). Each street segment is an edge
(from, to, length in meters, name, road type). Risk scores are NOT in this file.
They are added separately from the incident data.
"""

import json
from pathlib import Path

import osmnx as ox

# Between the University of Windsor campus and downtown Windsor. The circle is cut
# to the City of Windsor boundary below, so Detroit across the river is left out.
CENTER = (42.3000, -83.0500)
RADIUS_M = 4000
PLACE = "Windsor, Ontario, Canada"

OUT = Path(__file__).resolve().parent.parent / "app" / "graph" / "data" / "windsor_streets.json"


def first(value):
    """OSM sometimes returns a list when a segment has several values."""
    return value[0] if isinstance(value, list) else value


def main() -> None:
    graph = ox.graph_from_point(CENTER, dist=RADIUS_M, network_type="drive", simplify=True)
    graph = ox.project_graph(graph, to_latlong=True)

    # Keep only the streets inside the City of Windsor (drops Detroit and the river crossings).
    boundary = ox.geocode_to_gdf(PLACE).geometry.iloc[0]
    graph = ox.truncate.truncate_graph_polygon(graph, boundary)

    # Keep one connected network so every start and goal has a route.
    graph = ox.truncate.largest_component(graph, strongly=True)

    nodes = [
        {"id": int(n), "lat": round(d["y"], 6), "lon": round(d["x"], 6)}
        for n, d in graph.nodes(data=True)
    ]
    edges = [
        {
            "from": int(u),
            "to": int(v),
            "length": round(float(d["length"]), 1),
            "name": first(d.get("name")),
            "highway": first(d.get("highway")),
            "oneway": bool(d.get("oneway", False)),
        }
        for u, v, d in graph.edges(data=True)
    ]

    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "source": "OpenStreetMap via OSMnx",
        "center": {"lat": CENTER[0], "lon": CENTER[1]},
        "radius_m": RADIUS_M,
        "nodes": nodes,
        "edges": edges,
    }
    OUT.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    print(f"{len(nodes)} intersections, {len(edges)} street segments -> {OUT}")


if __name__ == "__main__":
    main()
