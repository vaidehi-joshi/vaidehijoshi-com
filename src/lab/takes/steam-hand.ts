import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGFormat } from "three";

/** A fingertip's alphabet: the path the finger takes, not the outline of a letter. Lower case is 1 tall, the line it stands on is 0. */
type P = [number, number]; const G: Record<string, { w: number; s: P[][] }> = {
  h: { w: 0.86, s: [[[0.13, 1.95], [0.1, 1.1], [0.07, 0.02], [0.11, 0.5], [0.26, 0.88], [0.46, 0.97], [0.6, 0.78], [0.63, 0.4], [0.69, 0]]] },
  i: { w: 0.34, s: [[[0.08, 1], [0.06, 0.5], [0.1, 0.01]], [[0.1, 1.46], [0.115, 1.47]]] },
  ",": { w: 0.36, s: [[[0.1, 0.1], [0.09, -0.1], [-0.01, -0.3]]] }, "'": { w: 0.3, s: [[[0.16, 1.92], [0.1, 1.6]]] },
  t: { w: 0.66, s: [[[0.26, 1.62], [0.22, 0.85], [0.24, 0.2], [0.38, 0], [0.56, 0.09]], [[0, 1.06], [0.26, 1.1], [0.52, 1.13]]] },
  s: { w: 0.74, s: [[[0.56, 0.86], [0.36, 1], [0.13, 0.89], [0.13, 0.67], [0.36, 0.51], [0.57, 0.32], [0.5, 0.07], [0.25, -0.02], [0.02, 0.12]]] },
  m: { w: 1.22, s: [[[0.06, 0.98], [0.07, 0.5], [0.05, 0.02], [0.11, 0.55], [0.28, 0.94], [0.45, 0.88], [0.5, 0.5], [0.48, 0.04], [0.56, 0.6], [0.75, 0.96], [0.92, 0.84], [0.95, 0.4], [1.02, 0]]] },
  e: { w: 0.82, s: [[[0.07, 0.5], [0.35, 0.53], [0.61, 0.64], [0.55, 0.9], [0.33, 1], [0.1, 0.82], [0.04, 0.45], [0.2, 0.07], [0.46, 0], [0.72, 0.17]]] },
  k: { w: 0.74, s: [[[0.1, 1.9], [0.08, 0.9], [0.05, 0]], [[0.58, 0.95], [0.3, 0.64], [0.1, 0.47], [0.33, 0.3], [0.64, 0]]] },
  l: { w: 0.34, s: [[[0.11, 1.9], [0.08, 0.9], [0.1, 0.12], [0.22, 0]]] },
  a: { w: 0.84, s: [[[0.6, 0.82], [0.4, 1], [0.15, 0.85], [0.04, 0.45], [0.16, 0.06], [0.38, 0.07], [0.57, 0.4], [0.63, 0.94], [0.62, 0.4], [0.7, 0.02]]] },
  w: { w: 1.16, s: [[[0.02, 0.98], [0.12, 0.4], [0.26, 0.03], [0.42, 0.5], [0.5, 0.76], [0.58, 0.4], [0.72, 0.03], [0.9, 0.5], [1.0, 1.0]]] },
  r: { w: 0.58, s: [[[0.06, 0.98], [0.08, 0.5], [0.07, 0], [0.11, 0.5], [0.27, 0.88], [0.5, 0.93]]] },
  d: { w: 0.88, s: [[[0.58, 0.85], [0.38, 1], [0.14, 0.84], [0.05, 0.45], [0.18, 0.05], [0.4, 0.06], [0.6, 0.4], [0.66, 1.2], [0.69, 1.92], [0.66, 0.9], [0.72, 0.02]]] },
  "0": { w: 0.86, s: [[[0.36, 1.5], [0.12, 1.3], [0.03, 0.75], [0.14, 0.15], [0.38, 0], [0.6, 0.2], [0.68, 0.8], [0.56, 1.35], [0.3, 1.5]]] },
  "1": { w: 0.52, s: [[[0.04, 1.2], [0.27, 1.5], [0.26, 0.8], [0.27, 0]]] }, "2": { w: 0.88, s: [[[0.06, 1.18], [0.2, 1.45], [0.48, 1.46], [0.61, 1.16], [0.45, 0.7], [0.2, 0.3], [0.03, 0.04]], [[0.03, 0.04], [0.3, 0.07], [0.7, 0.03]]] },
  "4": { w: 0.92, s: [[[0.44, 1.5], [0.25, 1.0], [0.04, 0.5], [0.4, 0.5], [0.77, 0.53]], [[0.55, 1.02], [0.54, 0.5], [0.55, -0.06]]] },
  "6": { w: 0.84, s: [[[0.55, 1.48], [0.25, 1.15], [0.06, 0.6], [0.1, 0.15], [0.35, 0], [0.6, 0.15], [0.62, 0.5], [0.4, 0.72], [0.1, 0.48]]] },
  "–": { w: 0.78, s: [[[0.06, 0.66], [0.3, 0.7], [0.56, 0.66]]] }, " ": { w: 0.5, s: [] },
};
const spline = (p: P[], n: number): P[] => { if (p.length < 3) return p; const out: P[] = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)) as P); } } out.push(p[p.length - 1]); return out; };

/** Something to write: where (pixels, top left corner), how tall a small letter is, how wide the finger, and when (0..1 of the whole scene). */
export interface Note { text?: string; path?: P[][]; x: number; y: number; size: number; r: number; from: number; to: number; drips?: number[] }
export const wide = (text: string) => [...text].reduce((s, c) => s + (G[c]?.w ?? 0.5), 0);

/**
 * Everything the finger writes, as one picture. Red: 1 in the middle of the stroke, .5 at its edge, 0 one finger further out.
 * Green: when the finger passes. So the scene can write, and unwrite, by moving one number.
 */
export function ink(notes: Note[], w: number, h: number, k: number) {
  const W = Math.round(w * k), H = Math.round(h * k), near = new Float32Array(W * H), when = new Float32Array(W * H); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const mark = (a: P, b: P, r: number, t0: number, t1: number, r1 = r) => {
    const R = Math.max(r, r1) * 2, x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - R)), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0]) + R)), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - R)), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1]) + R)), dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const s = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / l)), d = 1 - Math.hypot(x - a[0] - dx * s, y - a[1] - dy * s) / (2 * (r + (r1 - r) * s)), i = (H - 1 - y) * W + x; if (d > near[i]) { near[i] = d; when[i] = t0 + (t1 - t0) * s; } }
  };
  for (const n of notes) {
    // Lay the letters out, each a little off the line, as a hand does.
    const lines: P[][] = []; if (n.path) for (const p of n.path) lines.push(spline(p, 14).map(([x, y]) => [n.x + x, n.y + y])); else { let at = 0; for (const c of n.text!) { const g = G[c]; if (!g) continue; const up = (rnd() - 0.5) * 0.13, tilt = (rnd() - 0.5) * 0.11, tall = 0.95 + rnd() * 0.11, broad = 0.93 + rnd() * 0.12; for (const s of g.s) lines.push(spline(s.map(([x, y]): P => [x + (rnd() - 0.5) * 0.06, y + (rnd() - 0.5) * 0.06]), 9).map(([x, y]) => [n.x + (at + x * broad + (y - 0.5) * (0.07 + tilt)) * n.size, n.y - (y * tall + up) * n.size])); at += g.w * (0.98 + rnd() * 0.06); } }
    const length = (p: P[]) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0), gap = n.size * 0.9, all = lines.reduce((s, p) => s + length(p) + gap, 0); let gone = 0; const time = () => n.from + ((n.to - n.from) * gone) / all;
    lines.forEach((p, j) => {
      // A finger lands with its whole tip, thins out while it moves, wavers, and stops with a blob again.
      const whole = length(p) || 1, o1 = rnd() * 9, o2 = rnd() * 9, press = (l: number) => { const s = l / whole, e = Math.min(l, whole - l) / n.r; return n.r * (0.94 + 0.10 * Math.sin(s * 5 + o1) + 0.04 * Math.sin(s * 11 + o2) + (n.r < 1.6 ? 0.12 : l < whole / 2 ? 0.34 : 0.26) * Math.exp(-e * e * 0.55)); }; let gone0 = 0;
      for (let i = 1; i < p.length; i++) { const t0 = time(), l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), r0 = press(gone0); gone += l; gone0 += l; mark([p[i - 1][0] * k, p[i - 1][1] * k], [p[i][0] * k, p[i][1] * k], r0 * k, t0, time(), press(gone0) * k); }
      // Water pushed aside gathers at the foot of a stroke and runs.
      const run = n.drips?.[j]; if (run) { const f = p.reduce((a, b) => (b[1] > a[1] ? b : a)), t = time(); let y = 0, x = f[0]; const N = 16; for (let i = 0; i < N; i++) { const nx = x + (rnd() - 0.5) * n.r * 0.16, ny = y + run / N; mark([x * k, (f[1] + y) * k], [nx * k, (f[1] + ny) * k], n.r * k * (i > N - 3 ? 0.52 : 0.3), t + 0.05 + 0.3 * (i / N), t + 0.05 + 0.3 * ((i + 1) / N)); x = nx; y = ny; } }
      gone += gap;
    });
  }
  const data = new Uint16Array(W * H * 2); for (let i = 0; i < W * H; i++) if (near[i] > 0) { data[i * 2] = DataUtils.toHalfFloat(near[i]); data[i * 2 + 1] = DataUtils.toHalfFloat(when[i]); }
  // Around a stroke the time has to carry on, or its soft edge would read as "already written".
  const t = new DataTexture(data, W, H, RGFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t;
}
