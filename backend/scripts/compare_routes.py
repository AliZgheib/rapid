"""Compare A* and Dijkstra on the Windsor graph."""

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.algorithms.astar import a_star_windsor
from app.algorithms.dijkstra import dijkstra_windsor
from app.graph.windsor_graph import load_graph


def network_summary(graph) -> dict:
    edge_count = sum(len(streets) for streets in graph.adjacency.values())
    reciprocal_count = sum(
        1
        for u, streets in graph.adjacency.items()
        for street in streets
        if any(reverse.to == u for reverse in graph.adjacency.get(street.to, []))
    )
    return {
        "node_count": len(graph.nodes),
        "directed_edge_count": edge_count,
        "reciprocal_edge_count": reciprocal_count,
        "one_way_edge_count": edge_count - reciprocal_count,
        "nodes_without_outgoing_edges": sum(
            not graph.adjacency.get(node)
            for node in graph.nodes
        ),
    }


def compare(start: int, goal: int, risk_weight: float) -> dict:
    graph = load_graph()
    results = {"network": network_summary(graph)}
    for algorithm, runner in (
        ("astar", a_star_windsor),
        ("dijkstra", dijkstra_windsor),
    ):
        for objective in ("shortest", "safest"):
            result = runner(start, goal, objective, graph, risk_weight)
            results[f"{algorithm}_{objective}"] = {
                "path": result["path"],
                "cost": result["cost"],
                "metrics": result["metrics"],
            }
    return results


def main() -> None:
    graph = load_graph()
    default_start = min(graph.nodes)
    default_goal = graph.adjacency.get(default_start, [None])[0]
    if default_goal is not None:
        default_goal = default_goal.to

    parser = argparse.ArgumentParser()
    parser.add_argument("--start", type=int, default=default_start)
    parser.add_argument("--goal", type=int, default=default_goal)
    parser.add_argument("--risk-weight", type=float, default=1.0)
    args = parser.parse_args()

    if args.start not in graph.nodes or args.goal not in graph.nodes:
        parser.error("start and goal must be Windsor intersection IDs")
    if args.risk_weight < 0:
        parser.error("risk weight must be non-negative")

    print(json.dumps(compare(args.start, args.goal, args.risk_weight), indent=2))


if __name__ == "__main__":
    main()
