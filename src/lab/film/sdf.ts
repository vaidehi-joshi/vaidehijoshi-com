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

export function seeded(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
