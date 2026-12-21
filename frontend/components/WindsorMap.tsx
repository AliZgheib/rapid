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
} from "@/lib/api";
import { paletteFor, riskColor, riskWidth } from "@/lib/mapStyle";

// Same street colours as the Home page: pale grey when safe, then light red up to strong red.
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

const ON_BY_DEFAULT = ["violent", "property", "other"];

function groupOf(category: string): (typeof GROUPS)[number] {
  return GROUPS.find((g) => g.categories.includes(category)) ?? GROUPS[GROUPS.length - 1];
}

type Pick = { node: NearestNode };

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
  const [algorithm, setAlgorithm] = useState<"astar" | "dijkstra">("astar");
  const [objective, setObjective] = useState<"shortest" | "safest">("safest");
  const [riskWeight, setRiskWeight] = useState(1);
  const [routeError, setRouteError] = useState(false);
  const [routeResult, setRouteResult] = useState<any>(null);
  const [routeComparison, setRouteComparison] = useState<any>(null);
  const [animationFrame, setAnimationFrame] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [compareAlgorithms, setCompareAlgorithms] = useState(false);
  const [algorithmComparison, setAlgorithmComparison] = useState<any>(null);
  const routeRequest = useRef(0);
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
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !mapEl.current || mapRef.current) return;
      leafletRef.current = L;
      // The wheel only zooms the map after you click it, so the page can still scroll past it.
      const map = L.map(mapEl.current, { preferCanvas: true, scrollWheelZoom: false }).setView([42.3, -83.05], 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      streetLayer.current = L.layerGroup().addTo(map);
      incidentLayer.current = L.layerGroup().addTo(map);
      pickLayer.current = L.layerGroup().addTo(map);
      routeLayer.current = L.layerGroup().addTo(map);

      map.on("mouseout", () => map.scrollWheelZoom.disable());
      map.on("click", async (e: Leaflet.LeafletMouseEvent) => {
        map.scrollWheelZoom.enable();
        const found = await getNearestNode(e.latlng.lat, e.latlng.lng);
        if (!found) return;
        // First click is the start, second is the goal, a third click starts over.
        const next = picksRef.current.length >= 2 ? [{ node: found }] : [...picksRef.current, { node: found }];
        picksRef.current = next;
        setPicks(next);
      });
      mapRef.current = map;
      setReady(true);
    })();
    return () => {
      cancelled = true;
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
      // Show all of Windsor the first time the streets arrive.
      mapRef.current?.invalidateSize();
      mapRef.current?.fitBounds(graph.bounds);
      fitted.current = true;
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

  useEffect(() => {
    const L = leafletRef.current;
    const layer = routeLayer.current;
    if (!ready || !L || !layer || !graph) return;

    layer.clearLayers();
    setRouteError(false);
    setRouteResult(null);
    setRouteComparison(null);
    setAlgorithmComparison(null);
    setAnimationFrame(0);
    setIsAnimating(false);
    const requestId = ++routeRequest.current;
    if (picks.length !== 2) return;

    if (compareAlgorithms) {
      // Fetch from BOTH algorithms for the selected objective
      Promise.all([
        getWindsorRoute(picks[0].node.node, picks[1].node.node, "dijkstra", objective, riskWeight),
        getWindsorRoute(picks[0].node.node, picks[1].node.node, "astar", objective, riskWeight),
      ]).then(([dijkstraRoute, astarRoute]) => {
        if (requestId !== routeRequest.current) return;
        
        if (!dijkstraRoute || !astarRoute) {
          setRouteError(true);
          return;
        }

        // Show A* result by default on the map
        setRouteResult(astarRoute);
        setAlgorithmComparison({ dijkstra: dijkstraRoute, astar: astarRoute });
        setIsAnimating(true);
        animationFrameRef.current = 0;
      });
    } else {
      // Fetch both shortest and safest for comparison (original behavior)
      Promise.all([
        getWindsorRoute(picks[0].node.node, picks[1].node.node, algorithm, "shortest", riskWeight),
        getWindsorRoute(picks[0].node.node, picks[1].node.node, algorithm, "safest", riskWeight),
      ]).then(([shortest, safest]) => {
        if (requestId !== routeRequest.current) return;
        
        const route = objective === "shortest" ? shortest : safest;
        if (!route || !shortest || !safest) {
          setRouteError(true);
          return;
        }

        setRouteResult(route);
        setRouteComparison({ shortest, safest });
        setIsAnimating(true);
        animationFrameRef.current = 0;
      });
    }
  }, [ready, graph, picks, algorithm, objective, riskWeight, compareAlgorithms]);

  // Animation loop for drawing route step-by-step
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

  // Draw the animated path with risk-based coloring
  useEffect(() => {
    const L = leafletRef.current;
    const layer = routeLayer.current;
    if (!ready || !L || !layer || !graph || !routeResult || animationFrame === 0) return;

    layer.clearLayers();
    const { riskColor } = require("@/lib/mapStyle");
    const palette = paletteFor();

    const path = routeResult.path.slice(0, animationFrame);
    const coordinates = path
      .map((nodeId: number) => graph.nodes[String(nodeId)])
      .filter((coordinate: any): coordinate is [number, number] => Boolean(coordinate));

    if (coordinates.length < 1) return;

    // Build a lookup for street risks: "fromNodeId,toNodeId" -> risk
    const streetRisks = new Map<string, number>();
    for (const [lat1, lon1, lat2, lon2, risk] of graph.streets) {
      // Find the nodes for these coordinates
      for (let i = 0; i < path.length - 1; i++) {
        const n1 = path[i];
        const n2 = path[i + 1];
        const [lat_n1, lon_n1] = graph.nodes[String(n1)] || [0, 0];
        const [lat_n2, lon_n2] = graph.nodes[String(n2)] || [0, 0];
        // Check if this street matches this edge (within small tolerance for floating point)
        if (Math.abs(lat1 - lat_n1) < 0.0001 && Math.abs(lon1 - lon_n1) < 0.0001 &&
            Math.abs(lat2 - lat_n2) < 0.0001 && Math.abs(lon2 - lon_n2) < 0.0001) {
          streetRisks.set(`${n1},${n2}`, risk);
        }
      }
    }

    // Draw individual segments with per-segment coloring
    for (let i = 0; i < coordinates.length - 1; i++) {
      const seg = coordinates.slice(i, i + 2);
      const nodeKey = `${path[i]},${path[i + 1]}`;
      const segmentRisk = streetRisks.get(nodeKey) ?? 0;
      const segmentColor = riskColor(palette, segmentRisk);
      
      L.polyline(seg, {
        color: segmentColor,
        weight: 5,
        opacity: 0.9,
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

  if (failed) {
    return (
      <main className="stage-wrap">
        <div className="notice">
          The back end is not reachable. Start it first, then reload this page (see the README).
        </div>
      </main>
    );
  }

  return (
    <main className="stage-wrap screen">
      <div className="stage">
        <div className="stage-side">
          <div>
            <p className="eyebrow">Windsor, Ontario</p>
            <h1>The real Windsor map.</h1>
            <p className="stage-lead">
              Streets from OpenStreetMap, coloured by a risk score built from police-reported incidents.
            </p>
          </div>

          <div className="stage-controls">
            <div className="toggle">
              <span className="toggle-label">Choose your route</span>
              <ol className="pick-steps" aria-live="polite">
                <li className={picks.length > 0 ? "done" : "active"}>
                  <span className="pick-badge">A</span>
                  <span>
                    {picks.length > 0 ? (
                      <>
                        <strong>Start set.</strong>
                      </>
                    ) : (
                      <strong>Click the map to choose a start</strong>
                    )}
                  </span>
                </li>
                <li className={picks.length >= 2 ? "done" : picks.length === 1 ? "active" : ""}>
                  <span className="pick-badge">B</span>
                  <span>
                    {picks.length >= 2 ? (
                      <>
                        <strong>Goal set.</strong>
                      </>
                    ) : picks.length === 1 ? (
                      <strong>Now click the map to choose a goal</strong>
                    ) : (
                      "Then choose a goal"
                    )}
                  </span>
                </li>
              </ol>
              <p className="toggle-note">
                After a click, the mouse wheel zooms the map.
                {picks.length >= 2 && " Click again to restart."}
              </p>
              <div className="toggle">
                <div className="toggle-switch">
                  <input 
                    type="checkbox" 
                    checked={compareAlgorithms} 
                    onChange={(e) => setCompareAlgorithms(e.target.checked)}
                    disabled={picks.length < 2}
                    id="compare-toggle"
                  />
                  <label htmlFor="compare-toggle" className="toggle-switch-label">
                    Compare Dijkstra vs A*
                  </label>
                </div>
                {!compareAlgorithms && (
                  <>
                    <label className="check">
                      Algorithm
                      <select value={algorithm} onChange={(e) => setAlgorithm(e.target.value as "astar" | "dijkstra")}>
                        <option value="astar">A*</option>
                        <option value="dijkstra">Dijkstra</option>
                      </select>
                    </label>
                  </>
                )}
                <label className="check">
                  Risk weight: {riskWeight.toFixed(1)}
                  <input
                    type="range"
                    min="0"
                    max="5"
                    step="0.5"
                    value={riskWeight}
                    onChange={(e) => setRiskWeight(Number(e.target.value))}
                  />
                </label>
                <p className="muted" style={{ fontSize: '0.85em', marginTop: '0.25rem', marginBottom: '0.5rem' }}>Risk weight of 0 finds the shortest path. Weight of 0 is high tolerance for risk, weight of 5 is low tolerance.</p>
                {routeError && <p className="muted">No route could be found.</p>}
                
                {routeResult && routeComparison && !compareAlgorithms && (
                  <div className="route-results">
                    <p className="muted" style={{ fontSize: '0.85em', marginBottom: '0.75rem' }}>
                      <strong>For project purposes:</strong> These metrics compare search algorithms on the safety vs. distance tradeoff using Dijkstra (uniform-cost) and A* on a street map scored by police-reported incidents.
                    </p>

                    {routeComparison.shortest && routeComparison.safest && (
                      <div className="tradeoff-statement" style={{ marginBottom: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid rgba(47, 93, 128, 0.2)' }}>
                        <p style={{ fontSize: '0.9em', color: 'var(--accent)', fontWeight: 500, margin: 0 }}>
                          The risk-aware route is <strong>{((routeComparison.safest.metrics.route_length / routeComparison.shortest.metrics.route_length - 1) * 100).toFixed(0)}% longer</strong> and has <strong>{((1 - routeComparison.safest.metrics.mean_edge_risk / routeComparison.shortest.metrics.mean_edge_risk) * 100).toFixed(0)}% lower mean edge risk</strong> than the shortest route.
                        </p>
                      </div>
                    )}
                    
                    <dl className="metrics">
                      <dt>Distance</dt>
                      <dd>{routeResult.metrics.route_length.toFixed(0)} m</dd>
                      
                      <dt>Mean Edge Risk</dt>
                      <dd>{routeResult.metrics.mean_edge_risk.toFixed(3)} (0–1)</dd>
                      
                      <dt>Risk Exposure</dt>
                      <dd>{routeResult.metrics.risk_exposure.toFixed(3)} m·risk</dd>
                      
                      <dt>Objective Cost</dt>
                      <dd>{routeResult.metrics.objective_cost.toFixed(3)}</dd>
                      
                      <dt>Algorithm time</dt>
                      <dd>{routeResult.metrics.run_time_ms.toFixed(2)} ms</dd>
                      
                      <dt>Nodes examined</dt>
                      <dd>{routeResult.metrics.nodes_examined}</dd>
                    </dl>

                    <button
                      type="button"
                      className="ghost"
                      style={{ marginTop: '0.5rem', fontSize: '0.9em' }}
                      disabled={isAnimating}
                      onClick={() => {
                        animationFrameRef.current = 0;
                        setAnimationFrame(0);
                        setIsAnimating(true);
                      }}
                    >
                      {isAnimating ? 'Drawing...' : '↻ Replay animation'}
                    </button>
                  </div>
                )}

                {routeResult && algorithmComparison && compareAlgorithms && (
                  <div className="route-results">
                    <p className="muted" style={{ fontSize: '0.85em', marginBottom: '0.75rem' }}>
                      <strong>For project purposes:</strong> Both algorithms optimize the configured objective using different strategies. Dijkstra explores uniformly; A* uses straight-line distance to guide search toward the goal. Their costs and paths should be compared for each route and risk weight.
                    </p>

                    <div style={{ marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid rgba(47, 93, 128, 0.2)' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        {/* Dijkstra */}
                        <div style={{ padding: '0.75rem', backgroundColor: 'rgba(47, 93, 128, 0.05)', borderRadius: '0.375rem', border: '1px solid rgba(47, 93, 128, 0.15)' }}>
                          <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '0.95em', color: 'var(--accent)' }}>Dijkstra</h3>
                          <dl style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem 0.75rem', fontSize: '0.9em', margin: 0 }}>
                            <dt style={{ fontWeight: 500, color: 'var(--accent)' }}>Distance</dt>
                            <dd style={{ margin: 0 }}>{algorithmComparison.dijkstra.metrics.route_length.toFixed(0)} m</dd>
                            
                            <dt style={{ fontWeight: 500, color: 'var(--accent)' }}>Mean Edge Risk</dt>
                            <dd style={{ margin: 0 }}>{algorithmComparison.dijkstra.metrics.mean_edge_risk.toFixed(3)}</dd>
                            
                            <dt style={{ fontWeight: 500, color: 'var(--accent)' }}>Risk Exposure</dt>
                            <dd style={{ margin: 0 }}>{algorithmComparison.dijkstra.metrics.risk_exposure.toFixed(3)}</dd>
                            
                            <dt style={{ fontWeight: 500, color: 'var(--accent)' }}>Nodes examined</dt>
                            <dd style={{ margin: 0, fontWeight: 600, color: '#d9534f' }}>{algorithmComparison.dijkstra.metrics.nodes_examined}</dd>
                            
                            <dt style={{ fontWeight: 500, color: 'var(--accent)' }}>Time</dt>
                            <dd style={{ margin: 0 }}>{algorithmComparison.dijkstra.metrics.run_time_ms.toFixed(2)} ms</dd>
                          </dl>
                        </div>

                        {/* A* */}
                        <div style={{ padding: '0.75rem', backgroundColor: 'rgba(76, 175, 80, 0.05)', borderRadius: '0.375rem', border: '1px solid rgba(76, 175, 80, 0.15)' }}>
                          <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '0.95em', color: '#4caf50' }}>A* (Heuristic)</h3>
                          <dl style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem 0.75rem', fontSize: '0.9em', margin: 0 }}>
                            <dt style={{ fontWeight: 500, color: '#4caf50' }}>Distance</dt>
                            <dd style={{ margin: 0 }}>{algorithmComparison.astar.metrics.route_length.toFixed(0)} m</dd>
                            
                            <dt style={{ fontWeight: 500, color: '#4caf50' }}>Mean Edge Risk</dt>
                            <dd style={{ margin: 0 }}>{algorithmComparison.astar.metrics.mean_edge_risk.toFixed(3)}</dd>
                            
                            <dt style={{ fontWeight: 500, color: '#4caf50' }}>Risk Exposure</dt>
                            <dd style={{ margin: 0 }}>{algorithmComparison.astar.metrics.risk_exposure.toFixed(3)}</dd>
                            
                            <dt style={{ fontWeight: 500, color: '#4caf50' }}>Nodes examined</dt>
                            <dd style={{ margin: 0, fontWeight: 600, color: '#4caf50' }}>{algorithmComparison.astar.metrics.nodes_examined}</dd>
                            
                            <dt style={{ fontWeight: 500, color: '#4caf50' }}>Time</dt>
                            <dd style={{ margin: 0 }}>{algorithmComparison.astar.metrics.run_time_ms.toFixed(2)} ms</dd>
                          </dl>
                        </div>
                      </div>

                      {/* Efficiency Ratio */}
                      <div style={{ marginTop: '1rem', padding: '0.75rem', backgroundColor: '#fffacd', borderRadius: '0.375rem', border: '1px solid #ffd700' }}>
                        {(() => {
                          const dijkstraNodes = algorithmComparison.dijkstra.metrics.nodes_examined;
                          const astarNodes = algorithmComparison.astar.metrics.nodes_examined;
                          const fewedNodesPct = dijkstraNodes > 0 
                            ? Math.round(((dijkstraNodes - astarNodes) / dijkstraNodes) * 100)
                            : 0;
                          
                          return (
                            <p style={{ margin: 0, fontSize: '0.95em', fontWeight: 500, color: '#333' }}>
                              🚀 <strong>A* examined {fewedNodesPct}% fewer nodes</strong>
                              <br />
                              <span style={{ fontSize: '0.85em', color: '#666' }}>
                                A* examined {astarNodes} nodes vs Dijkstra's {dijkstraNodes}
                              </span>
                            </p>
                          );
                        })()}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="ghost"
                      style={{ marginTop: '0.5rem', fontSize: '0.9em' }}
                      disabled={isAnimating}
                      onClick={() => {
                        animationFrameRef.current = 0;
                        setAnimationFrame(0);
                        setIsAnimating(true);
                      }}
                    >
                      {isAnimating ? 'Drawing...' : '↻ Replay animation'}
                    </button>
                  </div>
                )}
              </div>

              {picks.length > 0 && (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    picksRef.current = [];
                    setPicks([]);
                    setRouteResult(null);
                    setRouteComparison(null);
                    setAlgorithmComparison(null);
                    setAnimationFrame(0);
                    setIsAnimating(false);
                  }}
                >
                  Clear
                </button>
              )}
            </div>

            <div className="toggle">
              <span className="toggle-label">Show on the map</span>
              <label className="check">
                <input type="checkbox" checked={showStreets} onChange={(e) => setShowStreets(e.target.checked)} />
                Streets, coloured by risk
              </label>
              {incidentStatus === "loaded" && GROUPS.map((g) => (
                <label key={g.id} className="check">
                  <input type="checkbox" checked={enabled.has(g.id)} onChange={() => toggle(g.id)} />
                  <span className="dot-swatch" style={{ background: g.color }} />
                  <span>
                    {g.label}
                    <span className="muted"> ({(counts.get(g.id) ?? 0).toLocaleString()})</span>
                  </span>
                </label>
              ))}
              {incidentStatus === "loading" && <p className="muted">Loading incident overlay...</p>}
            </div>
          </div>

          <div className="stage-foot">
            <ul className="map-key" aria-label="Street risk">
              <li>
                Safer
                <span className="risk-bar" style={{ background: riskBar }} />
                Riskier streets
              </li>
            </ul>
          </div>
        </div>

        <div className="stage-map fill">
          <div ref={mapEl} className="real-map" />
        </div>
      </div>
    </main>
  );
}
