"""Dijkstra (uniform-cost) search for shortest and risk-adjusted routes."""

from collections.abc import Mapping, Sequence

from app.algorithms.search import Objective, SearchResult, best_first_search
from app.graph.mock_graph import NODES, STREETS


def dijkstra(
    start: str,
    goal: str,
    objective: Objective = "safest",
    nodes: Mapping[str, tuple[float, float]] = NODES,
    streets: Sequence[tuple[str, str, float]] = STREETS,
) -> SearchResult:
    """Find an optimal route using accumulated cost as the queue priority."""
    return best_first_search(
        start,
        goal,
        objective,
        nodes,
        streets,
        heuristic=lambda _node: 0.0,
    )
