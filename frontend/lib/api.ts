// One place for talking to the back end. Add a function here for each new endpoint.
// A trailing slash on the address is removed, so ".../" and "..." both work.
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

export type Algorithm = "dijkstra" | "astar";
export const ALGORITHMS: { id: Algorithm; label: string }[] = [
  { id: "dijkstra", label: "Dijkstra (uniform-cost)" },
  { id: "astar", label: "A*" },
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
    route_risk: number;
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
