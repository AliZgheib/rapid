"""Give every street segment a risk score between 0 (safe) and 1 (risky).

Inputs (made by the two pull scripts):
    app/graph/data/windsor_streets.json
    app/graph/data/windsor_incidents.csv

Output:
    app/graph/data/windsor_risk.json

Method:
  1. Keep incidents whose category is in WEIGHTS (traffic and fraud are left out
     because they do not describe danger on a street).
  2. Assign each incident to the nearest street segment, if one is within
     MAX_SNAP_M meters. Each segment is treated as a straight line between its
     two intersections. Incidents farther than that are ignored.
  3. Segment score = sum of incident weights / segment length in km. Segments
     shorter than MIN_LENGTH_M count as MIN_LENGTH_M, so a tiny segment is not
     rated extreme because of one incident.
  4. risk = min(1, score / P95), where P95 is the 95th percentile of the scores
     of segments that have at least one incident. The two directions of a street
     share one risk.

Run (standard library only):

    python scripts/compute_risk.py
"""

import csv
import json
import math
from collections import defaultdict
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "app" / "graph" / "data"

# How serious each category is. Change these to change the risk model.
WEIGHTS = {
    "Robbery": 3,
    "Assault": 3,
    "Sexual Violations": 3,
    "Offensive Weapons": 3,
    "Arson": 2,
    "Break and Enter": 2,
    "Threats/Harassment": 2,
    "Controlled Drug": 1,
    "Theft": 1,
    "Mischief": 1,
    "Possession Stolen Property": 1,
    "Impaired Operation Motor Veh": 1,
}

MAX_SNAP_M = 50
MIN_LENGTH_M = 50
CELL_M = 100


def main() -> None:
    streets = json.loads((DATA / "windsor_streets.json").read_text(encoding="utf-8"))
    lat0 = streets["center"]["lat"]
    lon0 = streets["center"]["lon"]
    m_per_lat = 111_320.0
    m_per_lon = 111_320.0 * math.cos(math.radians(lat0))

    def to_xy(lat: float, lon: float) -> tuple[float, float]:
        return (lon - lon0) * m_per_lon, (lat - lat0) * m_per_lat

    xy = {n["id"]: to_xy(n["lat"], n["lon"]) for n in streets["nodes"]}

    # One entry per undirected street (the file has both directions).
    segments: dict[tuple[int, int], float] = {}
    for e in streets["edges"]:
        key = tuple(sorted((e["from"], e["to"])))
        segments[key] = max(segments.get(key, 0.0), e["length"])

    # Grid index: cell -> segments whose bounding box touches the cell.
    grid: dict[tuple[int, int], list[tuple[int, int]]] = defaultdict(list)
    for key in segments:
        (x1, y1), (x2, y2) = xy[key[0]], xy[key[1]]
        pad = MAX_SNAP_M
        for cx in range(int((min(x1, x2) - pad) // CELL_M), int((max(x1, x2) + pad) // CELL_M) + 1):
            for cy in range(int((min(y1, y2) - pad) // CELL_M), int((max(y1, y2) + pad) // CELL_M) + 1):
                grid[(cx, cy)].append(key)

    def distance(px: float, py: float, key: tuple[int, int]) -> float:
        (x1, y1), (x2, y2) = xy[key[0]], xy[key[1]]
        dx, dy = x2 - x1, y2 - y1
        t = 0.0 if dx == dy == 0 else max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)))
        return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))

    weighted = defaultdict(float)
    counts = defaultdict(int)
    used = skipped_category = far = 0
    with (DATA / "windsor_incidents.csv").open(encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            weight = WEIGHTS.get(row["category"])
            if weight is None:
                skipped_category += 1
                continue
            px, py = to_xy(float(row["lat"]), float(row["lon"]))
            candidates = grid.get((int(px // CELL_M), int(py // CELL_M)), [])
            best, best_d = None, MAX_SNAP_M
            for key in candidates:
                d = distance(px, py, key)
                if d <= best_d:
                    best, best_d = key, d
            if best is None:
                far += 1
                continue
            weighted[best] += weight
            counts[best] += 1
            used += 1

    score = {k: weighted[k] / (max(segments[k], MIN_LENGTH_M) / 1000) for k in weighted}
    ranked = sorted(score.values())
    p95 = ranked[int(0.95 * (len(ranked) - 1))]

    risk = {k: round(min(1.0, score.get(k, 0.0) / p95), 3) for k in segments}

    edges = [
        {"from": e["from"], "to": e["to"],
         "risk": risk[tuple(sorted((e["from"], e["to"])))],
         "incidents": counts.get(tuple(sorted((e["from"], e["to"]))), 0)}
        for e in streets["edges"]
    ]
    payload = {
        "weights": WEIGHTS,
        "max_snap_m": MAX_SNAP_M,
        "min_length_m": MIN_LENGTH_M,
        "p95_score": round(p95, 2),
        "incidents_used": used,
        "edges": edges,
    }
    (DATA / "windsor_risk.json").write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")

    values = list(risk.values())
    print(f"incidents used {used}, left out by category {skipped_category}, farther than {MAX_SNAP_M} m {far}")
    print(f"{len(segments)} streets, {len(score)} with at least one incident, P95 score {p95:.1f}")
    print(f"risk > 0: {sum(v > 0 for v in values)}, risk = 1: {sum(v == 1 for v in values)}, "
          f"mean {sum(values) / len(values):.3f}")


if __name__ == "__main__":
    main()
