import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, Mesh, MeshPhysicalMaterial, Object3D, SphereGeometry } from "three";
import { seeded } from "./sdf";
/** Coffee leaving the mug in slow motion. set(0) = calm, set(1) = as high as it goes. Works backwards too. */
export function makeSplash() {
  const root = new Group(), rnd = seeded(21), A = 120, V = 16, coffee = new MeshPhysicalMaterial({ color: "#5a3012", roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, side: DoubleSide, emissive: "#331a07", emissiveIntensity: 0.5 });
  const g = new BufferGeometry(), idx: number[] = [], P = new BufferAttribute(new Float32Array((A + 1) * (V + 1) * 3), 3); g.setAttribute("position", P); for (let i = 0; i < A; i++) for (let j = 0; j < V; j++) { const a = i * (V + 1) + j, b = a + V + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } g.setIndex(idx);
  const crown = new Mesh(g, coffee); crown.frustumCulled = false; root.add(crown);
  const N = 150, drops = new InstancedMesh(new SphereGeometry(1, 14, 10), new MeshPhysicalMaterial({ roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: "#3a1c08", emissiveIntensity: 0.5 }), N), o = new Object3D(), c = new Color(); drops.frustumCulled = false; root.add(drops);
  const D = [...Array(N)].map((_, i) => { drops.setColorAt(i, c.set(rnd() < 0.24 ? "#f3ddb8" : rnd() < 0.5 ? "#7d4620" : "#5c3012")); const tip = i < 60; return { a: tip ? (Math.floor(rnd() * 9) / 9) * 6.283 + (rnd() - 0.5) * 0.18 : rnd() * 6.283, r: tip ? 0.07 + rnd() * 0.06 : rnd() * 0.075, h: tip ? 0.11 + rnd() * 0.12 : 0.05 + rnd() * 0.34, s: 0.0016 + rnd() ** 4 * 0.0075, d: rnd() * 0.35, w: rnd() * 6 }; });
  return { root, set(e: number, t: number) {
    root.visible = e > 0.002; if (!root.visible) return; const k = 1 - (1 - e) ** 2;
    for (let i = 0; i <= A; i++) { const a = (i / A) * 6.28319, lobe = Math.abs(Math.cos(a * 4.5)) ** 1.6, h = k * (0.032 + 0.062 * lobe + 0.012 * Math.sin(a * 3 + 1) + 0.004 * Math.sin(a * 7 + t)); for (let j = 0; j <= V; j++) { const v = j / V, r = 0.0385 + k * (0.006 * v + (0.026 + 0.016 * lobe) * v ** 2.4) + 0.001 * Math.sin(a * 11 + v * 8 + t * 1.3) * k; P.setXYZ(i * (V + 1) + j, Math.cos(a) * r, 0.03 + h * Math.sin(v * 1.75) / 0.985, Math.sin(a) * r); } }
    P.needsUpdate = true; g.computeVertexNormals();
    D.forEach((d, i) => { const q = Math.max(0, Math.min(1, (e - d.d * 0.6) / (1 - d.d * 0.6))), u = 1 - (1 - q) ** 2; o.position.set(Math.cos(d.a) * d.r * u, 0.03 + d.h * u + Math.sin(t * 0.9 + d.w) * 0.0025, Math.sin(d.a) * d.r * u); const s = d.s * Math.min(1, q * 5); o.scale.set(s, s * (1 + 0.5 * (1 - u)), s); o.updateMatrix(); drops.setMatrixAt(i, o.matrix); }); drops.instanceMatrix.needsUpdate = true;
  } };
}
