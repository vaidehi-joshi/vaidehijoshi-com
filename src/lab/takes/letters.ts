import { BufferGeometry, ExtrudeGeometry, Path, Shape, ShapePath, type Vector2 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import glyphs from "./glyphs.json";

/** Archivo, extra bold and wide: only the ten characters the highlights use. */
const CAP = 686, set = glyphs as Record<string, { w: number; d: string }>;
function outline(d: string, x: number, k: number): Shape[] {
  const p = new ShapePath(); let cx = 0, cy = 0; const X = (v: number) => (v + x) * k, Y = (v: number) => v * k;
  for (const [, c, args] of d.matchAll(/([MLHVQCZ])([^MLHVQCZ]*)/g)) {
    const n = (args.match(/-?\d+/g) ?? []).map(Number);
    if (c === "M") { [cx, cy] = n; p.moveTo(X(cx), Y(cy)); for (let i = 2; i < n.length; i += 2) { cx = n[i]; cy = n[i + 1]; p.lineTo(X(cx), Y(cy)); } }
    else if (c === "Q") for (let i = 0; i < n.length; i += 4) { p.quadraticCurveTo(X(n[i]), Y(n[i + 1]), X(n[i + 2]), Y(n[i + 3])); cx = n[i + 2]; cy = n[i + 3]; }
    else if (c === "L") for (let i = 0; i < n.length; i += 2) { cx = n[i]; cy = n[i + 1]; p.lineTo(X(cx), Y(cy)); }
    else if (c === "H") { cx = n[n.length - 1]; p.lineTo(X(cx), Y(cy)); } else if (c === "V") { cy = n[n.length - 1]; p.lineTo(X(cx), Y(cy)); }
  }
  return p.toShapes();
}
function thin(s: Shape, smooth: number, tidy: number) {
  const sieve = (p: Vector2[]) => { const out = [p[0]]; for (const q of p) if (q.distanceTo(out[out.length - 1]) >= tidy) out.push(q); while (out.length > 3 && out[out.length - 1].distanceTo(out[0]) < tidy) out.pop(); return out; }, { shape, holes } = s.extractPoints(smooth), t = new Shape(sieve(shape)); t.holes.push(...holes.map((h) => new Path(sieve(h)))); return t;
}
export interface Word { geometry: BufferGeometry; width: number }
/** A word as a solid: capitals are 1 tall, centred, standing on y = 0. */
export function word(text: string, o: { depth?: number; bevel?: number; round?: number; smooth?: number; /** Drop outline points closer together than this (a capital is 1 tall). Tiny steps make ugly bevels when edges catch the light. */ tidy?: number } = {}): Word {
  const { depth = 0.2, bevel = 0.012, round = 4, smooth = 14, tidy = 0 } = o, k = 1 / CAP, all = [...text].map((c) => set[c]), total = all.reduce((s, g) => s + g.w, 0) - 24; let x = -total / 2 - 12;
  const parts = all.flatMap((g) => { const s = outline(g.d, x, k); x += g.w; return tidy ? s.map((q) => thin(q, smooth, tidy)) : s; }).map((s) => new ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: round, curveSegments: smooth }).translate(0, 0, bevel - depth / 2));
  const geometry = mergeGeometries(parts)!; parts.forEach((p) => p.dispose()); return { geometry, width: total * k };
}
