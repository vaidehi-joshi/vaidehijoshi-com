import { type BufferGeometry, DataUtils, Vector3 } from "three";
import glyphs from "./glyphs.json";
import { sculpt } from "../film/sdf";

/** The slow part, on its own so it can run in a worker: works out the solid letters, their pieces and the broken faces. Returns plain arrays. */
export const DEPTH = 0.36, BEVEL = 0.07;
/** Half the thickness of the body: a little fuller in the middle of each stroke, the way glaze pools. */
export const DOME = 0.045;
const full = (s: number) => DEPTH / 2 - DOME * (1 - Math.min(1, Math.max(0, s) / 0.115)) ** 2;
const set = glyphs as Record<string, { w: number; d: string }>, CAP = 686, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), PX = 256, PAD = 0.14, SOFT = 5;
export const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Cracks wander a little: space is bent before the nearest piece is looked up. Same sum here and in the shader. */
const bendX = (x: number, y: number, s: number) => 0.035 * Math.sin(y * 5.1 + s) + 0.014 * Math.sin(y * 13.7 + x * 4 + s * 2.3) + 0.005 * Math.sin(y * 31 + s), bendY = (x: number, y: number, s: number) => 0.035 * Math.sin(x * 4.7 + s * 1.7) + 0.014 * Math.sin(x * 12.1 - y * 5 + s) + 0.005 * Math.sin(x * 29 + s * 3.1);
export const unbend = (x: number, y: number, s: number): [number, number] => { let px = x, py = y; for (let i = 0; i < 6; i++) { const a = x - bendX(px, py, s), b = y - bendY(px, py, s); px = a; py = b; } return [px, py]; };

export const BEND = /* glsl */ `vec2 bend(vec2 p, float s){ return p + vec2(.035*sin(p.y*5.1+s)+.014*sin(p.y*13.7+p.x*4.+s*2.3)+.005*sin(p.y*31.+s), .035*sin(p.x*4.7+s*1.7)+.014*sin(p.x*12.1-p.y*5.+s)+.005*sin(p.x*29.+s*3.1)); }`;

/** How far inside the letters each point is, as a texture. */
function depthMap(text: string) {
  const all = [...text].map((c) => set[c]), sum = all.reduce((s, g) => s + g.w, 0) / CAP, w = Math.ceil((sum + PAD * 2) * PX), h = Math.ceil((1.2 + PAD * 2) * PX), c = typeof OffscreenCanvas === "undefined" ? Object.assign(document.createElement("canvas"), { width: w, height: h }) : new OffscreenCanvas(w, h);
  const x = c.getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D; let at = -sum / 2; for (const g of all) { const k = PX / CAP, low = g === set.$ ? 64 : 0, q = low ? (CAP / 814) * k : k; /* the $ is set as tall as the figures, so everything stands on one floor */ x.setTransform(k, 0, 0, -q, (at + sum / 2 + PAD) * PX, h - (0.1 + PAD) * PX - low * q); x.fill(new Path2D(g.d)); at += g.w / CAP; }
  const a = x.getImageData(0, 0, w, h).data, n = w * h, out = new Float64Array(n), inn = new Float64Array(n), INF = 1e20;
  for (let i = 0; i < n; i++) { const v = a[i * 4 + 3] / 255, d = 0.5 - v; out[i] = v === 1 ? 0 : v === 0 ? INF : Math.max(0, d) ** 2; inn[i] = v === 1 ? INF : v === 0 ? 0 : Math.max(0, -d) ** 2; }
  const m = Math.max(w, h), F = new Float64Array(m), Z = new Float64Array(m + 1), V = new Uint16Array(m);
  const pass = (g: Float64Array, o: number, step: number, len: number) => { V[0] = 0; Z[0] = -INF; Z[1] = INF; F[0] = g[o]; for (let q = 1, k = 0, s = 0; q < len; q++) { F[q] = g[o + q * step]; const q2 = q * q; do { const r = V[k]; s = (F[q] - F[r] + q2 - r * r) / (q - r) / 2; } while (s <= Z[k] && --k > -1); k++; V[k] = q; Z[k] = s; Z[k + 1] = INF; } for (let q = 0, k = 0; q < len; q++) { while (Z[k + 1] < q) k++; const r = V[k]; g[o + q * step] = F[r] + (q - r) ** 2; } };
  for (const g of [out, inn]) { for (let i = 0; i < w; i++) pass(g, i, w, h); for (let j = 0; j < h; j++) pass(g, j * w, 1, w); }
  let d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = (Math.sqrt(inn[i]) - Math.sqrt(out[i])) / PX;
  // Smooth it a touch, so the glaze has no pixel steps in it.
  for (let r = 0; r < 2; r++) { const e = new Float32Array(n); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0; for (let k = -SOFT; k <= SOFT; k++) s += d[j * w + clamp(i + k, 0, w - 1)]; e[j * w + i] = s / (SOFT * 2 + 1); } const g = new Float32Array(n); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0; for (let k = -SOFT; k <= SOFT; k++) s += e[clamp(j + k, 0, h - 1) * w + i]; g[j * w + i] = s / (SOFT * 2 + 1); } d = g; }
  const half = new Uint16Array(n); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) half[(h - 1 - j) * w + i] = DataUtils.toHalfFloat(d[j * w + i]);
  const min = { x: -sum / 2 - PAD, y: -0.1 - PAD };
  return { half, w, h, min, sum, all, at(px: number, py: number) { const a = (px - min.x) * PX - 0.5, b = h - 1 - ((py - min.y) * PX - 0.5), i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return -0.2; const u = a - i, v = b - j, k = j * w + i; return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + w] * (1 - u) + d[k + w + 1] * u) * v; } };
}

export interface Site { p: Vector3; /** Pieces of one letter only touch each other. */ g: number }
/** Gives every triangle to each piece it might belong to; the shader trims the rest. */
export function deal(parts: { geometry: BufferGeometry; g: number }[], sites: Site[], seed: number): Mold {
  const pos: number[] = [], nor: number[] = [], own: number[] = [], grp: number[] = [], idx: number[] = [];
  for (const { geometry, g } of parts) {
    const P = geometry.getAttribute("position").array, N = geometry.getAttribute("normal").array, I = geometry.index!.array, n = P.length / 3, mine = sites.map((s, i) => ({ p: s.p, g: s.g, i })).filter((o) => o.g === g), m = mine.length, D = new Float32Array(n * m), seen = mine.map(() => new Int32Array(n).fill(-1));
    for (let v = 0; v < n; v++) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], a = x + bendX(x, y, seed), b = y + bendY(x, y, seed); let least = 1e9; for (let k = 0; k < m; k++) { const q = mine[k].p, d = Math.hypot(a - q.x, b - q.y, z - q.z); D[v * m + k] = d; if (d < least) least = d; } for (let k = 0; k < m; k++) D[v * m + k] -= least; }
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2], r = 2.9 * Math.max(Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), Math.hypot(P[a * 3] - P[c * 3], P[a * 3 + 1] - P[c * 3 + 1], P[a * 3 + 2] - P[c * 3 + 2]));
      for (let k = 0; k < m; k++) { if (Math.min(D[a * m + k], D[b * m + k], D[c * m + k]) > r) continue; for (const v of [a, b, c]) { if (seen[k][v] < 0) { seen[k][v] = pos.length / 3; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); nor.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); own.push(mine[k].i); grp.push(g); } idx.push(seen[k][v]); } }
    }
  }
  return { ...pack(pos, nor, own, grp), idx: new Uint32Array(idx) };
}
/** A mesh as bare arrays: positions, normals, which piece owns each corner, which letter it is in. */
export interface Mold { pos: Float32Array; nor: Float32Array; own: Float32Array; grp: Float32Array; idx?: Uint32Array }
const pack = (pos: number[], nor: number[], own: number[], grp: number[]): Mold => ({ pos: new Float32Array(pos), nor: new Float32Array(nor), own: new Float32Array(own), grp: new Float32Array(grp) });

/** The broken faces: a sheet between every two neighbours, one copy for each side. `z` gives the back and front of the body at a point. */
export function cuts(sites: Site[], seed: number, reach: number, inside: (x: number, y: number, g: number) => boolean, z: (x: number, y: number) => [number, number]): Mold {
  const pos: number[] = [], nor: number[] = [], own: number[] = [], grp: number[] = [], STEP = 0.02, ROWS = 6, n = new Vector3(), u = new Vector3(), v = new Vector3(), mid = new Vector3(), q = new Vector3(), Z = new Vector3(0, 0, 1);
  for (let i = 0; i < sites.length; i++) for (let j = i + 1; j < sites.length; j++) {
    const A = sites[i], B = sites[j]; if (A.g !== B.g) continue; n.copy(B.p).sub(A.p).normalize(); u.crossVectors(n, Z).normalize(); v.crossVectors(u, n); if (v.z < 0) v.negate(); mid.copy(A.p).add(B.p).multiplyScalar(0.5);
    const at = (a: number, w: number) => { q.copy(mid).addScaledVector(u, a); let [x, y] = unbend(q.x, q.y, seed); const [lo, hi] = z(x, y), want = lo + (hi - lo) * w; q.addScaledVector(v, (want - q.z) / v.z); [x, y] = unbend(q.x, q.y, seed); return new Vector3(x, y, want); };
    const near = (p: Vector3) => { const qx = p.x + bendX(p.x, p.y, seed), qy = p.y + bendY(p.x, p.y, seed), d = Math.hypot(qx - A.p.x, qy - A.p.y, p.z - A.p.z); return sites.every((s, k) => k === i || k === j || s.g !== A.g || Math.hypot(qx - s.p.x, qy - s.p.y, p.z - s.p.z) > d - 0.05); };
    const cols = Math.ceil((reach * 2) / STEP), grid: Vector3[][] = [], round: Vector3[][] = []; for (let a = 0; a <= cols; a++) { const row: Vector3[] = []; for (let w = 0; w <= ROWS; w++) row.push(at(-reach + a * STEP, w / ROWS)); grid.push(row); }
    grid.forEach((row, a) => round.push(row.map((_, w) => { const m = grid[Math.min(cols, a + 1)][w].clone().sub(grid[Math.max(0, a - 1)][w]).cross(row[Math.min(ROWS, w + 1)].clone().sub(row[Math.max(0, w - 1)])).normalize(); return m.dot(n) < 0 ? m.negate() : m; })));
    for (let a = 0; a < cols; a++) {
      if (![grid[a], grid[a + 1]].some((r) => r.some((p) => inside(p.x, p.y, A.g) && near(p)))) continue;
      for (let w = 0; w < ROWS; w++) {
        const p = [grid[a][w], grid[a + 1][w], grid[a + 1][w + 1], grid[a][w + 1]], m = [round[a][w], round[a + 1][w], round[a + 1][w + 1], round[a][w + 1]], flip = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).dot(n) < 0;
        for (const [s, side] of [[i, 1], [j, -1]]) for (const k of (side > 0) !== flip ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(p[k].x, p[k].y, p[k].z); nor.push(m[k].x * side, m[k].y * side, m[k].z * side); own.push(s); grp.push(A.g); }
      }
    }
  }
  return pack(pos, nor, own, grp);
}

/** Where a letter breaks: the middles of its pieces, from the left foot of the letter. */
export type Break = [number, number, number][];
export interface Carved { shell: Mold; faces: Mold; sites: Site[]; map: { half: Uint16Array; w: number; h: number; min: { x: number; y: number }; sum: number; /** Dots to one unit. */ px: number } }
/** How wide a word is, without its last bit of spacing. */
export const breadth = (text: string) => ([...text].reduce((s, c) => s + set[c].w, 0) - 24) / CAP;
export function carve(text: string, breaks: Break[], seed: number, cell: number): Carved {
  const map = depthMap(text), sites: Site[] = [], parts: { geometry: BufferGeometry; g: number }[] = [], reach: [number, number][] = []; let at = -map.sum / 2;
  const solid = (x: number, y: number, z: number) => { const s = map.at(x, y), a = BEVEL - s, b = Math.abs(z) - full(s) + BEVEL; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - BEVEL; };
  [...text].forEach((_, g) => {
    const w = map.all[g].w / CAP, H = DEPTH / 2 + cell * 2, geometry = sculpt(solid, [at, -0.06, -H], [at + w, 1.06, H], cell), P = geometry.getAttribute("position"), N = geometry.getAttribute("normal"), e = 0.016, v = new Vector3();
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); v.set(solid(x + e, y, z) - solid(x - e, y, z), solid(x, y + e, z) - solid(x, y - e, z), solid(x, y, z + e) - solid(x, y, z - e)).normalize(); N.setXYZ(i, v.x, v.y, v.z); } // softer than the mesh itself, so reflections run smoothly
    parts.push({ geometry, g }); reach.push([at, at + w]); sites.push(...breaks[g].map(([x, y, z]) => ({ p: new Vector3(at + x, y, z), g })));
    at += w;
  });
  return { shell: deal(parts, sites, seed), faces: cuts(sites, seed, 1.1, (x, y, g) => x > reach[g][0] && x < reach[g][1] && map.at(x, y) > -0.02, (x, y) => { const h = full(map.at(x, y)); return [-h, h]; }), sites, map: { half: map.half, w: map.w, h: map.h, min: map.min, sum: map.sum, px: PX } };
}
