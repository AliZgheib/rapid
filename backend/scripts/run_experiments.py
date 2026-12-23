"""Run reproducible batch experiments on the Windsor routing graph."""

import argparse
import csv
import json
import platform
import random
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.algorithms.astar import a_star_windsor
from app.algorithms.dijkstra import dijkstra_windsor
from app.graph.windsor_graph import load_graph


RISK_WEIGHTS = (0.0, 0.5, 1.0, 2.0, 5.0)
CSV_FIELDS = (
    "route_id", "route_category", "start_node", "goal_node", "algorithm",
    "risk_weight", "trial", "nodes_examined", "runtime_ms",
    "route_length_m", "mean_risk", "risk_exposure", "path_cost",
)


def route_risk_exposure(graph, path: list[int]) -> float:
    exposure = 0.0
    for start, goal in zip(path, path[1:]):
        edge = next(
            (street for street in graph.adjacency.get(start, []) if street.to == goal),
            None,
        )
        if edge is not None:
            exposure += edge.length * edge.risk
    return round(exposure, 6)


def select_routes(graph, count_per_category: int = 5) -> list[dict]:
    """Select deterministic reproducible routes by shortest-route length."""
    rng = random.Random(8700)
    node_ids = sorted(graph.nodes)
    ranges = (
        ("Short", 500.0, 1000.0),
        ("Medium", 1000.0, 2500.0),
        ("Long", 2500.0, float("inf")),
    )
    selected = {category: [] for category, _, _ in ranges}

    attempts = 0
    while attempts < 3000 and any(len(selected[c]) < count_per_category for c, _, _ in ranges):
        attempts += 1
        start = rng.choice(node_ids)
        goal = rng.choice(node_ids)
        if start == goal:
            continue

        try:
            result = dijkstra_windsor(start, goal, "shortest", graph, 0.0)
        except ValueError:
            continue

        route_length = result["metrics"]["route_length"]
        for category, lower, upper in ranges:
            if lower <= route_length < upper and len(selected[category]) < count_per_category:
                pair = (start, goal)
                existing = [(r["start_node"], r["goal_node"])
                            for r in selected[category]]
                if pair not in existing:
                    selected[category].append({
                        "route_category": category,
                        "start_node": start,
                        "goal_node": goal,
                        "route_length_m": route_length,
                    })
                break

    routes = []
    counters = {category: 1 for category, _, _ in ranges}
    for category, _, _ in ranges:
        if len(selected[category]) < count_per_category:
            raise RuntimeError(
                f"Could only find {len(selected[category])} {category.lower()} routes"
            )
        for route in selected[category]:
            route["route_id"] = f"{category.lower()}-{counters[category]:02d}"
            counters[category] += 1
            routes.append(route)
    return routes


def median(values: list[float]) -> float:
    return round(statistics.median(values), 6) if values else 0.0


def percentage_reduction(before: float, after: float) -> float:
    return round((before - after) / before * 100.0, 3) if before else 0.0


def percentage_increase(before: float, after: float) -> float:
    return round((after - before) / before * 100.0, 3) if before else 0.0


def summarize(rows: list[dict], risk_weights: list[float]) -> dict:
    dijkstra_nodes = [r["nodes_examined"] for r in rows if r["algorithm"] == "dijkstra"]
    astar_nodes = [r["nodes_examined"] for r in rows if r["algorithm"] == "astar"]
    dijkstra_runtime = [r["runtime_ms"] for r in rows if r["algorithm"] == "dijkstra"]
    astar_runtime = [r["runtime_ms"] for r in rows if r["algorithm"] == "astar"]

    cost_differences = []
    for risk_weight in risk_weights:
        for route in {r["route_id"] for r in rows}:
            dijkstra_costs = [r["path_cost"] for r in rows
                              if r["route_id"] == route
                              and r["algorithm"] == "dijkstra"
                              and r["risk_weight"] == risk_weight]
            astar_costs = [r["path_cost"] for r in rows
                           if r["route_id"] == route
                           and r["algorithm"] == "astar"
                           and r["risk_weight"] == risk_weight]
            if dijkstra_costs and astar_costs:
                cost_differences.append(abs(statistics.median(dijkstra_costs)
                                            - statistics.median(astar_costs)))

    effect_by_weight = {}
    for risk_weight in risk_weights:
        selected = [r for r in rows if r["risk_weight"] == risk_weight]
        effect_by_weight[str(risk_weight)] = {
            "mean_route_length_m": round(statistics.mean(r["route_length_m"] for r in selected), 3),
            "median_route_length_m": median([r["route_length_m"] for r in selected]),
            "mean_risk_exposure": round(statistics.mean(r["risk_exposure"] for r in selected), 6),
        }

    shortest = [r for r in rows if r["risk_weight"] == 0.0]
    risk_aware = [r for r in rows if r["risk_weight"] == 1.0]
    shortest_distance = statistics.mean(r["route_length_m"] for r in shortest)
    risk_aware_distance = statistics.mean(r["route_length_m"] for r in risk_aware)
    shortest_exposure = statistics.mean(r["risk_exposure"] for r in shortest)
    risk_aware_exposure = statistics.mean(r["risk_exposure"] for r in risk_aware)

    median_dijkstra_nodes = median(dijkstra_nodes)
    median_astar_nodes = median(astar_nodes)
    return {
        "rq1": {
            "median_nodes_dijkstra": median_dijkstra_nodes,
            "median_nodes_astar": median_astar_nodes,
            "percentage_reduction_in_nodes_astar": percentage_reduction(
                median_dijkstra_nodes, median_astar_nodes
            ),
            "median_runtime_dijkstra_ms": median(dijkstra_runtime),
            "median_runtime_astar_ms": median(astar_runtime),
            "maximum_median_cost_difference": round(max(cost_differences, default=0.0), 6),
        },
        "rq2": {
            "mean_route_length_shortest": round(shortest_distance, 3),
            "mean_route_length_risk_aware": round(risk_aware_distance, 3),
            "percentage_increase_in_distance": percentage_increase(
                shortest_distance, risk_aware_distance
            ),
            "mean_risk_exposure_shortest": round(shortest_exposure, 6),
            "mean_risk_exposure_risk_aware": round(risk_aware_exposure, 6),
            "percentage_reduction_in_risk_exposure": percentage_reduction(
                shortest_exposure, risk_aware_exposure
            ),
        },
        "rq3": effect_by_weight,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repetitions", "--trials", type=int, default=30)
    parser.add_argument("--output", default="experimental_results.csv")
    parser.add_argument("--summary", default="experimental_summary.json")
    parser.add_argument("--routes", default="experimental_routes.json")
    parser.add_argument("--risk-weights", nargs="+", type=float,
                        default=list(RISK_WEIGHTS))
    args = parser.parse_args()

    if args.repetitions < 1:
        parser.error("--repetitions must be at least 1")
    if any(weight < 0 for weight in args.risk_weights):
        parser.error("risk weights must be non-negative")

    graph = load_graph()
    routes = select_routes(graph)

    scripts_dir = Path(__file__).resolve().parent
    output_path = Path(args.output)
    if not output_path.is_absolute():
        output_path = scripts_dir / output_path.name
    summary_path = Path(args.summary)
    if not summary_path.is_absolute():
        summary_path = scripts_dir / summary_path.name
    routes_path = Path(args.routes)
    if not routes_path.is_absolute():
        routes_path = scripts_dir / routes_path.name

    rows = []
    runners = (("dijkstra", dijkstra_windsor), ("astar", a_star_windsor))

    for route in routes:
        for risk_weight in args.risk_weights:
            for algorithm, runner in runners:
                for trial in range(1, args.repetitions + 1):
                    result = runner(route["start_node"], route["goal_node"],
                                    "safest", graph, risk_weight)
                    rows.append({
                        "route_id": route["route_id"],
                        "route_category": route["route_category"],
                        "start_node": route["start_node"],
                        "goal_node": route["goal_node"],
                        "algorithm": algorithm,
                        "risk_weight": risk_weight,
                        "trial": trial,
                        "nodes_examined": result["metrics"]["nodes_examined"],
                        "runtime_ms": result["metrics"]["run_time_ms"],
                        "route_length_m": result["metrics"]["route_length"],
                        "mean_risk": result["metrics"]["mean_edge_risk"],
                        "risk_exposure": route_risk_exposure(graph, result["path"]),
                        "path_cost": round(result["cost"], 6),
                    })

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", newline="", encoding="utf-8") as csv_file:
        writer = csv.DictWriter(csv_file, fieldnames=CSV_FIELDS)
        writer.writeheader()
        writer.writerows(rows)

    routes_path.write_text(json.dumps(routes, indent=2), encoding="utf-8")

    summary = summarize(rows, args.risk_weights)
    ram_gb = "unknown"
    try:
        mem_kib = int(next(line.split()[1] for line in Path("/proc/meminfo").read_text().splitlines()
                          if line.startswith("MemTotal:")))
        ram_gb = f"{mem_kib / 1024 / 1024:.2f} GB"
    except (OSError, StopIteration, ValueError):
        pass

    summary["environment"] = {
        "processor": platform.processor() or "unknown",
        "machine": platform.machine(),
        "ram": ram_gb,
        "operating_system": platform.platform(),
        "python_version": platform.python_version(),
    }
    summary["experiment"] = {
        "route_count": len(routes),
        "algorithms": ["dijkstra", "astar"],
        "risk_weights": args.risk_weights,
        "repetitions": args.repetitions,
        "total_searches": len(rows),
    }
    summary_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")

    print(json.dumps({
        "csv": str(output_path),
        "routes": str(routes_path),
        "summary": str(summary_path),
        "experiment": summary["experiment"],
        "rq1": summary["rq1"],
        "rq2": summary["rq2"],
    }, indent=2))


if __name__ == "__main__":
    main()
