import unittest

from app.api.routes import get_route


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
