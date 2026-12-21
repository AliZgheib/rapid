// One place for talking to the back end. Add a function here for each new endpoint.
// A trailing slash on the address is removed, so ".../" and "..." both work.
// Priority: NEXT_PUBLIC_API_URL (direct backend URL) > proxy via /api/ (uses BACKEND_URL set by next.config)
const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

export type GraphNode = { id: string; x: number; y: number };
export type Street = { from: string; to: string; length: number; risk: number };
export type Graph = {
  mock: boolean;
  start: string;
  goal: string;
  nodes: GraphNode[];
  streets: Street[];
};

// To add an algorithm (for example A*): add it here, in ALGORITHMS, and on the back end.
export type Algorithm = "dijkstra" | "astar";
export const ALGORITHMS: { id: Algorithm; label: string; about: string }[] = [
  {
    id: "dijkstra",
    label: "Dijkstra",
    about: "Spreads out in every direction, cheapest first, until it reaches the goal.",
  },
  {
    id: "astar",
    label: "A*",
    about: "Adds a straight-line guess to the goal, so it heads toward the goal and examines fewer intersections.",
  },
];

export type Objective = "shortest" | "safest";

export type RouteRun = {
  mock: boolean;
  algorithm: Algorithm;
  objective: Objective;
  start: string;
  goal: string;
  visited: string[];
  path: string[];
  metrics: {
    nodes_examined: number;
    route_length: number;
    mean_edge_risk: number;
    risk_exposure: number;
    objective_cost: number;
    run_time_ms: number | null;
  };
};

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function getHealth(): Promise<string | null> {
  const body = await getJson<{ status: string }>("/api/health");
  return body ? body.status : null;
}

export const getGraph = () => getJson<Graph>("/api/graph");

export const getRoute = (algorithm: Algorithm, objective: Objective) =>
  getJson<RouteRun>(`/api/route?algorithm=${algorithm}&objective=${objective}`);

// ---- Real Windsor map (OpenStreetMap streets + Windsor Police incidents) ----

// [lat1, lon1, lat2, lon2, risk, street name]
export type WindsorStreet = [number, number, number, number, number, string | null];
export type WindsorGraph = {
  bounds: [[number, number], [number, number]];
  nodes: Record<string, [number, number]>;
  streets: WindsorStreet[];
};

// [lat, lon, index into `categories`, "YYYY-MM"]
export type WindsorIncident = [number, number, number, string];
export type WindsorIncidents = { categories: string[]; incidents: WindsorIncident[] };

export type NearestNode = { node: number; lat: number; lon: number; distance_m: number };

export const getWindsorGraph = () => getJson<WindsorGraph>("/api/windsor/graph");
export const getWindsorIncidents = () => getJson<WindsorIncidents>("/api/windsor/incidents");
export const getNearestNode = (lat: number, lon: number) =>
  getJson<NearestNode>(`/api/windsor/nearest?lat=${lat}&lon=${lon}`);

export type WindsorRouteRun = {
  algorithm: Algorithm;
  objective: Objective;
  risk_weight: number;
  start: number;
  goal: number;
  visited: number[];
  path: number[];
  metrics: {
    nodes_examined: number;
    route_length: number;
    mean_edge_risk: number;
    risk_exposure: number;
    objective_cost: number;
    run_time_ms: number | null;
  };
};

export const getWindsorRoute = (
  start: number,
  goal: number,
  algorithm: Algorithm,
  objective: Objective,
  riskWeight: number,
) => getJson<WindsorRouteRun>(
  `/api/windsor/route?start=${start}&goal=${goal}&algorithm=${algorithm}&objective=${objective}&risk_weight=${riskWeight}`,
);
