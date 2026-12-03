import type { Graph, Objective, RouteRun } from "@/lib/api";

const SCALE = 100; // map units to SVG units
const PAD = 40;

// Same colours as the project slides: grey low, orange medium, red high.
function riskColor(risk: number): string {
  if (risk < 0.34) return "#9ca3af";
  if (risk < 0.67) return "#e8a33d";
  return "#d64545";
}

const ROUTE_COLOR: Record<Objective, string> = {
  shortest: "#2f5d80",
  safest: "#4f7f63",
};

type Props = {
  graph: Graph;
  run: RouteRun | null;
  visitedCount: number; // how many intersections of run.visited are shown
  pathEdges: number; // how many streets of run.path are drawn
};

export default function RouteMap({ graph, run, visitedCount, pathEdges }: Props) {
  const pos = new Map(graph.nodes.map((n) => [n.id, { x: n.x * SCALE, y: n.y * SCALE }]));
  const xs = graph.nodes.map((n) => n.x * SCALE);
  const ys = graph.nodes.map((n) => n.y * SCALE);
  const minX = Math.min(...xs) - PAD;
  const minY = Math.min(...ys) - PAD;
  const width = Math.max(...xs) - Math.min(...xs) + PAD * 2;
  const height = Math.max(...ys) - Math.min(...ys) + PAD * 2;

  const visited = new Set(run ? run.visited.slice(0, visitedCount) : []);
  const current = run && visitedCount > 0 ? run.visited[visitedCount - 1] : null;

  const pathPoints = run
    ? run.path
        .slice(0, pathEdges + 1)
        .map((id) => pos.get(id))
        .filter((p): p is { x: number; y: number } => Boolean(p))
    : [];

  return (
    <svg
      viewBox={`${minX} ${minY} ${width} ${height}`}
      role="img"
      aria-label={
        run
          ? `${run.objective} route on a street-risk map`
          : "Street-risk map with A as the start and B as the destination"
      }
      className="route-map"
    >
      <title>Street risk and route map</title>
      <desc>
        Street colors show risk: gray is low, orange is medium, and red is high.
        {run ? ` The ${run.objective} route is highlighted.` : " A is the start and B is the destination."}
      </desc>

      {graph.streets.map((s) => {
        const a = pos.get(s.from);
        const b = pos.get(s.to);
        if (!a || !b) return null;
        return (
          <line
            key={`${s.from}-${s.to}`}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={riskColor(s.risk)}
            strokeWidth={s.risk >= 0.67 ? 4 : 3}
            strokeLinecap="round"
          />
        );
      })}

      {run && pathPoints.length > 1 && (
        <g aria-hidden="true">
          <polyline
            points={pathPoints.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke="#ffffff"
            strokeWidth={12}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={pathPoints.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke={ROUTE_COLOR[run.objective]}
            strokeWidth={7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {graph.nodes.map((n) => {
        const isEnd = n.id === graph.start || n.id === graph.goal;
        const label = n.id === graph.start ? "A" : n.id === graph.goal ? "B" : null;
        const p = pos.get(n.id)!;
        if (isEnd) {
          return (
            <g key={n.id}>
              <circle cx={p.x} cy={p.y} r={16} fill="#1f2937" />
              <text
                x={p.x}
                y={p.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#ffffff"
                fontSize={16}
                fontWeight={700}
              >
                {label}
              </text>
            </g>
          );
        }
        const isVisited = visited.has(n.id);
        return (
          <circle
            key={n.id}
            cx={p.x}
            cy={p.y}
            r={n.id === current ? 9 : 7}
            fill={n.id === current ? "#2f5d80" : isVisited ? "#bcd3e6" : "#ffffff"}
            stroke={isVisited ? "#2f5d80" : "#6b7280"}
            strokeWidth={2}
          />
        );
      })}
    </svg>
  );
}
