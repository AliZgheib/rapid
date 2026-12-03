"use client";

import { useEffect, useState } from "react";
import RouteMap from "@/components/RouteMap";
import {
  ALGORITHMS,
  getGraph,
  getRoute,
  type Algorithm,
  type Graph,
  type Objective,
  type RouteRun,
} from "@/lib/api";

// The street graph is mock data; both algorithms compute routes on it.
export default function Visualizer() {
  const [graph, setGraph] = useState<Graph | null>(null);
  const [failed, setFailed] = useState(false);
  const [algorithm, setAlgorithm] = useState<Algorithm>("dijkstra");
  const [objective, setObjective] = useState<Objective>("safest");
  const [run, setRun] = useState<RouteRun | null>(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);

  useEffect(() => {
    getGraph().then((g) => {
      if (g) setGraph(g);
      else setFailed(true);
    });
  }, []);

  const total = run ? run.visited.length + (run.path.length - 1) : 0;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setFrame((f) => {
        if (f + 1 >= total) {
          setPlaying(false);
          return total;
        }
        return f + 1;
      });
    }, 700 / speed);
    return () => clearInterval(timer);
  }, [playing, speed, total]);

  function reset() {
    setRun(null);
    setFrame(0);
    setPlaying(false);
  }

  async function start(nextAlgorithm: Algorithm, nextObjective: Objective) {
    const result = await getRoute(nextAlgorithm, nextObjective);
    if (!result) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setRun(result);
    setFrame(0);
    setPlaying(true);
  }

  const visitedCount = run ? Math.min(frame, run.visited.length) : 0;
  const pathEdges = run ? Math.max(0, frame - run.visited.length) : 0;
  const done = run !== null && frame >= total;

  let status = "Pick a goal and press Run.";
  if (run && !done) {
    status =
      frame < run.visited.length
        ? `Searching: ${visitedCount} of ${run.visited.length} intersections visited`
        : "Search finished. Drawing the route.";
  }
  if (done && run) {
    status = `Route found through ${run.path.length} intersections.`;
  }

  const primaryLabel = !run ? "Run" : done ? "Run again" : playing ? "Pause" : "Resume";

  function onPrimary() {
    if (!run || done) start(algorithm, objective);
    else setPlaying((p) => !p);
  }

  if (failed && !graph) {
    return (
      <div className="notice">
        The back end is not reachable. Start it first, then reload this page (see the README).
      </div>
    );
  }

  if (!graph) return <p className="muted">Loading the map...</p>;

  return (
    <div className="viz">
      <section className="panel map-panel">
        <RouteMap graph={graph} run={run} visitedCount={visitedCount} pathEdges={pathEdges} />
        <ul className="legend" aria-label="Map legend">
          <li><span className="swatch" style={{ background: "#9ca3af" }} /> Low risk</li>
          <li><span className="swatch" style={{ background: "#e8a33d" }} /> Medium risk</li>
          <li><span className="swatch" style={{ background: "#d64545" }} /> High risk</li>
          {run && (
            <li>
              <span
                className="swatch route"
                style={{
                  background: run.objective === "shortest" ? "#2f5d80" : "#4f7f63",
                }}
              />
              Selected {run.objective} route
            </li>
          )}
          <li><span className="dot visited" /> Visited</li>
        </ul>
        {run && (
          <div className="progress" aria-hidden="true">
            <div
              className="progress-bar"
              style={{ width: `${total ? Math.min(100, (frame / total) * 100) : 0}%` }}
            />
          </div>
        )}
        <p className="status" aria-live="polite">{status}</p>
      </section>

      <aside className="panel side">
        <div className="field">
          <span className="label">Algorithm</span>
          <select
            value={algorithm}
            onChange={(e) => {
              setAlgorithm(e.target.value as Algorithm);
              reset();
            }}
            aria-label="Algorithm"
          >
            {ALGORITHMS.map((a) => (
              <option key={a.id} value={a.id}>{a.label}</option>
            ))}
          </select>
        </div>

        <div className="field">
          <span className="label">Goal</span>
          <div className="segmented" role="group" aria-label="Goal">
            {(["shortest", "safest"] as Objective[]).map((o) => (
              <button
                key={o}
                type="button"
                className={o === objective ? "seg active " + o : "seg " + o}
                aria-pressed={o === objective}
                onClick={() => {
                  setObjective(o);
                  reset();
                }}
              >
                {o === "shortest" ? "Shortest" : "Safest"}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label className="label" htmlFor="speed">Speed</label>
          <input
            id="speed"
            type="range"
            min={1}
            max={6}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          />
        </div>

        <div className="actions">
          <button type="button" className="primary" onClick={onPrimary}>{primaryLabel}</button>
          <button type="button" className="ghost" onClick={reset} disabled={!run}>Reset</button>
        </div>
        {failed && <p className="notice">Could not reach the back end.</p>}

        <h2 className="side-title">Results</h2>
        {run && (
          <p className="run-note">
            {run.mock
              ? "Canned Dijkstra result; it is not computed."
              : `Computed ${run.algorithm} search on the mock map.`}
          </p>
        )}
        <div className="stats">
          <div className="stat">
            <span className="stat-label">Nodes examined</span>
            <span className="stat-value">
              {run ? (done ? run.metrics.nodes_examined : visitedCount) : "-"}
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">Route length</span>
            <span className="stat-value">
              {run && done ? run.metrics.route_length.toFixed(2) : "-"}
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">Route risk</span>
            <span className="stat-value">
              {run && done ? run.metrics.route_risk.toFixed(2) : "-"}
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">Run time</span>
            <span className="stat-value small">
              {run ? (run.metrics.run_time_ms === null ? "n/a (mock)" : `${run.metrics.run_time_ms} ms`) : "-"}
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
