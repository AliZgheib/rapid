import type { Graph, Objective, RouteRun } from "@/lib/api";
import { PALETTES, riskColor, riskWidth, routeColor as paletteRoute, type Palette } from "@/lib/mapStyle";

const SCALE = 100; // map units to SVG units
const PAD = 50;

const LABEL: Record<Objective, string> = { shortest: "Shortest", safest: "Safest" };

// Where to put a route's label: the middle of the longest stretch that the other route does not use.
function labelSpot(
  path: string[],
  other: string[] | null,
  pos: Map<string, { x: number; y: number }>,
): { x: number; y: number } | null {
  if (path.length < 2) return null;
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const otherEdges = new Set<string>();
  if (other) for (let i = 0; i < other.length - 1; i++) otherEdges.add(key(other[i], other[i + 1]));
  let best: [number, number] = [0, path.length - 2]; // fallback: the whole route
  let bestLen = -1;
  let start = -1;
  for (let i = 0; i <= path.length - 1; i++) {
    const unshared = i < path.length - 1 && !otherEdges.has(key(path[i], path[i + 1]));
    if (unshared && start < 0) start = i;
    if (!unshared && start >= 0) {
      if (i - start > bestLen) {
        bestLen = i - start;
        best = [start, i - 1];
      }
      start = -1;
    }
  }
  const mid = Math.floor((best[0] + best[1]) / 2);
  const a = pos.get(path[mid]);
  const b = pos.get(path[mid + 1]);
  if (!a || !b) return null;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

// Examined intersections are one soft neutral colour, so blue and green only ever mean a route.
function visitedColor(): string {
  return "#c9d3e0";
}

type Props = {
  graph: Graph;
  run: RouteRun | null;
  frame: number; // how far the animation has played
  compare?: RouteRun; // a second route, to show two routes at once
  compareFrame?: number; // how many steps of the second route are drawn (all of it when left out)
  highlight?: Objective | null; // when set, the other route is dimmed
  palette?: Palette;
  resetKey?: number; // changes when the drawing restarts, so lines start fresh instead of sweeping back
  showVisited?: boolean; // colour the intersections the search examined
};

export default function RouteMap({ graph, run, frame, compare, compareFrame, highlight = null, palette = PALETTES.a, resetKey = 0, showVisited = true }: Props) {
  const pos = new Map(graph.nodes.map((n) => [n.id, { x: n.x * SCALE, y: n.y * SCALE }]));
  const xs = graph.nodes.map((n) => n.x * SCALE);
  const ys = graph.nodes.map((n) => n.y * SCALE);
  const minX = Math.min(...xs) - PAD;
  const minY = Math.min(...ys) - PAD;
  const width = Math.max(...xs) - Math.min(...xs) + PAD * 2;
  const height = Math.max(...ys) - Math.min(...ys) + PAD * 2;

  const visitedCount = run && showVisited ? Math.min(frame, run.visited.length) : 0;
  const order = new Map(run ? run.visited.slice(0, visitedCount).map((id, i) => [id, i] as const) : []);
  const current = run && showVisited && visitedCount > 0 && frame <= run.visited.length ? run.visited[visitedCount - 1] : null;

  const pathEdges = run ? Math.max(0, frame - run.visited.length) : 0;
  const pathTotal = run ? run.path.length - 1 : 0;
  const progress = pathTotal ? Math.min(1, pathEdges / pathTotal) : 0;
  const routePoints = run
    ? run.path.map((id) => pos.get(id)).filter((p): p is { x: number; y: number } => Boolean(p))
    : [];
  const routeD = routePoints.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const ROUTE_COLOR = { shortest: paletteRoute(palette, "shortest"), safest: paletteRoute(palette, "safest") };
  const routeColor = run ? ROUTE_COLOR[run.objective] : ROUTE_COLOR.shortest;

  const compareTotal = compare ? compare.path.length - 1 : 0;
  const compareProgress = compare && compareTotal ? (compareFrame === undefined ? 1 : Math.min(1, compareFrame / compareTotal)) : 0;
  const dim = (o: Objective) => (highlight && highlight !== o ? 0.22 : 1);

  const pathD = (r: RouteRun) =>
    r.path
      .map((id) => pos.get(id))
      .filter((p): p is { x: number; y: number } => Boolean(p))
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`)
      .join(" ");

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
      <defs>
        <filter id="glow" filterUnits="userSpaceOnUse" x={minX} y={minY} width={width} height={height}>
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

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
            stroke={riskColor(palette, s.risk)}
            strokeWidth={riskWidth(s.risk)}
            strokeOpacity={0.95}
            strokeLinecap="round"
          />
        );
      })}

      {compare && (
        <path
          key={`compare-case-${resetKey}`}
          d={pathD(compare)}
          pathLength={1}
          className="route-line"
          strokeDasharray={1}
          strokeDashoffset={1 - compareProgress}
          opacity={dim(compare.objective)}
          fill="none"
          stroke="#ffffff"
          strokeWidth={16}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {run && routeD && (
        <path
          key={`run-case-${resetKey}-${run.objective}`}
          d={routeD}
          pathLength={1}
          className="route-line"
          fill="none"
          stroke="#ffffff"
          strokeWidth={16}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={1}
          strokeDashoffset={1 - progress}
          opacity={dim(run.objective)}
        />
      )}

      {compare && (
        <path
          key={`compare-${resetKey}`}
          d={pathD(compare)}
          pathLength={1}
          className="route-line"
          strokeDasharray={1}
          strokeDashoffset={1 - compareProgress}
          opacity={dim(compare.objective)}
          fill="none"
          stroke={ROUTE_COLOR[compare.objective]}
          strokeWidth={10}
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#glow)"
        />
      )}

      {run && routeD && (
        <path
          key={`run-${resetKey}-${run.objective}`}
          d={routeD}
          pathLength={1}
          className="route-line"
          fill="none"
          stroke={routeColor}
          opacity={run ? dim(run.objective) : 1}
          strokeWidth={10}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={1}
          strokeDashoffset={1 - progress}
          filter="url(#glow)"
        />
      )}

      {[
        run && progress >= 1 ? { r: run, other: compare ?? null } : null,
        compare && compareProgress >= 1 ? { r: compare, other: run ?? null } : null,
      ].map((item) => {
        if (!item) return null;
        const spot = labelSpot(item.r.path, item.other ? item.other.path : null, pos);
        if (!spot) return null;
        const text = LABEL[item.r.objective];
        const w = text.length * 9 + 22;
        return (
          <g key={`label-${item.r.objective}`} opacity={dim(item.r.objective)}>
            <rect x={spot.x - w / 2} y={spot.y - 14} width={w} height={28} rx={14} fill="#ffffff" stroke={ROUTE_COLOR[item.r.objective]} strokeWidth={2.5} />
            <text x={spot.x} y={spot.y} textAnchor="middle" dominantBaseline="central" fill={ROUTE_COLOR[item.r.objective]} fontSize={15} fontWeight={700}>
              {text}
            </text>
          </g>
        );
      })}

      {graph.nodes.map((n) => {
        const p = pos.get(n.id)!;
        const isStart = n.id === graph.start;
        const isGoal = n.id === graph.goal;
        if (isStart || isGoal) {
          return (
            <g key={n.id}>
              <circle cx={p.x} cy={p.y} r={22} fill="none" stroke="#1f2937" strokeOpacity={0.25} strokeWidth={2} />
              <circle cx={p.x} cy={p.y} r={16} fill="#1f2937" />
              <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" fill="#ffffff" fontSize={16} fontWeight={800}>
                {isStart ? "A" : "B"}
              </text>
            </g>
          );
        }
        const index = order.get(n.id);
        const isVisited = index !== undefined;
        return (
          <g key={n.id}>
            {n.id === current && <circle key={`ripple-${visitedCount}`} cx={p.x} cy={p.y} r={8} className="ripple" fill="none" stroke="#2f5d80" strokeWidth={3} />}
            <circle
              cx={p.x}
              cy={p.y}
              r={isVisited ? 9 : 6}
              className="node"
              fill={isVisited ? visitedColor() : "#ffffff"}
              stroke={isVisited ? "#7a8798" : "#6b7280"}
              strokeWidth={isVisited ? 2 : 1.5}
            />
          </g>
        );
      })}

    </svg>
  );
}
