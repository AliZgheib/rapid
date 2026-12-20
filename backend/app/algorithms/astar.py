"""A* search for shortest and risk-adjusted routes on the street graph."""

import math
from collections.abc import Mapping, Sequence

from app.algorithms.search import Objective, SearchResult, best_first_search
from app.graph.mock_graph import NODES, STREETS


def a_star(
    start: str,
    goal: str,
    objective: Objective = "safest",
    nodes: Mapping[str, tuple[float, float]] = NODES,
    streets: Sequence[tuple[str, str, float]] = STREETS,
) -> SearchResult:
    """Find an optimal route; average risk is reported, not optimized directly."""
    return best_first_search(
        start,
        goal,
        objective,
        nodes,
        streets,
        heuristic=lambda node: math.dist(nodes[node], nodes[goal]),
    )
