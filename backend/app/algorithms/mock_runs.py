"""Search runs on the small EXAMPLE map, used only by the home page animation.

This is an illustration, not the project's algorithms. It runs a plain Dijkstra and a plain A*
on the 20-intersection example map so the page can animate what each one does. The real
algorithms for the Windsor map go in their own files in this folder and use
`app.graph.windsor_graph.load_graph()`.

Cost of a street: length * (1 + LAMBDA * risk). "Shortest" uses LAMBDA = 0, so only length
counts. "Safest" uses a large LAMBDA, so risky streets cost much more. A* uses the straight-line
distance to the goal as its heuristic, which never overestimates, so it finds the same route
as Dijkstra while examining fewer intersections.

To add another algorithm: add a branch in `_search`, its name in `api/routes.py`, and its entry
in the front end (`ALGORITHMS` in `lib/api.ts`).
"""

import heapq
import math
from functools import lru_cache

from app.graph.mock_graph import GOAL, NODES, START, STREETS, street_length, street_risk

SAFEST_LAMBDA = 10

_NEIGHBORS: dict[str, list[str]] = {n: [] for n in NODES}
for _a, _b, _ in STREETS:
    _NEIGHBORS[_a].append(_b)
    _NEIGHBORS[_b].append(_a)


def _straight_line_to_goal(node: str) -> float:
    (x1, y1), (x2, y2) = NODES[node], NODES[GOAL]
    return math.hypot(x2 - x1, y2 - y1)


@lru_cache(maxsize=None)
def _search(algorithm: str, objective: str) -> tuple[list[str], list[str]]:
    """Return (intersections in the order they were examined, the route found)."""
    lam = 0 if objective == "shortest" else SAFEST_LAMBDA
    use_heuristic = algorithm == "astar"

    def cost(a: str, b: str) -> float:
        return street_length(a, b) * (1 + lam * street_risk(a, b))

    def priority(cost_so_far: float, node: str) -> float:
        return cost_so_far + (_straight_line_to_goal(node) if use_heuristic else 0.0)

    best = {START: 0.0}
    came_from: dict[str, str] = {}
    queue = [(priority(0.0, START), 0, START)]
    order: list[str] = []
    done: set[str] = set()
    tie = 0
    while queue:
        _, _, node = heapq.heappop(queue)
        if node in done:
            continue
        done.add(node)
        order.append(node)
        if node == GOAL:
            break
        for nxt in sorted(_NEIGHBORS[node]):
            new_cost = best[node] + cost(node, nxt)
            if new_cost < best.get(nxt, math.inf):
                best[nxt] = new_cost
                came_from[nxt] = node
                tie += 1
                heapq.heappush(queue, (priority(new_cost, nxt), tie, nxt))

    path = [GOAL]
    while path[-1] != START:
        path.append(came_from[path[-1]])
    return order, path[::-1]


def mock_run(algorithm: str, objective: str) -> dict:
    visited, path = _search(algorithm, objective)
    pairs = list(zip(path, path[1:]))
    length = sum(street_length(a, b) for a, b in pairs)
    risk = sum(street_risk(a, b) for a, b in pairs) / len(pairs)
    return {
        "mock": True,
        "algorithm": algorithm,
        "objective": objective,
        "start": START,
        "goal": GOAL,
        "visited": visited,
        "path": path,
        "metrics": {
            "nodes_examined": len(visited),
            "route_length": round(length, 3),
            "route_risk": round(risk, 3),
            "run_time_ms": None,  # not measured on the example map
        },
    }
