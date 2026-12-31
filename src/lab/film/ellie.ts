import { BufferAttribute, Color, Group, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, Vector3 } from "three";
import { cap, ell, sculpt, smin, type Sdf, type V3 } from "./sdf";

/** Ellie: caramel and white, floppy ears, a feather duster for a tail. */
const TAN = new Color("#b48a60"), DEEP = new Color("#7b5638"), WHITE = new Color("#fff3e2"), LIVER = "#4a2620";
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wob = (p: Vector3, f: number) => Math.sin(p.x * f + 1.3) * Math.sin(p.y * f * 1.1 + 0.4) * Math.sin(p.z * f * 0.9 + 2.1);
/** Colour, length and lie of the coat at a point. */
type Coat = (p: Vector3, color: Color, comb: Vector3) => number;

/** A coat of fur: the skin, then thin layers above it with fewer and fewer strands left in each. */
function furry(f: Sdf, min: V3, max: V3, cell: number, coat: Coat, layers: number) {
  const g = sculpt(f, min, max, cell), pos = g.getAttribute("position"), n = pos.count, col = new Float32Array(n * 3), dir = new Float32Array(n * 3), len = new Float32Array(n), p = new Vector3(), c = new Color(), d = new Vector3();
  for (let i = 0; i < n; i++) { p.fromBufferAttribute(pos, i); len[i] = coat(p, c, d); c.toArray(col, i * 3); d.toArray(dir, i * 3); }
  g.setAttribute("color", new BufferAttribute(col, 3)); g.setAttribute("aDir", new BufferAttribute(dir, 3)); g.setAttribute("aLen", new BufferAttribute(len, 1));
  const skin = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); skin.castShadow = skin.receiveShadow = true;
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nattribute vec3 aDir; attribute float aLen; varying vec3 vB; varying float vH;`)
      .replace("#include <begin_vertex>", `vH=(float(gl_InstanceID)+1.)/${layers}.; vB=position; vec3 transformed=position+normalize(normal+aDir*vH*1.5)*aLen*vH;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vB; varying float vH; float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n vec3 q=vB/.0024; float k=h3(floor(q)+80.); if(k<vH*.92 || length(fract(q)-.5)>.95-.6*vH) discard; diffuseColor.rgb*=mix(.62,1.12,vH)*(.86+.28*k);`);
  };
  const fur = new InstancedMesh(g, m, layers), id = new Matrix4(); for (let i = 0; i < layers; i++) fur.setMatrixAt(i, id); fur.receiveShadow = true; fur.frustumCulled = false;
  const out = new Group(); out.add(skin, fur); return out;
}

function makeHead(cell: number, layers: number) {
  const g = new Group(), EX = 0.0265, EY = 0.004, EZ = 0.0505;
  const f: Sdf = (x, y, z) => {
    const s = Math.abs(x); let d = ell(x, y, z, [0, 0.008, 0], [0.06, 0.054, 0.054]);
    d = smin(d, ell(s, y, z, [0.027, -0.02, 0.03], [0.026, 0.022, 0.026]), 0.02); // cheeks
    d = smin(d, ell(s, y, z, [0.0095, -0.0185, 0.054], [0.0165, 0.0135, 0.0155]), 0.012); // short muzzle
    d = smin(d, ell(x, y, z, [0, -0.031, 0.047], [0.015, 0.009, 0.014]), 0.008);
    d = smin(d, cap(s, y, z, [0.05, 0.03, -0.002], [0.069, -0.022, 0.006], 0.013, 0.021), 0.012); // drop ears
    return -smin(-d, ell(s, y, z, [EX, EY, EZ + 0.006], [0.0125, 0.011, 0.01]), 0.007); // eye sockets
  };
  const coat: Coat = (p, c, d) => {
    const s = Math.abs(p.x), ear = step(0.049, 0.06, s + Math.max(0, 0.01 - p.y) * 0.12), eye = Math.hypot(s - EX, p.y - EY, p.z - EZ), nose = Math.hypot(p.x, p.y + 0.009, p.z - 0.07);
    c.copy(TAN).lerp(DEEP, 0.55 * ear + 0.5 * (1 - step(0.012, 0.024, eye)) + 0.16 * wob(p, 70));
    const muzzle = 1 - step(0.8, 1.15, Math.hypot(p.x / 0.029, (p.y + 0.021) / 0.021, (p.z - 0.06) / 0.027)), spot = 1 - step(0.004, 0.011, Math.hypot(p.x * 1.2, (p.y - 0.05) * 0.55, (p.z - 0.036) * 0.5)); c.lerp(WHITE, Math.max(muzzle, spot, step(-0.03, -0.043, p.y) * (1 - ear)));
    d.set(Math.sign(p.x) * 0.45, -0.35 - ear * 0.9, -0.55 * step(0.01, 0.05, p.z)).addScalar(0.25 * wob(p, 160));
    return mix(0.0065, 0.019, ear * step(0.035, -0.02, p.y)) * step(0.0105, 0.021, eye) * mix(0.25, 1, step(0.008, 0.03, nose));
  };
  g.add(furry(f, [-0.1, -0.055, -0.065], [0.1, 0.075, 0.08], cell, coat, layers));
  const iris = new MeshPhysicalMaterial({ color: "#2a130b", roughness: 0.35, specularIntensity: 0.4 }), glint = new MeshStandardMaterial({ color: "#fff", emissive: "#fff", emissiveIntensity: 0.5 }), wet = new MeshPhysicalMaterial({ color: LIVER, roughness: 0.35, clearcoat: 0.7 });
  const eyes = [-1, 1].map((s) => { const e = new Group(); e.position.set(s * EX, EY, EZ - 0.0035); e.add(new Mesh(new SphereGeometry(0.0108, 20, 14), iris)); const a = new Mesh(new SphereGeometry(0.0025, 8, 6), glint); a.position.set(0.0032, 0.0045, 0.0088); e.add(a); g.add(e); return e; });
  const nose = new Mesh(new SphereGeometry(1, 18, 12), wet); nose.scale.set(0.0092, 0.0066, 0.006); nose.position.set(0, -0.0085, 0.0705); g.add(nose);
  const lip = new Mesh(new SphereGeometry(1, 14, 8), wet); lip.scale.set(0.011, 0.0018, 0.005); lip.position.set(0, -0.0295, 0.0625); g.add(lip);
  return { root: g, eyes };
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** `lying`: chin on her paws, watching. `standing`: chin up, as if somebody said "walk". */
export function makeEllie(pose: "lying" | "standing", phone: boolean, cell = 0.0055, shade = "#ffffff") {
  const root = new Group(), up = pose === "standing", layers = phone ? 10 : 18;
  const f: Sdf = up ? (x, y, z) => {
    let d = cap(x, y, z, [-0.055, 0.128, 0], [0.085, 0.125, 0], 0.05, 0.045); d = smin(d, ell(x, y, z, [-0.075, 0.14, 0.012], [0.05, 0.062, 0.048]), 0.04); d = smin(d, cap(x, y, z, [-0.08, 0.16, 0.01], [-0.1, 0.2, 0.018], 0.042, 0.036), 0.03);
    const s = Math.abs(z); d = smin(d, cap(x, y, s, [-0.075, 0.1, 0.028], [-0.078, 0.014, 0.03], 0.021, 0.014), 0.02); d = smin(d, ell(x, y, s, [-0.085, 0.01, 0.03], [0.022, 0.011, 0.016]), 0.01);
    d = smin(d, cap(x, y, s, [0.092, 0.11, 0.026], [0.108, 0.014, 0.03], 0.03, 0.013), 0.02); return smin(d, ell(x, y, s, [0.1, 0.01, 0.03], [0.022, 0.011, 0.016]), 0.01);
  } : (x, y, z) => {
    let d = ell(x, y, z, [0.03, 0.058, -0.008], [0.125, 0.06, 0.062]); d = smin(d, ell(x, y, z, [0.095, 0.05, 0.012], [0.056, 0.052, 0.06]), 0.03); d = smin(d, ell(x, y, z, [-0.085, 0.055, 0.0], [0.055, 0.056, 0.055]), 0.03);
    const s = Math.abs(x + 0.1); d = smin(d, cap(s, y, z, [0.034, 0.017, 0.02], [0.037, 0.0145, 0.098], 0.018, 0.0155), 0.012); return smin(d, cap(x, y, z, [0.09, 0.016, 0.05], [0.052, 0.014, 0.083], 0.018, 0.014), 0.012);
  };
  const coat: Coat = (p, c, d) => {
    // White front and socks, caramel saddle and rump.
    const w = 0.012 * wob(p, 45), front = 1 - step(-0.045, -0.012, p.x + w), sock = up ? 1 - step(0.04, 0.066, p.y + w) : 1 - step(0.02, 0.034, p.y + w), belly = up ? 1 - step(0.078, 0.098, p.y + w + (p.x > 0.07 ? 0.05 : 0)) : 0;
    c.copy(TAN).lerp(DEEP, 0.2 + 0.25 * wob(p, 60)).lerp(WHITE, Math.max(front, sock, belly)); d.set(0.9, -0.6, 0).addScalar(0.3 * wob(p, 130));
    return mix(0.004, up ? 0.013 : 0.012, up ? step(0.02, 0.09, p.y) : step(0.02, 0.05, p.y)) * (up && p.x < -0.05 && p.y > 0.1 ? 1.35 : 1);
  };
  const body = furry(f, up ? [-0.17, -0.008, -0.09] : [-0.175, -0.008, -0.095], up ? [0.17, 0.26, 0.09] : [0.18, 0.14, 0.135], cell, coat, layers); root.add(body);

  const head = makeHead(cell * 0.72, layers), neck = new Group(); neck.add(head.root); if (up) neck.position.set(-0.112, 0.232, 0.035); else neck.position.set(-0.1, 0.069, 0.06); root.add(neck);
  if (up) neck.rotation.set(-0.35, -0.35, 0);

  // The tail curls up over her back and falls in a plume.
  const tail = new Group(); tail.position.set(up ? 0.118 : 0.13, up ? 0.15 : 0.075, up ? 0 : -0.012); root.add(tail);
  tail.add(furry((x, y, z) => { let d = cap(x, y, z, [0, 0, 0], [0.012, 0.045, 0], 0.012, 0.018); d = smin(d, ell(x, y, z, [-0.014, 0.062, 0], [0.034, 0.024, 0.022]), 0.02); return smin(d, cap(x, y, z, [-0.03, 0.06, 0.004], [-0.044, 0.03, 0.014], 0.021, 0.013), 0.02); },
    [-0.075, -0.02, -0.04], [0.045, 0.1, 0.045], cell, (p, c, d) => { c.copy(TAN).lerp(WHITE, step(0.02, -0.02, p.x + 0.012 * wob(p, 90)) * 0.92); d.set(p.x < -0.005 ? -0.7 : 0.35, p.y > 0.055 ? 0.15 : -0.9, p.z * 14).addScalar(0.35 * wob(p, 150)); return mix(0.01, 0.032, step(0.0, 0.05, p.y)); }, layers));

  root.traverse((o) => { const m = (o as Mesh).material; if (m instanceof MeshStandardMaterial && m.vertexColors) m.color.set(shade); });

  return { root, tick(t: number) {
    // A burst of wagging every so often, a slow breath, a blink, a look around.
    const burst = Math.max(0, Math.sin(t * 0.55)) ** 3; tail.rotation.set(Math.sin(t * 9) * 0.32 * burst + Math.sin(t * 1.1) * 0.05, 0, Math.sin(t * 1.3) * 0.04);
    body.scale.set(1, 1 + Math.sin(t * 1.9) * 0.012, 1); const q = (t * 0.27) % 1, lid = q > 0.965 ? Math.abs(q - 0.9825) / 0.0175 : 1; for (const e of head.eyes) e.scale.y = Math.max(0.12, lid);
    const g = Math.sin(t * 0.31) * Math.sin(t * 0.17 + 1); head.root.rotation.set(Math.sin(t * 0.43) * 0.03, g * 0.3, Math.sin(t * 0.23) * 0.09);
  } };
}
