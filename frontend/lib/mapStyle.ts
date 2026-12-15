import type { Objective } from "@/lib/api";

// Colours for the Home example map and its legend.
export type Palette = {
  name: string;
  safe: string; // streets with no real risk
  riskFrom: string; // light red, the lowest risk that gets a colour
  riskTo: string; // strong red, the highest risk
  shortest: string;
  safest: string;
};

export const PALETTES: Record<string, Palette> = {
  a: { name: "Blue and green", safe: "#d3d9e1", riskFrom: "#f2a3a3", riskTo: "#9b1111", shortest: "#2f5d80", safest: "#3b7a57" },
};

export function paletteFor(key?: string): Palette {
  return PALETTES[key ?? "a"] ?? PALETTES.a;
}

function hex(c: string): number[] {
  return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
}

function mix(from: string, to: string, k: number): string {
  const a = hex(from);
  const b = hex(to);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * k));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

// One colour that gets stronger: pale grey when safe, then light red up to strong red.
export function riskColor(p: Palette, risk: number): string {
  if (risk < 0.12) return p.safe;
  return mix(p.riskFrom, p.riskTo, Math.pow((Math.min(1, risk) - 0.12) / 0.88, 0.8));
}

// Riskier streets are also thicker, so the dangerous ones read as zones.
export function riskWidth(risk: number): number {
  return 2.5 + Math.min(1, risk) * 4.5;
}

export function routeColor(p: Palette, objective: Objective): string {
  return objective === "safest" ? p.safest : p.shortest;
}

export function routeSwatch(p: Palette, objective: Objective): React.CSSProperties {
  return { background: routeColor(p, objective) };
}
