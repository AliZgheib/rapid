"""Dijkstra (uniform-cost) search for shortest and risk-adjusted routes."""

from collections.abc import Mapping, Sequence

from app.algorithms.search import Objective, SearchResult, best_first_search
from app.graph.mock_graph import NODES, STREETS
from app.graph.windsor_graph import Graph, load_graph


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


def dijkstra_windsor(
    start: int,
    goal: int,
    objective: Objective = "safest",
    graph: Graph | None = None,
    risk_weight: float = 1.0,
) -> SearchResult:
    """Find an optimal route on the directed real Windsor street graph."""
    graph = graph or load_graph()
    streets = [
        (u, street.to, street.length, street.risk)
        for u, outgoing in graph.adjacency.items()
        for street in outgoing
    ]
    return best_first_search(
        start,
        goal,
        objective,
        graph.nodes,
        streets,
        heuristic=lambda _node: 0.0,
        directed=True,
        risk_weight=risk_weight,
    )
