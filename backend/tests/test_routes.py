import unittest

from fastapi import HTTPException

from app.api.routes import get_route
from app.api.windsor import windsor_route
from app.graph.windsor_graph import load_graph


class RouteEndpointTests(unittest.TestCase):
    def test_astar_returns_computed_route_in_api_shape(self) -> None:
        result = get_route("astar", "safest")

        self.assertFalse(result["mock"])
        self.assertEqual(result["algorithm"], "astar")
        self.assertEqual(result["objective"], "safest")
        self.assertEqual(result["start"], "d0")
        self.assertEqual(result["goal"], "a4")
        self.assertTrue(result["path"])
        self.assertEqual(result["path"][0], result["start"])
        self.assertEqual(result["path"][-1], result["goal"])
        self.assertIsNotNone(result["metrics"]["run_time_ms"])

    def test_windsor_route_supports_astar_and_dijkstra(self) -> None:
        graph = load_graph()
        start = min(graph.nodes)
        neighbors = graph.adjacency.get(start, [])
        if not neighbors:
            self.skipTest("Selected Windsor start has no outgoing streets")

        goal = neighbors[0].to
        for algorithm in ("astar", "dijkstra"):
            with self.subTest(algorithm=algorithm):
                result = windsor_route(start, goal, "shortest", algorithm)
                self.assertEqual(result["algorithm"], algorithm)
                self.assertEqual(result["start"], start)
                self.assertEqual(result["goal"], goal)
                self.assertEqual(result["path"][0], start)
                self.assertEqual(result["path"][-1], goal)

    def test_windsor_route_rejects_negative_risk_weight(self) -> None:
        graph = load_graph()
        start = min(graph.nodes)
        neighbors = graph.adjacency.get(start, [])
        if not neighbors:
            self.skipTest("Selected Windsor start has no outgoing streets")

        with self.assertRaises(HTTPException):
            windsor_route(start, neighbors[0].to, "safest", "astar", -1.0)

    def test_windsor_route_rejects_unknown_intersection(self) -> None:
        with self.assertRaises(HTTPException):
            windsor_route(-1, -1)

    def test_dijkstra_returns_computed_route_in_api_shape(self) -> None:
        result = get_route("dijkstra", "safest")

        self.assertFalse(result["mock"])
        self.assertEqual(result["algorithm"], "dijkstra")
        self.assertEqual(result["objective"], "safest")
        self.assertEqual(result["path"][0], result["start"])
        self.assertEqual(result["path"][-1], result["goal"])
        self.assertIsNotNone(result["metrics"]["run_time_ms"])


if __name__ == "__main__":
    unittest.main()
