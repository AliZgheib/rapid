"""Map and route endpoints for the home page animation (the small example map)."""

from typing import Literal

from fastapi import APIRouter

from app.algorithms.astar import a_star
from app.algorithms.dijkstra import dijkstra
from app.graph.mock_graph import GOAL, START, graph_payload

router = APIRouter()


@router.get("/graph")
def get_graph() -> dict:
    """The street map: intersections and streets with a length and a risk."""
    return graph_payload()


@router.get("/route")
def get_route(
    algorithm: Literal["dijkstra", "astar"] = "dijkstra",
    objective: Literal["shortest", "safest"] = "safest",
) -> dict:
    """Run one algorithm and return what it visited, the route it found and the metrics."""
    result = (
        dijkstra(START, GOAL, objective)
        if algorithm == "dijkstra"
        else a_star(START, GOAL, objective)
    )
    return {
        "mock": False,
        "algorithm": algorithm,
        "objective": objective,
        "start": START,
        "goal": GOAL,
        "visited": result["visited"],
        "path": result["path"],
        "metrics": result["metrics"],
    }
