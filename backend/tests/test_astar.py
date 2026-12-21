import math
import unittest

from app.algorithms.astar import (
    a_star,
    a_star_windsor,
    windsor_geographic_heuristic,
)
from app.graph.windsor_graph import Graph, Street
from app.algorithms.search import RISK_WEIGHT


class AStarTests(unittest.TestCase):
    def setUp(self) -> None:
        self.nodes = {
            "start": (0.0, 0.0),
            "goal": (2.0, 0.0),
            "middle": (1.0, 1.0),
        }
        self.streets = [
            ("start", "goal", 0.9),
            ("start", "middle", 0.1),
            ("middle", "goal", 0.1),
        ]

    def test_shortest_objective_chooses_shorter_risky_edge(self) -> None:
        result = a_star("start", "goal", "shortest", self.nodes, self.streets)

        self.assertEqual(result["path"], ["start", "goal"])
        self.assertEqual(result["cost"], 2.0)
        self.assertEqual(result["metrics"]["mean_edge_risk"], 0.9)
        self.assertAlmostEqual(result["metrics"]["risk_exposure"], 1.8, places=1)
        self.assertAlmostEqual(result["metrics"]["objective_cost"], 3.8, places=1)

    def test_safest_objective_uses_weighted_distance_and_reports_average_risk(self) -> None:
        result = a_star("start", "goal", "safest", self.nodes, self.streets)

        self.assertEqual(result["path"], ["start", "middle", "goal"])
        self.assertAlmostEqual(
            result["cost"],
            math.sqrt(2) * 2 * (1 + RISK_WEIGHT * 0.1),
        )
        self.assertEqual(result["metrics"]["mean_edge_risk"], 0.1)

    def test_start_equal_to_goal_returns_zero_length_path(self) -> None:
        result = a_star("start", "start", nodes=self.nodes, streets=[])

        self.assertEqual(result["path"], ["start"])
        self.assertEqual(result["metrics"]["route_length"], 0.0)
        self.assertEqual(result["metrics"]["mean_edge_risk"], 0.0)
        self.assertEqual(result["metrics"]["risk_exposure"], 0.0)
        self.assertEqual(result["metrics"]["objective_cost"], 0.0)

    def test_rejects_risk_outside_normalized_range(self) -> None:
        with self.assertRaisesRegex(ValueError, "normalized to \\[0, 1\\]"):
            a_star(
                "start",
                "goal",
                nodes=self.nodes,
                streets=[("start", "goal", 1.1)],
            )

    def test_reports_unreachable_goal(self) -> None:
        with self.assertRaisesRegex(ValueError, "No route found"):
            a_star(
                "start",
                "goal",
                nodes=self.nodes,
                streets=[("start", "middle", 0.1)],
            )

    def test_windsor_risk_weight_changes_safest_route(self) -> None:
        graph = Graph(
            nodes={
                1: (42.3000, -83.0300),
                2: (42.3010, -83.0300),
                3: (42.3020, -83.0300),
            },
            adjacency={
                1: [
                    Street(to=2, length=100.0, risk=0.0),
                    Street(to=3, length=150.0, risk=0.9),
                ],
                2: [Street(to=3, length=100.0, risk=0.0)],
            },
        )

        low_weight = a_star_windsor(1, 3, "safest", graph, 0.0)
        high_weight = a_star_windsor(1, 3, "safest", graph, 10.0)

        self.assertEqual(low_weight["path"], [1, 3])
        self.assertEqual(high_weight["path"], [1, 2, 3])

    def test_windsor_geographic_heuristic_is_admissible(self) -> None:
        graph = Graph(
            nodes={
                1: (42.3000, -83.0300),
                2: (42.3010, -83.0300),
                3: (42.3020, -83.0300),
            },
            adjacency={
                1: [Street(to=2, length=120.0, risk=0.2)],
                2: [Street(to=3, length=130.0, risk=0.1)],
            },
        )

        for objective in ("shortest", "safest"):
            heuristic = windsor_geographic_heuristic(graph, 3, objective)
            remaining = 250.0
            if objective == "safest":
                remaining = 120.0 * 1.2 + 130.0 * 1.1

            with self.subTest(objective=objective):
                self.assertLessEqual(heuristic(1), remaining)

    def test_windsor_geographic_heuristic_is_consistent(self) -> None:
        graph = Graph(
            nodes={
                1: (42.3000, -83.0300),
                2: (42.3010, -83.0300),
                3: (42.3020, -83.0300),
            },
            adjacency={
                1: [Street(to=2, length=120.0, risk=0.2)],
                2: [Street(to=3, length=130.0, risk=0.1)],
            },
        )

        street = graph.adjacency[1][0]

        for objective in ("shortest", "safest"):
            with self.subTest(objective=objective):
                heuristic = windsor_geographic_heuristic(graph, 3, objective)
                edge_cost = street.length
                if objective == "safest":
                    edge_cost *= 1 + RISK_WEIGHT * street.risk

                self.assertLessEqual(
                    heuristic(1),
                    edge_cost + heuristic(street.to),
                )

    def test_windsor_graph_rejects_reverse_one_way_traversal(self) -> None:
        graph = Graph(
            nodes={1: (42.3000, -83.0300), 2: (42.3010, -83.0300)},
            adjacency={1: [Street(to=2, length=120.0, risk=0.2)]},
        )

        with self.assertRaisesRegex(ValueError, "No route found"):
            a_star_windsor(2, 1, "shortest", graph)

    def test_windsor_graph_uses_directed_stored_lengths(self) -> None:
        graph = Graph(
            nodes={1: (42.3000, -83.0300), 2: (42.3010, -83.0300), 3: (42.3020, -83.0300)},
            adjacency={
                1: [Street(to=2, length=120.0, risk=0.2)],
                2: [Street(to=3, length=130.0, risk=0.1)],
            },
        )

        result = a_star_windsor(1, 3, "shortest", graph)

        self.assertEqual(result["path"], [1, 2, 3])
        self.assertEqual(result["cost"], 250.0)
        self.assertEqual(result["metrics"]["route_length"], 250.0)

    def test_cost_matches_exhaustive_search_for_both_objectives(self) -> None:
        nodes = {
            "start": (0.0, 0.0),
            "upper": (1.0, 1.0),
            "lower": (1.0, -1.0),
            "middle": (2.0, 0.0),
            "goal": (3.0, 0.0),
        }
        streets = [
            ("start", "upper", 0.1),
            ("upper", "middle", 0.6),
            ("start", "lower", 0.3),
            ("lower", "middle", 0.1),
            ("middle", "goal", 0.2),
            ("start", "goal", 0.8),
        ]

        for objective in ("shortest", "safest"):
            with self.subTest(objective=objective):
                result = a_star("start", "goal", objective, nodes, streets)
                expected_cost = self._exhaustive_best_cost(
                    "start", "goal", objective, nodes, streets
                )
                self.assertAlmostEqual(result["cost"], expected_cost)

    @staticmethod
    def _exhaustive_best_cost(
        start: str,
        goal: str,
        objective: str,
        nodes: dict[str, tuple[float, float]],
        streets: list[tuple[str, str, float]],
    ) -> float:
        adjacency: dict[str, list[tuple[str, float, float]]] = {
            node: [] for node in nodes
        }
        for first, second, risk in streets:
            length = math.dist(nodes[first], nodes[second])
            adjacency[first].append((second, length, risk))
            adjacency[second].append((first, length, risk))

        def visit(current: str, seen: set[str], cost: float) -> float:
            if current == goal:
                return cost
            possible_costs = []
            for neighbor, length, risk in adjacency[current]:
                if neighbor in seen:
                    continue
                edge_cost = (
                    length
                    if objective == "shortest"
                    else length * (1 + RISK_WEIGHT * risk)
                )
                possible_costs.append(
                    visit(neighbor, seen | {neighbor}, cost + edge_cost)
                )
            return min(possible_costs, default=math.inf)

        return visit(start, {start}, 0.0)


if __name__ == "__main__":
    unittest.main()
