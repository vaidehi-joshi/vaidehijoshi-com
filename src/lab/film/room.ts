import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Path, PlaneGeometry, PointLight, Shape, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { box, cap, ell, sculpt, seeded, smin } from "./sdf";

const std = (color: string, roughness = 0.8, more = {}) => new MeshStandardMaterial({ color, roughness, ...more });
const lit = (color: string, k: number) => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k) });
export const W = 1.15, FLOOR = 0.3, TOP = 2.12, BACK = -2.5, SILL = 0.8, HEADER = 1.88, HALF = 0.8;

export function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.45)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

export function makeCat(cell = 0.0075) {
  const g = new Group(), fur = new MeshPhysicalMaterial({ color: "#2a2233", roughness: 0.75, sheen: 1, sheenColor: new Color("#8f7cff"), sheenRoughness: 0.5 });
  const body = new Mesh(sculpt((x, y, z) => {
    let d = ell(x, y, z, [0, 0.062, 0], [0.13, 0.068, 0.075]); d = smin(d, ell(x, y, z, [-0.115, 0.105, 0.02], [0.056, 0.049, 0.05]), 0.03);
    for (const s of [-1, 1]) { d = smin(d, cap(x, y, z, [-0.115 + s * 0.031, 0.142, 0.016], [-0.115 + s * 0.041, 0.17, 0.014], 0.014, 0.003), 0.008); d = smin(d, ell(x, y, z, [-0.115 + s * 0.022, 0.015, 0.055], [0.02, 0.014, 0.03]), 0.014); }
    return smin(d, ell(x, y, z, [-0.115, 0.092, 0.064], [0.02, 0.013, 0.013]), 0.012);
  }, [-0.2, -0.01, -0.1], [0.16, 0.19, 0.11], cell), fur); body.castShadow = true; g.add(body);
  const ink = std("#e9ddff", 0.6);
  for (const s of [-1, 1]) { const e = new Mesh(new TorusGeometry(0.0095, 0.0016, 6, 14, Math.PI), ink); e.rotation.z = Math.PI; e.position.set(-0.115 + s * 0.023, 0.112, 0.0675); g.add(e); }
  const nose = new Mesh(new SphereGeometry(0.004, 10, 8), std("#e88f9b")); nose.position.set(-0.115, 0.099, 0.0775); g.add(nose);
  const tail = new Mesh(new TubeGeometry(new CatmullRomCurve3([[0.1, 0.04, 0.03], [0.16, 0.0, 0.07], [0.15, -0.09, 0.09], [0.17, -0.16, 0.085]].map((p) => new Vector3(...(p as [number, number, number])))), 24, 0.013, 10), fur); g.add(tail);
  return { root: g, tail };
}

export function makeRoom() {
  const root = new Group(), rnd = seeded(11), add = (m: Object3D, x = 0, y = 0, z = 0, p: Object3D = root) => { m.position.set(x, y, z); p.add(m); return m; };
  const B = (w: number, h: number, d: number, mat: MeshStandardMaterial | MeshBasicMaterial, x: number, y: number, z: number, p: Object3D = root) => { const m = new Mesh(new BoxGeometry(w, h, d), mat); m.castShadow = m.receiveShadow = true; return add(m, x, y, z, p) as Mesh; };
  const outer = std("#3a2f68", 0.85), inner = std("#4b3a78", 0.95), wood = std("#6b4430", 0.6), trim = std("#b9a9e6", 0.7), dark = std("#1d1733", 0.7);

  // Front wall with the window cut out, then the shell.
  const face = new Shape([new Vector2(-W, FLOOR), new Vector2(W, FLOOR), new Vector2(W, TOP), new Vector2(0, TOP + 0.78), new Vector2(-W, TOP)]);
  face.holes.push(new Path([new Vector2(-HALF, SILL), new Vector2(-HALF, HEADER), new Vector2(HALF, HEADER), new Vector2(HALF, SILL)]));
  face.holes.push(new Path().absarc(0, 2.36, 0.15, 0, Math.PI * 2, true));
  const front = new Mesh(new ExtrudeGeometry(face, { depth: 0.08, bevelEnabled: false }), outer); front.position.z = -0.08; front.castShadow = front.receiveShadow = true; root.add(front);
  for (let i = 0; i < 17; i++) { const y = FLOOR + 0.1 * i + 0.04; for (const s of [-1, 1]) B(W - HALF - 0.02, 0.012, 0.014, dark, s * (W + HALF) / 2, y, 0.004); }
  const attic = new Mesh(new CylinderGeometry(0.15, 0.15, 0.02, 32).rotateX(Math.PI / 2), lit("#ffb45e", 1.5)); add(attic, 0, 2.36, -0.05);
  const ring = new Mesh(new TorusGeometry(0.16, 0.022, 10, 40), trim); add(ring, 0, 2.36, 0.01); B(0.3, 0.016, 0.02, trim, 0, 2.36, 0.0); B(0.016, 0.3, 0.02, trim, 0, 2.36, 0.0);
  for (const s of [-1, 1]) { B(0.05, TOP - FLOOR, -BACK, outer, s * W, (TOP + FLOOR) / 2, BACK / 2); B(0.01, TOP - FLOOR, -BACK - 0.1, inner, s * (W - 0.03), (TOP + FLOOR) / 2, BACK / 2); }
  B(W * 2, TOP - FLOOR, 0.05, inner, 0, (TOP + FLOOR) / 2, BACK); B(W * 2, 0.04, -BACK, inner, 0, TOP + 0.02, BACK / 2); B(W * 2, 0.06, -BACK, std("#4a2f2a", 0.7), 0, FLOOR - 0.03, BACK / 2);

  // Tiled roof
  const slope = Math.atan2(0.78, W), len = Math.hypot(0.78, W) + 0.2, tiles = new InstancedMesh(new BoxGeometry(0.155, 0.03, 0.2), std("#fff", 0.6), 2 * 9 * 18), o = new Object3D(), col = new Color(); let n = 0;
  for (const s of [-1, 1]) for (let r = 0; r < 9; r++) for (let c = 0; c < 18; c++) {
    const u = 0.02 + (r + 0.5) * (len / 9), z = 0.17 - (c + (r % 2) * 0.5) * 0.158; o.position.set(s * Math.cos(slope) * u, TOP + 0.83 - Math.sin(slope) * u, z); o.rotation.set(0, 0, -s * (slope - 0.13)); o.rotateY(Math.PI / 2); o.scale.setScalar(0.97 + rnd() * 0.05); o.updateMatrix(); tiles.setMatrixAt(n, o.matrix); tiles.setColorAt(n++, col.set("#7b5cf0").offsetHSL((rnd() - 0.5) * 0.05, -0.12, (rnd() - 0.5) * 0.12 - 0.12));
  }
  tiles.castShadow = tiles.receiveShadow = true; root.add(tiles); B(0.07, 0.05, 2.9, dark, 0, TOP + 0.84, -1.25);
  B(0.26, 0.6, 0.26, std("#5a4186", 0.9), 0.62, TOP + 0.72, -1.0); B(0.32, 0.06, 0.32, dark, 0.62, TOP + 1.04, -1.0);

  // The rock it floats on
  const rock = new Mesh(sculpt((x, y, z) => { const t = (0.3 - y) / 1.6; let d = ell(x, y, z, [0, 0.1, -1.25], [1.75, 1.3, 1.85]); d = Math.max(d, y - 0.24 - 0.035 * Math.sin(x * 5) * Math.cos(z * 4)); return d + 0.12 * Math.sin(x * 4.7 + y * 3) * Math.sin(y * 5.3 + z * 2) * Math.sin(z * 4.1 - x) * Math.min(1, Math.max(0, t * 4)) + 0.05 * Math.sin(x * 11 + z * 6) * Math.sin(y * 13) * Math.min(1, Math.max(0, t * 4)); }, [-2, -1.4, -3.3], [2, 0.42, 0.8], 0.055), std("#35285c", 0.95, { flatShading: false })); rock.receiveShadow = true; root.add(rock);
  const moss = new Mesh(sculpt((x, y, z) => ell(x, y, z, [0, 0.19, -1.25], [1.74, 0.1 + 0.02 * Math.sin(x * 9) * Math.sin(z * 8), 1.84]), [-1.85, 0.02, -3.2], [1.85, 0.36, 0.7], 0.05), std("#4c4a9a", 0.95)); moss.receiveShadow = true; root.add(moss);

  // Window: frame, sill, open casements
  for (const s of [-1, 1]) {
    B(0.05, HEADER - SILL + 0.1, 0.13, trim, s * (HALF + 0.01), (HEADER + SILL) / 2, -0.03);
    const leaf = new Group(); leaf.position.set(s * (HALF + 0.02), 0, 0.03); leaf.rotation.y = s * 2.72; root.add(leaf); const w = 0.44, h = HEADER - SILL, y = (HEADER + SILL) / 2, k = -s;
    for (const [a, b, c, d] of [[0.04, h, 0, 0], [0.04, h, w, 0], [w, 0.04, w / 2, h / 2], [w, 0.04, w / 2, -h / 2], [w, 0.022, w / 2, 0], [0.022, h, w / 2, 0]]) B(a, b, 0.03, trim, k * c, y + d, 0, leaf);
    const glass = new Mesh(new PlaneGeometry(w, h), new MeshPhysicalMaterial({ color: "#b9a8ff", transparent: true, opacity: 0.13, roughness: 0.05, side: DoubleSide, depthWrite: false })); add(glass, k * w / 2, y, 0, leaf);
  }
  B(HALF * 2 + 0.12, 0.05, 0.13, trim, 0, HEADER + 0.02, -0.03); B(HALF * 2 + 0.24, 0.045, 0.24, trim, 0, SILL - 0.02, 0.03);

  // Desk and what is on it
  B(1.9, 0.035, 0.56, wood, 0, 0.74, -0.38); for (const s of [-1, 1]) B(0.05, 0.44, 0.45, wood, s * 0.88, 0.51, -0.38);
  const lap = new Group(); lap.position.set(0.42, 0.76, -0.4); lap.rotation.y = 2.55; root.add(lap); const metal = std("#a9a3c4", 0.35, { metalness: 0.7 });
  B(0.32, 0.012, 0.22, metal, 0, 0.006, 0, lap); const lid = new Group(); lid.position.set(0, 0.012, -0.11); lid.rotation.x = -0.32; lap.add(lid); B(0.32, 0.21, 0.008, metal, 0, 0.105, 0, lid);
  const code = document.createElement("canvas"); code.width = 320; code.height = 210; { const x = code.getContext("2d")!; x.fillStyle = "#1a1238"; x.fillRect(0, 0, 320, 210); const c = ["#8b5cff", "#ffb45e", "#7fd4ff", "#efe9ff"]; for (let i = 0; i < 13; i++) { let l = 16 + (i % 4) * 14; for (let k = 0; k < 3; k++) { const w = 18 + rnd() * 60; x.fillStyle = c[Math.floor(rnd() * 4)]; x.fillRect(l, 14 + i * 14, w, 6); l += w + 8; } } }
  const ct = new CanvasTexture(code); ct.colorSpace = SRGBColorSpace; const scr = new Mesh(new PlaneGeometry(0.3, 0.19), new MeshBasicMaterial({ map: ct })); add(scr, 0, 0.105, 0.005, lid);
  const bk = ["#ff9f5a", "#7a5cff", "#efe6d6", "#c44f6b", "#3f7ad6", "#e8c069"];
  for (let i = 0; i < 4; i++) { const b = B(0.23 - i * 0.012, 0.032, 0.165, std(bk[i], 0.7), -0.62, 0.775 + i * 0.033, -0.36); b.rotation.y = (rnd() - 0.5) * 0.5; }
  const lamp = new Group(); add(lamp, -0.66, 0.89, -0.36); const stem = new Mesh(new CylinderGeometry(0.007, 0.007, 0.32), std("#e8c069", 0.3, { metalness: 1 })); add(stem, 0, 0.16, 0, lamp);
  const shade = new Mesh(new LatheGeometry([new Vector2(0.055, 0.12), new Vector2(0.12, 0)], 40), new MeshStandardMaterial({ color: "#ffb066", emissive: "#ff8a35", emissiveIntensity: 1.15, side: DoubleSide })); add(shade, 0, 0.28, 0, lamp);
  add(new Mesh(new SphereGeometry(0.03, 16, 12), lit("#ffd9a0", 3)), 0, 0.32, 0, lamp);

  // Back of the room
  for (let r = 0; r < 3; r++) { const y = 1.0 + r * 0.36; B(1.5, 0.028, 0.2, wood, -0.2, y, BACK + 0.14); let x = -0.9; while (x < 0.45) { const w = 0.028 + rnd() * 0.035, h = 0.17 + rnd() * 0.11; if (rnd() > 0.13) B(w, h, 0.14, std(bk[Math.floor(rnd() * 6)], 0.8), x + w / 2, y + 0.014 + h / 2, BACK + 0.14); else x += 0.06; x += w + 0.004; } }
  const poster = document.createElement("canvas"); poster.width = 200; poster.height = 280; { const x = poster.getContext("2d")!; x.fillStyle = "#f3dcc0"; x.fillRect(0, 0, 200, 280); x.fillStyle = "#ff8a4a"; x.beginPath(); x.arc(100, 118, 62, 0, 7); x.fill(); x.fillStyle = "#4a2f8f"; for (let i = 0; i < 5; i++) x.fillRect(38, 128 + i * 12, 124, 5 + i); x.fillStyle = "#2a1a4a"; x.font = "800 21px sans-serif"; x.textAlign = "center"; x.fillText("IT WORKS", 100, 226); x.fillText("ON MY PLANET", 100, 252); }
  const pt = new CanvasTexture(poster); pt.colorSpace = SRGBColorSpace; add(new Mesh(new PlaneGeometry(0.42, 0.59), std("#fff", 0.9, { map: pt })), 0.83, 1.5, BACK + 0.03);
  const chair = std("#6e4fd0", 0.8); const seat = new Mesh(sculpt((x, y, z) => box(x, y, z, [0, 0.8, 0], [0.23, 0.17, 0.035], 0.035), [-0.26, 0.6, -0.06], [0.26, 1, 0.06], 0.014), chair); seat.castShadow = true; add(seat, 0, -0.04, -1.04); B(0.42, 0.07, 0.4, chair, 0, 0.6, -0.85); B(0.05, 0.3, 0.05, dark, 0, 0.45, -0.85);

  // Fairy lights: inside along the ceiling, outside under the eaves
  const bulbs: Vector3[] = [], wire = (pts: number[][]) => { const c = new CatmullRomCurve3(pts.map((p) => new Vector3(p[0], p[1], p[2]))); root.add(new Mesh(new TubeGeometry(c, 60, 0.003, 5), dark)); const k = Math.round(c.getLength() / 0.13); for (let i = 0; i <= k; i++) bulbs.push(c.getPointAt(i / k).add(new Vector3(0, -0.018, 0))); };
  wire([[-1.1, 2.02, -2.42], [-0.55, 1.93, -2.42], [0, 2.04, -2.42], [0.55, 1.93, -2.42], [1.1, 2.02, -2.42]]); wire([[-1.24, 1.98, 0.09], [-0.7, 2.13, 0.09], [-0.42, 2.45, 0.1], [0, 2.63, 0.1], [0.42, 2.45, 0.1], [0.7, 2.13, 0.09], [1.24, 1.98, 0.09]]);
  const im = new InstancedMesh(new SphereGeometry(0.014, 10, 8), lit("#ffc27a", 2.4), bulbs.length); bulbs.forEach((b, i) => { o.position.copy(b); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); root.add(im);

  // On the sill
  const cat = makeCat(); cat.root.position.set(0.56, SILL, 0.045); cat.root.rotation.y = 0.12; root.add(cat.root);
  const pot = new Group(); add(pot, -0.56, SILL, 0.05); pot.add(new Mesh(new LatheGeometry([[0, 0], [0.045, 0], [0.06, 0.09], [0.066, 0.09], [0.066, 0.105], [0, 0.1]].map(([x, y]) => new Vector2(x, y)), 28), std("#e07a4a", 0.75)));
  const leaf = new ConeGeometry(0.016, 0.17, 5).translate(0, 0.085, 0).scale(1, 1, 0.35), leaves = new InstancedMesh(leaf, std("#5fae8c", 0.6), 22); for (let i = 0; i < 22; i++) { o.position.set(0, 0.1, 0); o.rotation.set(0, i * 2.4, 0); o.rotateX(0.15 + (i / 22) * 1.15); o.scale.setScalar(0.65 + rnd() * 0.5); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix); } pot.add(leaves);

  // Soft light and cloud puffs
  const tex = glowTexture(), glow = (c: string, s: number, a: number, x: number, y: number, z: number) => { const m = new Sprite(new SpriteMaterial({ map: tex, color: c, opacity: a, transparent: true, depthWrite: false, blending: AdditiveBlending })); m.scale.setScalar(s); add(m, x, y, z); return m; };
  const lampShade = shade.material as MeshStandardMaterial; const lampGlow = glow("#ff9a4a", 1.1, 0.33, -0.66, 1.2, -0.36), hall = glow("#ff9a4a", 0.9, 0.35, 0, 2.36, 0.05);
  const puffs: Sprite[] = []; for (let i = 0; i < 46; i++) { const a = rnd() * 6.28, r = 1.5 + rnd() * 2.6, m = new Sprite(new SpriteMaterial({ map: tex, color: i % 3 ? "#5a45a8" : "#8d78e0", opacity: 0.2, transparent: true, depthWrite: false })); m.scale.set(1.6 + rnd() * 1.6, 0.8 + rnd() * 0.6, 1); add(m, Math.cos(a) * r, -0.62 - rnd() * 0.6, -1.25 + Math.sin(a) * r * 0.75); puffs.push(m); }
  const lampLight = new PointLight("#ffab5e", 1.25, 5, 1.5); add(lampLight, -0.6, 1.3, -0.42); const back = new PointLight("#ff9350", 1.5, 3.2, 1.8); add(back, 0.2, 1.85, -2.0); const screen = new PointLight("#8f7bff", 0.12, 1.4, 2); add(screen, 0.28, 0.95, -0.55);
  return { root, tail: cat.tail, puffs, lamps: [lampLight, back, screen], sprites: [lampGlow, hall], lampShade };
}

/** Points on a surface, for dust in the lamplight. */
export function dust(count: number, spread: [number, number, number], at: [number, number, number]) {
  const r = seeded(5), a = new Float32Array(count * 3); for (let i = 0; i < count * 3; i++) a[i] = at[i % 3] + (r() - 0.5) * spread[i % 3];
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(a, 3)); return g;
}
