import unittest
import math

from app.algorithms.astar import a_star, a_star_windsor
from app.algorithms.dijkstra import dijkstra, dijkstra_windsor
from app.graph.windsor_graph import Graph, Street
from app.graph.mock_graph import GOAL, START


class DijkstraTests(unittest.TestCase):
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

    def test_selects_path_for_shortest_and_safest_objectives(self) -> None:
        shortest = dijkstra(
            "start", "goal", "shortest", self.nodes, self.streets
        )
        safest = dijkstra(
            "start", "goal", "safest", self.nodes, self.streets
        )

        self.assertEqual(shortest["path"], ["start", "goal"])
        self.assertEqual(shortest["cost"], 2.0)
        self.assertEqual(safest["path"], ["start", "middle", "goal"])
        self.assertAlmostEqual(safest["cost"], 2 * math.sqrt(2) * 1.1)
        
        # Verify new metrics
        self.assertAlmostEqual(shortest["metrics"]["mean_edge_risk"], 0.9, places=1)
        self.assertAlmostEqual(shortest["metrics"]["risk_exposure"], 1.8, places=1)
        self.assertAlmostEqual(shortest["metrics"]["objective_cost"], 3.8, places=1)

    def test_matches_astar_optimal_cost_for_both_objectives(self) -> None:
        for objective in ("shortest", "safest"):
            with self.subTest(objective=objective):
                dijkstra_result = dijkstra(START, GOAL, objective)
                astar_result = a_star(START, GOAL, objective)
                self.assertAlmostEqual(dijkstra_result["cost"], astar_result["cost"])

    def test_windsor_astar_and_dijkstra_match_optimal_cost(self) -> None:
        graph = Graph(
            nodes={
                1: (42.3000, -83.0300),
                2: (42.3010, -83.0300),
                3: (42.3020, -83.0300),
            },
            adjacency={
                1: [
                    Street(to=2, length=120.0, risk=0.2),
                    Street(to=3, length=300.0, risk=0.1),
                ],
                2: [Street(to=3, length=130.0, risk=0.1)],
            },
        )

        for objective in ("shortest", "safest"):
            with self.subTest(objective=objective):
                astar_result = a_star_windsor(1, 3, objective, graph)
                dijkstra_result = dijkstra_windsor(1, 3, objective, graph)
                self.assertAlmostEqual(
                    astar_result["cost"], dijkstra_result["cost"]
                )

    def test_start_equal_to_goal_returns_zero_length_path(self) -> None:
        result = dijkstra("start", "start", nodes={"start": (0.0, 0.0)}, streets=[])

        self.assertEqual(result["path"], ["start"])
        self.assertEqual(result["cost"], 0.0)
        self.assertEqual(result["metrics"]["route_length"], 0.0)
        self.assertEqual(result["metrics"]["mean_edge_risk"], 0.0)
        self.assertEqual(result["metrics"]["risk_exposure"], 0.0)
        self.assertEqual(result["metrics"]["objective_cost"], 0.0)


if __name__ == "__main__":
    unittest.main()
