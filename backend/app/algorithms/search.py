"""Shared graph search, route costs, and result metrics."""

import heapq
import math
from collections.abc import Callable, Hashable, Mapping, Sequence
from itertools import count
from time import perf_counter
from typing import Literal, TypedDict

Objective = Literal["shortest", "safest"]
RISK_WEIGHT = 1.0
MockEdge = tuple[Hashable, Hashable, float]
StoredEdge = tuple[Hashable, Hashable, float, float]
StreetEdge = MockEdge | StoredEdge


class RouteMetrics(TypedDict):
    nodes_examined: int
    route_length: float
    mean_edge_risk: float
    risk_exposure: float
    objective_cost: float
    run_time_ms: float


class SearchResult(TypedDict):
    visited: list[Hashable]
    path: list[Hashable]
    cost: float
    metrics: RouteMetrics


def edge_cost(
    length: float,
    risk: float,
    objective: Objective,
    risk_weight: float = RISK_WEIGHT,
) -> float:
    if objective == "shortest":
        return length
    return length * (1 + risk_weight * risk)


def best_first_search(
    start: Hashable,
    goal: Hashable,
    objective: Objective,
    nodes: Mapping[Hashable, tuple[float, float]],
    streets: Sequence[StreetEdge],
    heuristic: Callable[[Hashable], float],
    *,
    directed: bool = False,
    risk_weight: float = RISK_WEIGHT,
) -> SearchResult:
    """Run a best-first search using the supplied admissible heuristic."""
    if start not in nodes or goal not in nodes:
        raise ValueError(f"Unknown start or goal: {start!r}, {goal!r}")
    if objective not in ("shortest", "safest"):
        raise ValueError(f"Unsupported objective: {objective!r}")
    if risk_weight < 0:
        raise ValueError("Risk weight must be non-negative")

    adjacency: dict[Hashable, list[tuple[Hashable, float, float]]] = {
        node: [] for node in nodes
    }
    edge_data: dict[tuple[Hashable, Hashable], tuple[float, float]] = {}
    for street in streets:
        first, second = street[0], street[1]
        if first not in nodes or second not in nodes:
            raise ValueError(f"Street references an unknown node: {first!r}, {second!r}")
        if len(street) == 4:
            length, risk = street[2], street[3]
        else:
            length = math.dist(nodes[first], nodes[second])
            risk = street[2]
        if length < 0:
            raise ValueError("Street length must be non-negative")
        if not 0 <= risk <= 1:
            raise ValueError(f"Street risk must be normalized to [0, 1]: {risk!r}")

        adjacency[first].append((second, length, risk))
        edge_data[(first, second)] = (length, risk)
        if not directed:
            adjacency[second].append((first, length, risk))
            edge_data[(second, first)] = (length, risk)

    started_at = perf_counter()
    sequence = count()
    frontier = [(heuristic(start), next(sequence), 0.0, start)]
    best_cost = {start: 0.0}
    parents: dict[Hashable, Hashable] = {}
    visited: list[Hashable] = []

    while frontier:
        _, _, queued_cost, current = heapq.heappop(frontier)
        if queued_cost > best_cost[current]:
            continue

        visited.append(current)
        if current == goal:
            path = [goal]
            while path[-1] != start:
                path.append(parents[path[-1]])
            path.reverse()

            path_edges = [edge_data[(a, b)] for a, b in zip(path, path[1:])]
            route_length = sum(length for length, _ in path_edges)
            mean_edge_risk = (
                sum(risk for _, risk in path_edges) / len(path_edges)
                if path_edges
                else 0.0
            )
            risk_exposure = sum(
                length * risk for length, risk in path_edges
            )
            objective_cost = route_length + risk_weight * risk_exposure
            elapsed_ms = (perf_counter() - started_at) * 1000
            return {
                "visited": visited,
                "path": path,
                "cost": queued_cost,
                "metrics": {
                    "nodes_examined": len(visited),
                    "route_length": round(route_length, 3),
                    "mean_edge_risk": round(mean_edge_risk, 3),
                    "risk_exposure": round(risk_exposure, 3),
                    "objective_cost": round(objective_cost, 3),
                    "run_time_ms": round(elapsed_ms, 3),
                },
            }

        for neighbor, length, risk in adjacency[current]:
            candidate_cost = queued_cost + edge_cost(
                length, risk, objective, risk_weight
            )
            if candidate_cost >= best_cost.get(neighbor, math.inf):
                continue
            best_cost[neighbor] = candidate_cost
            parents[neighbor] = current
            priority = candidate_cost + heuristic(neighbor)
            heapq.heappush(
                frontier,
                (priority, next(sequence), candidate_cost, neighbor),
            )

    raise ValueError(f"No route found from {start!r} to {goal!r}")
