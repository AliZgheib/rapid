"""MOCK street map used until the real map and risk scores exist.

A small grid of 20 intersections. Each street has a risk between 0 (safe) and 1 (risky).
Replace this file with the real map loader when that work starts.
"""

import math

START = "d0"
GOAL = "a4"

# Intersection id -> (x, y). Rows a to d go top to bottom, columns 0 to 4 left to right.
NODES: dict[str, tuple[float, float]] = {
    "a0": (1.0, 1.8), "a1": (2.3, 1.65), "a2": (3.5, 1.85), "a3": (4.7, 1.65), "a4": (5.85, 1.75),
    "b0": (1.1, 2.7), "b1": (2.2, 2.6), "b2": (3.4, 2.7), "b3": (4.6, 2.55), "b4": (5.8, 2.75),
    "c0": (1.0, 3.55), "c1": (2.3, 3.5), "c2": (3.5, 3.55), "c3": (4.7, 3.45), "c4": (5.85, 3.6),
    "d0": (1.05, 4.4), "d1": (2.25, 4.3), "d2": (3.45, 4.4), "d3": (4.65, 4.35), "d4": (5.8, 4.4),
}

LOW, MEDIUM, HIGH = 0.1, 0.5, 0.9

# (intersection, intersection, risk)
STREETS: list[tuple[str, str, float]] = [
    ("a0", "a1", LOW), ("a1", "a2", MEDIUM), ("a2", "a3", MEDIUM), ("a3", "a4", LOW),
    ("b0", "b1", HIGH), ("b1", "b2", HIGH), ("b2", "b3", HIGH), ("b3", "b4", LOW),
    ("c0", "c1", MEDIUM), ("c1", "c2", HIGH), ("c2", "c3", HIGH), ("c3", "c4", MEDIUM),
    ("d0", "d1", LOW), ("d1", "d2", LOW), ("d2", "d3", LOW), ("d3", "d4", LOW),
    ("a0", "b0", LOW), ("b0", "c0", MEDIUM), ("c0", "d0", LOW),
    ("a1", "b1", MEDIUM), ("b1", "c1", HIGH), ("c1", "d1", LOW),
    ("a2", "b2", MEDIUM), ("b2", "c2", HIGH), ("c2", "d2", LOW),
    ("a3", "b3", MEDIUM), ("b3", "c3", HIGH), ("c3", "d3", LOW),
    ("a4", "b4", LOW), ("b4", "c4", LOW), ("c4", "d4", LOW),
]


def street_length(a: str, b: str) -> float:
    (x1, y1), (x2, y2) = NODES[a], NODES[b]
    return math.hypot(x2 - x1, y2 - y1)


def street_risk(a: str, b: str) -> float:
    for u, v, risk in STREETS:
        if {u, v} == {a, b}:
            return risk
    raise KeyError(f"no street between {a} and {b}")


def graph_payload() -> dict:
    return {
        "mock": True,
        "start": START,
        "goal": GOAL,
        "nodes": [{"id": i, "x": x, "y": y} for i, (x, y) in NODES.items()],
        "streets": [
            {"from": a, "to": b, "length": round(street_length(a, b), 3), "risk": r}
            for a, b, r in STREETS
        ],
    }
