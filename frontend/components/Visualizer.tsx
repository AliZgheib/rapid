"use client";

import Link from "next/link";
import { paletteFor, riskColor } from "@/lib/mapStyle";
import { useEffect, useRef, useState } from "react";
import RouteMap from "@/components/RouteMap";
import { getGraph, getRoute, type Graph, type RouteRun } from "@/lib/api";

const STEP_MS = 340; // time per animation step
const ALGORITHM = "astar"; // the routes come from A*; the page does not ask the visitor to choose

// Home: one full-screen stage. The shortest route draws first, then the safest, and both stay.
export default function Visualizer() {
  const palette = paletteFor();
  const [graph, setGraph] = useState<Graph | null>(null);
  const [shortest, setShortest] = useState<RouteRun | null>(null);
  const [safest, setSafest] = useState<RouteRun | null>(null);
  const [failed, setFailed] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const frameRef = useRef(0); // the same number, readable inside the timer

  function moveTo(next: number) {
    frameRef.current = next;
    setFrame(next);
  }

  // Load the map and both routes once.
  useEffect(() => {
    (async () => {
      const [g, a, b] = await Promise.all([
        getGraph(),
        getRoute(ALGORITHM, "shortest"),
        getRoute(ALGORITHM, "safest"),
      ]);
      if (!g || !a || !b) {
        setFailed(true);
        return;
      }
      setGraph(g);
      setShortest({ ...a, visited: [] }); // only the routes are animated, not the search
      setSafest({ ...b, visited: [] });
      // The animation starts by itself, but not again when you come back to a page that already ran it.
      if (frameRef.current === 0) setPlaying(true);
    })();
  }, []);

  // The key's bars are as long as the routes are, so the extra distance can be seen.
  const longest = shortest && safest ? Math.max(shortest.metrics.route_length, safest.metrics.route_length) : 1;
  const barWidth = (run: RouteRun | null) => (run ? Math.round((run.metrics.route_length / longest) * 120) : 0);

  const firstSteps = shortest ? shortest.path.length - 1 : 0;
  const steps = firstSteps + (safest ? safest.path.length - 1 : 0);

  // Draw once from A to B, then stop on the finished map.
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const next = frameRef.current + 1;
      if (next >= steps) {
        setPlaying(false);
        return;
      }
      moveTo(next);
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [playing, steps]);

  function replay() {
    moveTo(0);
    setResetKey((k) => k + 1);
    setPlaying(true);
  }

  const bar = `linear-gradient(90deg, ${palette.safe}, ${riskColor(palette, 0.15)}, ${riskColor(palette, 0.5)}, ${riskColor(palette, 1)})`;

  if (failed) {
    return (
      <main className="stage-wrap screen">
        <div className="notice">
          The back end is not reachable. Start it first, then reload this page (see the README).
        </div>
      </main>
    );
  }
  if (!graph || !shortest || !safest) {
    return (
      <main className="stage-wrap screen">
        <p className="muted">Loading the map...</p>
      </main>
    );
  }

  // At rest the map shows both finished routes. While playing it shows the current step.
  const shownFrame = playing ? frame : steps;

  return (
    <main className="stage-wrap screen">
      <div className="stage home-stage">
        <div className="stage-side home-side">
          <div>
            <p className="eyebrow">COMP 8700 &middot; Team T02</p>
            <h1>The shortest route is not always the safest.</h1>
            <p className="intro-lead">
              A street map tells you how long each street is, not how safe it is. We give every street in Windsor a
              risk score from police-reported incidents, then search for routes that balance distance and risk.
            </p>
          </div>

          <div className="home-actions">
            <Link href="/map" className="cta">Explore the Windsor map</Link>
            <button type="button" className="ghost" disabled={playing} onClick={replay}>
              {playing ? "Drawing..." : "\u21BB  Replay"}
            </button>
          </div>
        </div>

        <div className="home-right">
          <div className="stage-map">
            <RouteMap
              graph={graph}
              run={shortest}
              frame={Math.min(shownFrame, firstSteps)}
              compare={safest}
              compareFrame={Math.max(0, shownFrame - firstSteps)}
              palette={palette}
              resetKey={resetKey}
            />
          </div>

          <ul className="map-key" aria-label="Map key">
            <li>
              <span className="key-line" style={{ background: palette.shortest, width: barWidth(shortest) }} />
              <strong>Shortest</strong>
            </li>
            <li>
              <span className="key-line" style={{ background: palette.safest, width: barWidth(safest) }} />
              <strong>Safest</strong>
            </li>
            <li>
              Safer
              <span className="risk-bar" style={{ background: bar }} />
              Riskier streets
            </li>
          </ul>
        </div>
      </div>
    </main>
  );
}
