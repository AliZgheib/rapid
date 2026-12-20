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
  const routeRequest = useRef(0);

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
    const requestId = ++routeRequest.current;
    if (picks.length !== 2) return;

    getWindsorRoute(
      picks[0].node.node,
      picks[1].node.node,
      algorithm,
      objective,
      riskWeight,
    ).then((route) => {
      if (requestId !== routeRequest.current) return;
      if (!route) {
        setRouteError(true);
        return;
      }

      const coordinates = route.path
        .map((nodeId) => graph.nodes[String(nodeId)])
        .filter((coordinate): coordinate is [number, number] => Boolean(coordinate));

      if (coordinates.length === route.path.length) {
        L.polyline(coordinates, {
          color: "#111827",
          weight: 5,
          opacity: 0.9,
        }).addTo(layer);
      } else {
        setRouteError(true);
      }
    });
  }, [ready, graph, picks, algorithm, objective, riskWeight]);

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
                        <strong>Start set.</strong> {picks[0].node.distance_m} m from your click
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
                        <strong>Goal set.</strong> {picks[1].node.distance_m} m from your click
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
                <span className="toggle-label">Routing</span>
                <label className="check">
                  Algorithm
                  <select value={algorithm} onChange={(e) => setAlgorithm(e.target.value as "astar" | "dijkstra")}>
                    <option value="astar">A*</option>
                    <option value="dijkstra">Dijkstra</option>
                  </select>
                </label>
                <label className="check">
                  Objective
                  <select value={objective} onChange={(e) => setObjective(e.target.value as "shortest" | "safest")}>
                    <option value="safest">Safest</option>
                    <option value="shortest">Shortest</option>
                  </select>
                </label>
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
                {routeError && <p className="muted">No route could be found.</p>}
              </div>

              {picks.length > 0 && (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    picksRef.current = [];
                    setPicks([]);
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
              {incidentStatus === "unavailable" && (
                <p className="muted">Incident data unavailable. Street risk and routing are still active.</p>
              )}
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
