import { BufferAttribute, BufferGeometry, Color, Vector3 } from "three";

/** Small sculpting kit: describe a shape as a distance function, get a smooth mesh back. */
export type Sdf = (x: number, y: number, z: number) => number;
export type V3 = [number, number, number];

export const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
export const ell = (x: number, y: number, z: number, c: V3, r: V3) => {
  const px = x - c[0], py = y - c[1], pz = z - c[2];
  const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]), k1 = Math.hypot(px / r[0] ** 2, py / r[1] ** 2, pz / r[2] ** 2);
  return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};
/** Capsule from a to b whose radius goes from ra to rb. */
export const cap = (x: number, y: number, z: number, a: V3, b: V3, ra: number, rb = ra) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
};
export const box = (x: number, y: number, z: number, c: V3, h: V3, r: number) => {
  const qx = Math.abs(x - c[0]) - h[0] + r, qy = Math.abs(y - c[1]) - h[1] + r, qz = Math.abs(z - c[2]) - h[2] + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};

/** Surface nets: one vertex per crossed cell, normals from the gradient. */
export function sculpt(f: Sdf, min: V3, max: V3, cell: number): BufferGeometry {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1), [nx, ny, nz] = n, sx = 1, sy = nx, sz = nx * ny;
  const val = new Float32Array(nx * ny * nz);
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let l = 0; l < nx; l++, i++) val[i] = f(min[0] + l * cell, min[1] + j * cell, min[2] + k * cell);
  const id = new Int32Array(val.length).fill(-1), pos: number[] = [], idx: number[] = [];
  const corner = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let l = 0; l < nx - 1; l++) {
    const at = l + j * sy + k * sz; let neg = 0;
    for (const c of corner) if (val[at + c] < 0) neg++;
    if (!neg || neg === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of edges) {
      const va = val[at + corner[a]], vb = val[at + corner[b]];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++;
    }
    id[at] = pos.length / 3; pos.push(min[0] + (l + x / m) * cell, min[1] + (j + y / m) * cell, min[2] + (k + z / m) * cell);
  }
  const step = [sx, sy, sz];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let l = 1; l < nx - 1; l++) {
    const at = l + j * sy + k * sz;
    for (let a = 0; a < 3; a++) {
      const inside = val[at] < 0; if (inside === val[at + step[a]] < 0) continue;
      const b = step[(a + 1) % 3], c = step[(a + 2) % 3], q = [id[at - b - c], id[at - c], id[at], id[at - b]];
      if (q.includes(-1)) continue; if (!inside) q.reverse();
      idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  const nor = new Float32Array(pos.length), e = cell * 0.6;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1;
    nor[i] = gx / l; nor[i + 1] = gy / l; nor[i + 2] = gz / l;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}

export function paint(g: BufferGeometry, f: (p: Vector3, out: Color) => void) {
  const p = g.getAttribute("position"), col = new Float32Array(p.count * 3), v = new Vector3(), c = new Color();
  for (let i = 0; i < p.count; i++) { f(v.fromBufferAttribute(p, i), c); c.toArray(col, i * 3); }
  g.setAttribute("color", new BufferAttribute(col, 3)); return g;
}

/**
 * Cuts the part of a mesh near `centre` into solid shards with real thickness.
 * aCell = shard centre + delay (-1 stays put), aIn = 1 on the freshly exposed inside faces.
 */
export function shatter(g: BufferGeometry, centre: Vector3, radius: number, count: number, thick: number, rnd: () => number) {
  const P = g.getAttribute("position"), N = g.getAttribute("normal"), I = g.index!, tris = I.count / 3;
  const v = (i: number) => new Vector3().fromBufferAttribute(P, i), mid: Vector3[] = [], near: number[] = [];
  for (let t = 0; t < tris; t++) {
    const m = v(I.getX(t * 3)).add(v(I.getX(t * 3 + 1))).add(v(I.getX(t * 3 + 2))).divideScalar(3); mid.push(m);
    if (m.distanceTo(centre) < radius) near.push(t);
  }
  const seeds: Vector3[] = [], cells = new Int32Array(tris).fill(-1);
  for (let i = 0; i < count; i++) { let best = mid[near[0]], far = -1; for (let k = 0; k < 5; k++) { const c = mid[near[Math.floor(rnd() * near.length)]]; const d = seeds.reduce((a, s) => Math.min(a, s.distanceTo(c)), 9); if (d > far) { far = d; best = c; } } seeds.push(best); }
  for (const t of near) { let b = 9; seeds.forEach((s, i) => { const d = s.distanceTo(mid[t]); if (d < b) { b = d; cells[t] = i; } }); }
  // Slide the vertices on each border onto the clean line between two shards, so edges are straight, not ragged.
  const touch = new Map<number, Set<number>>();
  for (let t = 0; t < tris; t++) for (let e = 0; e < 3; e++) { const i = I.getX(t * 3 + e); (touch.get(i) ?? touch.set(i, new Set()).get(i)!).add(cells[t]); }
  for (const [i, set] of touch) {
    const cs = [...set]; if (cs.length < 2) continue; const p = v(i), a = seeds[cs.find((c) => c >= 0)!], other = cs.filter((c) => c >= 0)[1];
    if (cs.includes(-1)) { const d = p.distanceTo(centre), k = radius / d; p.lerp(centre.clone().add(p.clone().sub(centre).multiplyScalar(k)), Math.min(1, 0.008 / Math.abs(d - radius + 1e-6))); P.setXYZ(i, p.x, p.y, p.z); }
    if (cs.length === 2 && other !== undefined) { const b = seeds[other], n = b.clone().sub(a).normalize(), d = p.clone().sub(a.clone().add(b).multiplyScalar(0.5)).dot(n); p.addScaledVector(n, -Math.max(-0.006, Math.min(0.006, d))); P.setXYZ(i, p.x, p.y, p.z); }
  }
  const owner = new Map<number, number[]>(), key = (a: number, b: number) => Math.min(a, b) * 1e6 + Math.max(a, b);
  for (let t = 0; t < tris; t++) for (let e = 0; e < 3; e++) { const k = key(I.getX(t * 3 + e), I.getX(t * 3 + ((e + 1) % 3))); (owner.get(k) ?? owner.set(k, []).get(k)!).push(t); }
  const pos: number[] = [], nor: number[] = [], cell: number[] = [], inn: number[] = [], jit = seeds.map(() => rnd());
  const put = (p: Vector3, n: Vector3, c: number, i: number) => {
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); inn.push(i);
    if (c < 0) cell.push(0, 0, 0, -1); else cell.push(seeds[c].x, seeds[c].y, seeds[c].z, (seeds[c].distanceTo(centre) / radius) * 0.55 + jit[c] * 0.2);
  };
  for (let t = 0; t < tris; t++) {
    const c = cells[t], ids = [0, 1, 2].map((e) => I.getX(t * 3 + e)), p = ids.map(v), n = ids.map((i) => new Vector3().fromBufferAttribute(N, i)), q = p.map((a, i) => a.clone().addScaledVector(n[i], -thick));
    for (let e = 0; e < 3; e++) put(p[e], n[e], c, 0);
    if (c >= 0) for (const e of [2, 1, 0]) put(q[e], n[e].clone().negate(), c, 1);
    for (let e = 0; e < 3; e++) {
      const f = (e + 1) % 3, o = owner.get(key(ids[e], ids[f]))!; if (!o.some((x) => cells[x] !== c)) continue;
      const w = p[f].clone().sub(p[e]).cross(n[e]).normalize();
      for (const x of [p[e], q[e], q[f], p[e], q[f], p[f]]) put(x, w, c, 1);
    }
  }
  const out = new BufferGeometry(), set = (k: string, a: number[], s: number) => out.setAttribute(k, new BufferAttribute(new Float32Array(a), s));
  set("position", pos, 3); set("normal", nor, 3); set("aCell", cell, 4); set("aIn", inn, 1);
  return out;
}

export function seeded(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
