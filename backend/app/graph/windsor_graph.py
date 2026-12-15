"""The real Windsor street map with a risk score on every street.

Built from the files in `data/` (see `scripts/` for how they are made):
    windsor_streets.json   intersections and streets from OpenStreetMap
    windsor_risk.json      a risk from 0 to 1 per street, from police incidents

Use `load_graph()` in an algorithm file. Nothing here is wired into the API yet,
because the API and the front end still run on the mock map.
"""

import json
import math
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data"
EARTH_RADIUS_M = 6_371_000.0


@dataclass
class Street:
    to: int
    length: float  # meters
    risk: float  # 0 (safe) to 1 (risky)
    name: str | None = None


@dataclass
class Graph:
    # intersection id -> (lat, lon)
    nodes: dict[int, tuple[float, float]] = field(default_factory=dict)
    # intersection id -> streets that leave it (one-way streets appear in one direction only)
    adjacency: dict[int, list[Street]] = field(default_factory=dict)

    def neighbors(self, node: int) -> list[Street]:
        return self.adjacency.get(node, [])

    def distance_m(self, a: int, b: int) -> float:
        """Straight-line distance in meters. Never longer than any route, so A* can use it."""
        (lat1, lon1), (lat2, lon2) = self.nodes[a], self.nodes[b]
        p1, p2 = math.radians(lat1), math.radians(lat2)
        dp, dl = p2 - p1, math.radians(lon2 - lon1)
        h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
        return 2 * EARTH_RADIUS_M * math.asin(math.sqrt(h))

    def distance_m_to(self, node: int, lat: float, lon: float) -> float:
        """Distance in meters from an intersection to any point."""
        nlat, nlon = self.nodes[node]
        dy = (lat - nlat) * 111_320.0
        dx = (lon - nlon) * 111_320.0 * math.cos(math.radians(lat))
        return math.hypot(dx, dy)

    def nearest_node(self, lat: float, lon: float) -> int:
        """The intersection closest to a point, for turning a place into a start or goal."""
        return min(self.nodes, key=lambda n: (self.nodes[n][0] - lat) ** 2
                   + ((self.nodes[n][1] - lon) * math.cos(math.radians(lat))) ** 2)


@lru_cache(maxsize=1)
def load_graph() -> Graph:
    streets = json.loads((DATA / "windsor_streets.json").read_text(encoding="utf-8"))
    risks = json.loads((DATA / "windsor_risk.json").read_text(encoding="utf-8"))["edges"]

    graph = Graph(nodes={n["id"]: (n["lat"], n["lon"]) for n in streets["nodes"]})
    # The two files list the streets in the same order.
    best: dict[tuple[int, int], Street] = {}
    for e, r in zip(streets["edges"], risks):
        assert (e["from"], e["to"]) == (r["from"], r["to"]), "street and risk files are out of step"
        street = Street(to=e["to"], length=e["length"], risk=r["risk"], name=e["name"])
        key = (e["from"], e["to"])
        # Two streets can join the same pair of intersections. Keep the shorter one.
        if key not in best or street.length < best[key].length:
            best[key] = street
    for (u, _), street in best.items():
        graph.adjacency.setdefault(u, []).append(street)
    return graph
