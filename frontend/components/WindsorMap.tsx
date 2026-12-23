"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import {
  getNearestNode,
  getWindsorRoute,
  getWindsorGraph,
  getWindsorIncidents,
  type NearestNode,
  type WindsorGraph,
  type WindsorIncidents,
  type WindsorRouteRun,
} from "@/lib/api";
import { paletteFor, riskColor, riskWidth } from "@/lib/mapStyle";

// Same street colours as the Home page: pale when safe, then light red up to strong red.
const palette = paletteFor();
const riskBar = `linear-gradient(90deg, ${palette.safe}, ${riskColor(palette, 0.15)}, ${riskColor(palette, 0.5)}, ${riskColor(palette, 1)})`;

// Incident categories, grouped so the panel stays short. The last group is not used for risk.
const GROUPS = [
  {
    id: "violent",
    label: "Violent crime and threats",
    color: "#7c1d6f",
    categories: ["Assault", "Robbery", "Sexual Violations", "Offensive Weapons", "Threats/Harassment", "Arson"],
  },
  {
    id: "property",
    label: "Property crime",
    color: "#2f5d80",
    categories: ["Theft", "Break and Enter", "Possession Stolen Property", "Mischief"],
  },
  {
    id: "other",
    label: "Drugs and impaired driving",
    color: "#4f7f63",
    categories: ["Controlled Drug", "Impaired Operation Motor Veh"],
  },
  { id: "ignored", label: "Not used for risk (traffic, fraud, other)", color: "#9ca3af", categories: [] as string[] },
];

// The dots hide the red streets, so they start switched off. The Layers section turns them on.
const ON_BY_DEFAULT: string[] = [];

function groupOf(category: string): (typeof GROUPS)[number] {
  return GROUPS.find((g) => g.categories.includes(category)) ?? GROUPS[GROUPS.length - 1];
}

const distance = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
const timeMs = (ms: number | null) => (ms === null ? "n/a" : `${ms.toFixed(2)} ms`);

type Pick = { node: NearestNode };
type CompareState =
  | { status: "closed" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; dijkstra: WindsorRouteRun; astar: WindsorRouteRun; weight: number };
type Objective = "shortest" | "safest";
type AlgorithmId = "astar" | "dijkstra";

// The route on the map always uses the risk weight from the slider (a weight of 0 is the shortest route).
const objective: Objective = "safest";

// Space the floating panel takes on the left of the map (px), so routes are fitted beside it.
const PANEL_SPACE = 400;

export default function WindsorMap() {
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const incidentLayer = useRef<Leaflet.LayerGroup | null>(null);
  const routeLayer = useRef<Leaflet.LayerGroup | null>(null);
  const streetLayer = useRef<Leaflet.LayerGroup | null>(null);
  const pickLayer = useRef<Leaflet.LayerGroup | null>(null);
  const picksRef = useRef<Pick[]>([]);
  const fitted = useRef(false);

  const [graph, setGraph] = useState<WindsorGraph | null>(null);
  const [incidents, setIncidents] = useState<WindsorIncidents | null>(null);
  const [incidentStatus, setIncidentStatus] = useState<"loading" | "loaded" | "unavailable">("loading");
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [showStreets, setShowStreets] = useState(true);
  const [enabled, setEnabled] = useState<Set<string>>(new Set(ON_BY_DEFAULT));
  const [picks, setPicks] = useState<Pick[]>([]);
  const [algorithm, setAlgorithm] = useState<AlgorithmId>("astar");
  const [riskWeight, setRiskWeight] = useState(1);
  const [routeError, setRouteError] = useState(false);
  const [routeResult, setRouteResult] = useState<WindsorRouteRun | null>(null);
  const [routeComparison, setRouteComparison] = useState<{ shortest: WindsorRouteRun; safest: WindsorRouteRun } | null>(null);
  const [animationFrame, setAnimationFrame] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [compare, setCompare] = useState<CompareState>({ status: "closed" });
  const compareRequest = useRef(0);
  const [panelOpen, setPanelOpen] = useState(true);
  const routeRequest = useRef(0);
  const routeShown = useRef(false);
  const sliderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sliderValue, setSliderValue] = useState(1);
  const animationFrameRef = useRef(0);

  // Load the data.
  useEffect(() => {
    getWindsorGraph().then((g) => (g ? setGraph(g) : setFailed(true)));
    getWindsorIncidents().then((i) => {
      if (i) {
        setIncidents(i);
        setIncidentStatus("loaded");
      } else {
        setIncidentStatus("unavailable");
      }
    });
  }, []);

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    let sizeWatcher: ResizeObserver | null = null;
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !mapEl.current || mapRef.current) return;
      leafletRef.current = L;
      // The map fills the page, so the wheel can always zoom it. Zoom buttons sit top right, away from the panel.
      const map = L.map(mapEl.current, { preferCanvas: true, zoomControl: false }).setView([42.3, -83.05], 12);
      L.control.zoom({ position: "topright" }).addTo(map);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      streetLayer.current = L.layerGroup().addTo(map);
      incidentLayer.current = L.layerGroup().addTo(map);
      pickLayer.current = L.layerGroup().addTo(map);
      routeLayer.current = L.layerGroup().addTo(map);

      map.on("click", async (e: Leaflet.LeafletMouseEvent) => {
        const found = await getNearestNode(e.latlng.lat, e.latlng.lng);
        if (!found) return;
        // First click is the start, second is the goal, a third click starts over.
        const next = picksRef.current.length >= 2 ? [{ node: found }] : [...picksRef.current, { node: found }];
        picksRef.current = next;
        setPicks(next);
      });
      // Keep the map sized to its box, so the first fit and later layout changes stay correct.
      sizeWatcher = new ResizeObserver(() => map.invalidateSize());
      sizeWatcher.observe(mapEl.current);
      mapRef.current = map;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      sizeWatcher?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // Streets, coloured by risk.
  useEffect(() => {
    const L = leafletRef.current;
    const layer = streetLayer.current;
    if (!ready || !L || !layer || !graph) return;
    layer.clearLayers();
    if (!fitted.current) {
      // Show all of Windsor the first time the streets arrive, beside the panel.
      const wide = window.innerWidth > 900;
      const map = mapRef.current;
      fitted.current = true;
      // Wait one frame so the page has its final size before fitting.
      requestAnimationFrame(() => {
        map?.invalidateSize();
        map?.fitBounds(graph.bounds, { paddingTopLeft: [wide ? PANEL_SPACE : 20, 20], paddingBottomRight: [20, 20] });
      });
    }
    if (!showStreets) return;
    const renderer = L.canvas({ padding: 0.3 });
    for (const [la1, lo1, la2, lo2, risk, name] of graph.streets) {
      const line = L.polyline(
        [[la1, lo1], [la2, lo2]],
        { color: riskColor(palette, risk), weight: riskWidth(risk) * 0.6, opacity: risk >= 0.12 ? 0.95 : 0.7, renderer },
      );
      line.bindTooltip(`${name ?? "Unnamed street"}, risk ${risk.toFixed(2)}`, { sticky: true });
      line.addTo(layer);
    }
  }, [ready, graph, showStreets]);

  // Incidents, only the groups that are switched on.
  useEffect(() => {
    const L = leafletRef.current;
    const layer = incidentLayer.current;
    if (!ready || !L || !layer || !incidents) return;
    layer.clearLayers();
    const renderer = L.canvas({ padding: 0.3 });
    for (const [lat, lon, ci, month] of incidents.incidents) {
      const category = incidents.categories[ci];
      const group = groupOf(category);
      if (!enabled.has(group.id)) continue;
      L.circleMarker([lat, lon], {
        radius: 2.5,
        stroke: false,
        fillColor: group.color,
        fillOpacity: 0.4,
        renderer,
      })
        .bindTooltip(`${category}, ${month}`)
        .addTo(layer);
    }
  }, [ready, incidents, enabled]);

  // Start and goal markers.
  useEffect(() => {
    const L = leafletRef.current;
    const layer = pickLayer.current;
    if (!ready || !L || !layer) return;
    layer.clearLayers();
    picks.forEach((p, i) => {
      const label = i === 0 ? "A" : "B";
      L.marker([p.node.lat, p.node.lon], {
        icon: L.divIcon({ className: "pick-marker", html: `<span>${label}</span>`, iconSize: [28, 28], iconAnchor: [14, 14] }),
        zIndexOffset: 1000,
      })
        .bindTooltip(i === 0 ? "Start" : "Goal")
        .addTo(layer);
    });
  }, [ready, picks]);

  const counts = useMemo(() => {
    const out = new Map<string, number>();
    incidents?.incidents.forEach(([, , ci]) => {
      const id = groupOf(incidents.categories[ci]).id;
      out.set(id, (out.get(id) ?? 0) + 1);
    });
    return out;
  }, [incidents]);

  // Ask the back end for the route(s) whenever the picks or the options change.
  useEffect(() => {
    const L = leafletRef.current;
    const layer = routeLayer.current;
    if (!ready || !L || !layer || !graph) return;

    // When only a setting changed, keep the old route on screen until the new one arrives, so nothing flickers.
    const keepOld = picks.length === 2 && routeShown.current;
    setRouteError(false);
    if (!keepOld) {
      layer.clearLayers();
      routeShown.current = false;
      setRouteResult(null);
      setRouteComparison(null);
      setAnimationFrame(0);
      setIsAnimating(false);
    }
    const requestId = ++routeRequest.current;
    if (picks.length !== 2) return;

    // Zoom to the route, beside the panel.
    const fitRoute = (path: number[]) => {
      const points = path
        .map((id) => graph.nodes[String(id)])
        .filter((p): p is [number, number] => Boolean(p));
      if (points.length < 2) return;
      const wide = window.innerWidth > 900;
      mapRef.current?.fitBounds(points, {
        paddingTopLeft: [wide ? PANEL_SPACE : 40, 60],
        paddingBottomRight: [60, 60],
        maxZoom: 16,
      });
    };

    // Show a route: a new pick zooms to it and draws it step by step, a setting change shows it at once.
    const show = (path: number[]) => {
      if (keepOld) {
        animationFrameRef.current = path.length;
        setAnimationFrame(path.length);
        setIsAnimating(false);
      } else {
        fitRoute(path);
        animationFrameRef.current = 0;
        setIsAnimating(true);
      }
      routeShown.current = true;
    };

    const [from, to] = [picks[0].node.node, picks[1].node.node];

    // Shortest and safest, so the two can be compared.
    Promise.all([
      getWindsorRoute(from, to, algorithm, "shortest", riskWeight),
      getWindsorRoute(from, to, algorithm, "safest", riskWeight),
    ]).then(([shortest, safest]) => {
      if (requestId !== routeRequest.current) return;
      const route = objective === "shortest" ? shortest : safest;
      if (!route || !shortest || !safest) {
        setRouteError(true);
        return;
      }
      setRouteResult(route);
      setRouteComparison({ shortest, safest });
      show(route.path);
    });
  }, [ready, graph, picks, algorithm, riskWeight]);

  // Esc closes the comparison window.
  const compareOpen = compare.status !== "closed";
  useEffect(() => {
    if (!compareOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCompare({ status: "closed" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compareOpen]);

  // Animation loop for drawing the route step by step.
  useEffect(() => {
    if (!isAnimating || !routeResult || !graph || !leafletRef.current) return;

    const timer = setInterval(() => {
      animationFrameRef.current += 1;
      setAnimationFrame(animationFrameRef.current);

      if (animationFrameRef.current >= routeResult.path.length) {
        setIsAnimating(false);
      }
    }, 150);

    return () => clearInterval(timer);
  }, [isAnimating, routeResult, graph]);

  // Draw the animated path, each piece coloured by the risk of its street.
  useEffect(() => {
    const L = leafletRef.current;
    const layer = routeLayer.current;
    if (!ready || !L || !layer || !graph || !routeResult || animationFrame === 0) return;

    layer.clearLayers();

    const path = routeResult.path.slice(0, animationFrame);
    const coordinates = path
      .map((nodeId) => graph.nodes[String(nodeId)])
      .filter((coordinate): coordinate is [number, number] => Boolean(coordinate));

    if (coordinates.length < 1) return;

    // Look up street risks by their end points: "fromNodeId,toNodeId" -> risk.
    const streetRisks = new Map<string, number>();
    for (const [lat1, lon1, lat2, lon2, risk] of graph.streets) {
      for (let i = 0; i < path.length - 1; i++) {
        const [latA, lonA] = graph.nodes[String(path[i])] || [0, 0];
        const [latB, lonB] = graph.nodes[String(path[i + 1])] || [0, 0];
        const near = (la: number, lo: number, lb: number, ob: number) => Math.abs(la - lb) < 0.0001 && Math.abs(lo - ob) < 0.0001;
        // A street is stored once, but the route can travel it in either direction.
        const forward = near(lat1, lon1, latA, lonA) && near(lat2, lon2, latB, lonB);
        const backward = near(lat1, lon1, latB, lonB) && near(lat2, lon2, latA, lonA);
        if (forward || backward) {
          streetRisks.set(`${path[i]},${path[i + 1]}`, risk);
        }
      }
    }

    // A white outline first, so the route stands out from the streets underneath.
    L.polyline(coordinates, { color: "#ffffff", weight: 10, opacity: 0.95, lineCap: "round", lineJoin: "round" }).addTo(layer);
    L.polyline(coordinates, { color: "#1f2937", weight: 7.5, opacity: 0.35, lineCap: "round", lineJoin: "round" }).addTo(layer);

    for (let i = 0; i < coordinates.length - 1; i++) {
      const segmentRisk = streetRisks.get(`${path[i]},${path[i + 1]}`) ?? 0;
      L.polyline(coordinates.slice(i, i + 2), {
        color: riskColor(palette, segmentRisk),
        weight: 5,
        opacity: 1,
        lineCap: "round",
      }).addTo(layer);
    }
  }, [animationFrame, routeResult, graph, ready]);

  function toggle(id: string) {
    setEnabled((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearPicks() {
    picksRef.current = [];
    setPicks([]);
  }

  // Run both algorithms on the chosen points and show them side by side in a window.
  function openCompare() {
    if (picks.length !== 2) return;
    const [from, to] = [picks[0].node.node, picks[1].node.node];
    const weight = riskWeight;
    const requestId = ++compareRequest.current;
    setCompare({ status: "loading" });
    Promise.all([
      getWindsorRoute(from, to, "dijkstra", objective, weight),
      getWindsorRoute(from, to, "astar", objective, weight),
    ]).then(([dijkstra, astar]) => {
      if (requestId !== compareRequest.current) return;
      setCompare(dijkstra && astar ? { status: "ready", dijkstra, astar, weight } : { status: "error" });
    });
  }

  function closeCompare() {
    compareRequest.current += 1;
    setCompare({ status: "closed" });
  }

  function replay() {
    animationFrameRef.current = 0;
    setAnimationFrame(0);
    setIsAnimating(true);
  }

  if (failed) {
    return (
      <main className="stage-wrap">
        <div className="notice">
          The back end is not reachable. Start it first, then reload this page (see the README).
        </div>
      </main>
    );
  }

  const hasRoute = picks.length === 2;
  const loadingMap = !graph || !ready;
  const routeLoading = hasRoute && !routeResult && !routeError;

  // The headline for the shortest-versus-safest comparison.
  let tradeoff: string | null = null;
  if (routeComparison) {
    const { shortest, safest } = routeComparison;
    const longer = (safest.metrics.route_length / shortest.metrics.route_length - 1) * 100;
    const lower = shortest.metrics.mean_edge_risk > 0
      ? (1 - safest.metrics.mean_edge_risk / shortest.metrics.mean_edge_risk) * 100
      : 0;
    tradeoff = riskWeight === 0
      ? "With the risk weight at 0 the route is the shortest one."
      : Math.round(lower) > 0
        ? `This route is ${Math.round(longer)}% longer and has ${Math.round(lower)}% lower mean street risk than the shortest route.`
        : "At this setting the route is about as safe as the shortest one. Move the slider right to avoid risky streets.";
  }

  const step1 = picks.length > 0 ? "done" : "active";
  const step2 = picks.length >= 2 ? "done" : picks.length === 1 ? "active" : "";

  return (
    <main className="map-page screen">
      <div ref={mapEl} className={"real-map map-full" + (hasRoute ? "" : " picking")} />

      {loadingMap && (
        <div className="map-loading" role="status">
          Loading the Windsor map...
        </div>
      )}

      {!panelOpen && (
        <button type="button" className="map-open" onClick={() => setPanelOpen(true)}>
          Route options
        </button>
      )}

      {panelOpen && (
        <aside className="map-panel" aria-label="Route planner">
          <div className="map-panel-head">
            <div>
              <p className="eyebrow">Windsor, Ontario</p>
              <h1>Plan a route</h1>
            </div>
            <button type="button" className="map-collapse" onClick={() => setPanelOpen(false)} aria-label="Hide the panel">
              &laquo;
            </button>
          </div>

          <section className="map-section">
            <ol className={"pick-steps" + (picks.length >= 2 ? " compact" : "")} aria-live="polite">
              <li className={step1}>
                <span className="pick-badge">A</span>
                <span>{picks.length > 0 ? <strong>Start set</strong> : <strong>Click the map to choose a start</strong>}</span>
              </li>
              <li className={step2}>
                <span className="pick-badge">B</span>
                <span>
                  {picks.length >= 2 ? (
                    <strong>Goal set</strong>
                  ) : picks.length === 1 ? (
                    <strong>Now click the map to choose a goal</strong>
                  ) : (
                    "Then choose a goal"
                  )}
                </span>
              </li>
            </ol>
            {picks.length > 0 && (
              <div className="map-row">
                <button type="button" className="ghost" onClick={clearPicks}>
                  Clear points
                </button>
                {picks.length >= 2 && <span className="map-hint">Click the map to restart.</span>}
              </div>
            )}
          </section>

          <section className="map-section">
            <h2 className="map-title">Route settings</h2>

            <div className="map-field">
              <label htmlFor="algorithm" className="map-field-label">Algorithm</label>
              <div className="select-wrap">
                <select
                  id="algorithm"
                  value={algorithm}
                  onChange={(e) => setAlgorithm(e.target.value as AlgorithmId)}
                >
                  <option value="astar">A* (straight-line heuristic)</option>
                  <option value="dijkstra">Dijkstra (uniform-cost)</option>
                </select>
              </div>
              <span className="map-hint">
                {algorithm === "astar"
                  ? "Guides the search toward the goal, so it examines fewer nodes."
                  : "Explores outward by cost until it reaches the goal."}
              </span>
            </div>

            <label className="map-field">
              <span className="map-field-top">
                <span>Route preference</span>
                <span className="map-hint">Risk weight {sliderValue.toFixed(1)}</span>
              </span>
              <input
                type="range"
                min="0"
                max="5"
                step="0.5"
                value={sliderValue}
                onChange={(e) => {
                  // The route is asked for once the slider rests, not at every step of the drag.
                  const value = Number(e.target.value);
                  setSliderValue(value);
                  if (sliderTimer.current) clearTimeout(sliderTimer.current);
                  sliderTimer.current = setTimeout(() => setRiskWeight(value), 300);
                }}
              />
              <span className="map-field-ends">
                <span>Shortest</span>
                <span>Safest</span>
              </span>
              <span className="map-hint">Move right to avoid risky streets, even if the route gets longer.</span>
            </label>

          </section>

          {(hasRoute || routeError) && (
            <section className="map-section map-results" aria-live="polite">
              <h2 className="map-title">Result</h2>

              {routeLoading && <p className="map-hint">Finding the route...</p>}
              {routeError && <p className="map-error">No route could be found between these points.</p>}

              {routeResult && routeComparison && (
                <>
                  {tradeoff && <p className="map-headline">{tradeoff}</p>}
                  <div className="stat-grid">
                    <div className="stat-card">
                      <span className="stat-label">Distance</span>
                      <span className="stat-value">{distance(routeResult.metrics.route_length)}</span>
                    </div>
                    <div className="stat-card">
                      <span className="stat-label">Mean street risk</span>
                      <span className="stat-value">{routeResult.metrics.mean_edge_risk.toFixed(3)}</span>
                    </div>
                  </div>
                  <details className="map-details">
                    <summary>Search details</summary>
                    <dl className="metrics">
                      <dt>Risk exposure</dt>
                      <dd>{routeResult.metrics.risk_exposure.toFixed(3)} m risk</dd>
                      <dt>Objective cost</dt>
                      <dd>{routeResult.metrics.objective_cost.toFixed(3)}</dd>
                      <dt>Nodes examined</dt>
                      <dd>{routeResult.metrics.nodes_examined}</dd>
                      <dt>Algorithm time</dt>
                      <dd>{timeMs(routeResult.metrics.run_time_ms)}</dd>
                    </dl>
                  </details>
                </>
              )}

              {routeResult && (
                <div className="map-actions">
                  <button type="button" className="map-compare" onClick={openCompare}>
                    Compare algorithms
                  </button>
                  <button type="button" className="ghost" disabled={isAnimating} onClick={replay}>
                    {isAnimating ? "Drawing..." : "Replay drawing"}
                  </button>
                </div>
              )}
            </section>
          )}

          <details className="map-section map-layers">
            <summary className="map-title">Layers</summary>
            <label className="check">
              <input type="checkbox" checked={showStreets} onChange={(e) => setShowStreets(e.target.checked)} />
              Streets, coloured by risk
            </label>
            {incidentStatus === "loaded" &&
              GROUPS.map((g) => (
                <label key={g.id} className="check">
                  <input type="checkbox" checked={enabled.has(g.id)} onChange={() => toggle(g.id)} />
                  <span className="dot-swatch" style={{ background: g.color }} />
                  <span>
                    {g.label}
                    <span className="muted"> ({(counts.get(g.id) ?? 0).toLocaleString()})</span>
                  </span>
                </label>
              ))}
            {incidentStatus === "loading" && <p className="map-hint">Loading the incident overlay...</p>}
            {incidentStatus === "unavailable" && (
              <p className="map-hint">The incident overlay is not available from this server.</p>
            )}
          </details>
        </aside>
      )}

      {compare.status !== "closed" && (
        <div className="modal-backdrop" onClick={closeCompare}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="compare-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2 id="compare-title">Dijkstra and A*</h2>
              <button type="button" className="map-collapse" onClick={closeCompare} aria-label="Close" autoFocus>
                &times;
              </button>
            </div>

            {compare.status === "loading" && <p className="map-hint">Running both algorithms...</p>}
            {compare.status === "error" && <p className="map-error">The comparison could not be run for these points.</p>}

            {compare.status === "ready" && (() => {
              const d = compare.dijkstra.metrics;
              const a = compare.astar.metrics;
              const fewer = d.nodes_examined > 0 ? Math.round(((d.nodes_examined - a.nodes_examined) / d.nodes_examined) * 100) : 0;
              const samePath = JSON.stringify(compare.dijkstra.path) === JSON.stringify(compare.astar.path);
              const rows: { label: string; dij: string; ast: string; better?: "dij" | "ast" }[] = [
                { label: "Distance", dij: distance(d.route_length), ast: distance(a.route_length) },
                { label: "Mean street risk", dij: d.mean_edge_risk.toFixed(3), ast: a.mean_edge_risk.toFixed(3) },
                { label: "Risk exposure", dij: d.risk_exposure.toFixed(3), ast: a.risk_exposure.toFixed(3) },
                { label: "Objective cost", dij: d.objective_cost.toFixed(3), ast: a.objective_cost.toFixed(3) },
                {
                  label: "Nodes examined",
                  dij: String(d.nodes_examined),
                  ast: String(a.nodes_examined),
                  better: a.nodes_examined < d.nodes_examined ? "ast" : a.nodes_examined > d.nodes_examined ? "dij" : undefined,
                },
                {
                  label: "Run time",
                  dij: timeMs(d.run_time_ms),
                  ast: timeMs(a.run_time_ms),
                  better:
                    d.run_time_ms !== null && a.run_time_ms !== null && d.run_time_ms !== a.run_time_ms
                      ? a.run_time_ms < d.run_time_ms ? "ast" : "dij"
                      : undefined,
                },
              ];
              return (
                <>
                  <p className="map-headline modal-headline">
                    {fewer > 0
                      ? `A* examined ${fewer}% fewer nodes than Dijkstra (${a.nodes_examined} against ${d.nodes_examined}).`
                      : fewer < 0
                        ? `A* examined ${Math.abs(fewer)}% more nodes than Dijkstra (${a.nodes_examined} against ${d.nodes_examined}).`
                        : `Both examined ${d.nodes_examined} nodes.`}{" "}
                    {samePath ? "Both found the same route." : "The two routes differ."}
                  </p>
                  <table className="compare-table">
                    <thead>
                      <tr>
                        <th scope="col"><span className="visually-hidden">Measure</span></th>
                        <th scope="col">Dijkstra</th>
                        <th scope="col">A*</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.label}>
                          <th scope="row">{r.label}</th>
                          <td className={r.better === "dij" ? "best" : ""}>{r.dij}</td>
                          <td className={r.better === "ast" ? "best" : ""}>{r.ast}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="map-hint">
                    Same start, goal and risk weight ({compare.weight.toFixed(1)}) for both. The map shows the route from the algorithm chosen in the panel. Run times come from a single run.
                  </p>
                </>
              );
            })()}
          </div>
        </div>
      )}

      <div className="map-legend" aria-label="Street risk">
        <span>Safer</span>
        <span className="risk-bar" style={{ background: riskBar }} />
        <span>Riskier streets</span>
      </div>
    </main>
  );
}
