/** The agent network. Shared by the WebGL scene and the static SVG fallback. */
export type Vec3 = readonly [number, number, number];
export type Layout = "wide" | "tall";

export interface AgentNode {
  id: string;
  /** Nodes without a label sit off-screen and only anchor strands. */
  label?: string;
  /** Layouts where the label sits above the orb, to keep clear of the name. */
  above?: Layout[];
  radius: number;
  wide: Vec3;
  tall: Vec3;
}

export const nodes: AgentNode[] = [
  { id: "in", radius: 0, wide: [-17, 3.6, -2], tall: [-3.6, 2.6, -1.5] },
  { id: "triage", label: "Triage", radius: 0.4, wide: [-4.7, 0.25, 0.5], tall: [-1.25, 1.3, 0.2] },
  { id: "research", label: "Research", radius: 0.5, wide: [-2.35, 1.35, -0.9], tall: [1.0, 1.7, -0.3] },
  { id: "plan", label: "Plan", above: ["wide"], radius: 0.44, wide: [-1.6, -0.98, 0.9], tall: [-1.2, -0.25, 0.4] },
  { id: "build", label: "Build", radius: 0.78, wide: [0.95, 0.5, 0.3], tall: [0.45, -0.1, 0.2] },
  { id: "test", label: "Test", above: ["wide", "tall"], radius: 0.46, wide: [2.95, -1.05, -0.4], tall: [-0.65, -1.75, -0.2] },
  { id: "review", label: "Review", above: ["tall"], radius: 0.54, wide: [4.8, 0.85, 0.2], tall: [1.35, -1.6, 0.1] },
  { id: "out", radius: 0, wide: [17, -2.6, -2], tall: [3.8, -2.4, -1.5] },
];

export const edges: [string, string][] = [
  ["in", "triage"],
  ["triage", "research"],
  ["triage", "plan"],
  ["research", "plan"],
  ["research", "build"],
  ["plan", "build"],
  ["build", "test"],
  ["build", "review"],
  ["test", "review"],
  ["review", "out"],
];

/** Where the bug goes, and what each agent says about it. */
export const script: { node: string; says: string }[] = [
  { node: "triage", says: "That's not a bug. Okay, it's a bug." },
  { node: "research", says: "Reading the logs. All of them." },
  { node: "plan", says: "I have three ideas. One is good." },
  { node: "build", says: "Fixed it. Probably." },
  { node: "test", says: "It is not fixed." },
  { node: "build", says: "Okay, now it's fixed." },
  { node: "review", says: "Ship it. Nobody touch anything." },
];

export const nodeById = (id: string) => nodes.find((n) => n.id === id)!;

/** Finds the edge joining two nodes, and whether it's travelled backwards. */
export function findEdge(a: string, b: string) {
  const index = edges.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));
  return { index, reversed: index >= 0 && edges[index][0] === b };
}

/** Small seeded generator, so the build output is stable. */
export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * One strand of the bundle between two nodes: pinched at both ends, swelling
 * and twisting in the middle, like silk held at two points.
 */
export function strand(a: Vec3, b: Vec3, bow: number, angle: number, spread: number, twist: number) {
  const dir = sub(b, a);
  const u = norm(cross(dir, [0, 0, 1]));
  const v = norm(cross(dir, u));
  return (t: number): Vec3 => {
    const swell = Math.sin(Math.PI * t);
    const r = spread * Math.pow(swell, 1.35);
    const c = Math.cos(angle + twist * t) * r + bow * swell;
    const s = Math.sin(angle + twist * t) * r;
    return [
      a[0] + dir[0] * t + u[0] * c + v[0] * s,
      a[1] + dir[1] * t + u[1] * c + v[1] * s,
      a[2] + dir[2] * t + u[2] * c + v[2] * s,
    ];
  };
}

/** Phones and portrait tablets get the tall layout. Keep in step with StaticNetwork.astro. */
export const TALL_QUERY = "(max-width: 720px), (max-aspect-ratio: 1/1)";

/** Camera framing for each layout: half-extents the view must always contain. */
export const FOV = 32;
export const frame: Record<Layout, { halfW: number; halfH: number }> = {
  wide: { halfW: 5.7, halfH: 2.35 },
  tall: { halfW: 2.05, halfH: 2.35 },
};
export const cameraDistance = (layout: Layout, aspect: number) => {
  const { halfW, halfH } = frame[layout];
  return Math.max(halfH, halfW / aspect) / Math.tan((FOV * Math.PI) / 360);
};
