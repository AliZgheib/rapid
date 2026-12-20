"""A* search for shortest and risk-adjusted routes on the street graph."""

import math
from collections.abc import Callable, Mapping, Sequence

from app.algorithms.search import Objective, SearchResult, best_first_search
from app.graph.mock_graph import NODES, STREETS
from app.graph.windsor_graph import Graph, load_graph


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


def windsor_geographic_heuristic(
    graph: Graph,
    goal: int,
    objective: Objective,
) -> Callable[[int], float]:
    """Return a lower bound on remaining Windsor route cost in meters."""
    if objective not in ("shortest", "safest"):
        raise ValueError(f"Unsupported objective: {objective!r}")

    def heuristic(node: int) -> float:
        return graph.distance_m(node, goal)

    return heuristic


def a_star_windsor(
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
        heuristic=windsor_geographic_heuristic(graph, goal, objective),
        directed=True,
        risk_weight=risk_weight,
    )
