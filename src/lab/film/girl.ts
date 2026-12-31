import { BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3, type Material, type Texture } from "three";
import { cap, ell, paint, sculpt, smax, smin, type Sdf, type V3 } from "./sdf";
import { NOISE, uSky } from "./sky";

const SKIN = "#c98a63", HAIR = "#1d1219", HOODIE = "#9d8cf0", GOLD = "#ffc46b";
/** Everything the timeline controls. All 0..1 unless noted. */
export interface Pose { sip: number; shut: number; /** How far the camera has gone into her eye; also holds her still. */ dive: number; t: number; turn: number }

export const HEAD: V3 = [0, 1.36, -0.75];

const headSdf: Sdf = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ell(x, y, z, [0, 0.03, -0.012], [0.143, 0.146, 0.146]);
  d = smin(d, ell(x, y, z, [0, -0.07, 0.034], [0.086, 0.086, 0.094]), 0.085);
  d = smin(d, ell(ax, y, z, [0.055, -0.045, 0.076], [0.045, 0.043, 0.048]), 0.05);
  d = smin(d, cap(x, y, z, [0, 0.004, 0.132], [0, -0.03, 0.148], 0.004, 0.0085), 0.022);
  d = smin(d, ell(ax, y, z, [0.008, -0.034, 0.143], [0.009, 0.007, 0.009]), 0.01);
  d = smin(d, ell(ax, y, z, [0.139, -0.022, -0.005], [0.016, 0.032, 0.02]), 0.012);
  return smin(d, cap(x, y, z, [0, -0.1, -0.02], [0, -0.28, -0.03], 0.041, 0.05), 0.03);
};
const hairSdf: Sdf = (x, y, z) => {
  const ax = Math.abs(x), a = Math.atan2(ax + 0.02, z + 0.02);
  // Crown, with a centre parting pressed in.
  let d = ell(x, y, z, [0, 0.03, -0.02], [0.164, 0.16, 0.17]);
  d += 0.007 * Math.exp(-((x / 0.012) ** 2)) * Math.max(0, Math.min(1, (z + 0.06) * 9)) * (y > 0.08 ? 1 : 0);
  // Curtain down the back and a lock over each shoulder.
  let b = ell(ax, y, z, [0.05, -0.16, -0.1], [0.125, 0.29, 0.085]);
  b = smin(b, ell(x, y, z, [0, -0.32, -0.15], [0.15, 0.17, 0.055]), 0.06);
  let l = cap(ax, y, z, [0.125, 0.05, 0.035], [0.152, -0.13, 0.035], 0.036, 0.042);
  l = smin(l, cap(ax, y, z, [0.152, -0.13, 0.035], [0.15, -0.27, 0.085], 0.042, 0.044), 0.03);
  l = smin(l, cap(ax, y, z, [0.15, -0.27, 0.085], [0.128, -0.41, 0.115], 0.042, 0.012), 0.03);
  d = smin(smin(d, b, 0.06), l, 0.045);
  // Open the face: an arch that sweeps away from the parting.
  const face = smin(ell(ax, y, z, [0.03, -0.05, 0.2], [0.09, 0.135, 0.16]), ell(x, y, z, [0, 0.03, 0.19], [0.055, 0.112, 0.13]), 0.05);
  d = smax(d, -face, 0.02);
  const under = y < -0.05 ? ell(x, y, z, [0, -0.2, 0.05], [0.11, 0.2, 0.09]) : 1;
  d = smax(d, -under, 0.02);
  // Combed strands.
  const flow = a * 15 + y * 5 + Math.sin(y * 11 + a * 3) * 0.7;
  return d + 0.0026 * Math.sin(flow) + 0.0016 * Math.sin(flow * 2.3 + 1.7);
};
const bodySdf: Sdf = (x, y, z) => {
  const ax = Math.abs(x);
  let d = cap(ax, y, z, [0.05, -0.05, -0.01], [0.135, -0.085, -0.005], 0.062, 0.06);
  d = smin(d, ell(x, y, z, [0, -0.27, 0], [0.175, 0.25, 0.125]), 0.07);
  // Hood: a soft collar that pools behind the neck.
  const r = Math.hypot(x, z + 0.012), tilt = y + 0.018 + (z + 0.01) * -0.42;
  d = smin(d, Math.hypot(r - 0.088, tilt * 0.85) - 0.03, 0.022);
  d = smin(d, ell(x, y, z, [0, -0.045, -0.125], [0.1, 0.07, 0.05]), 0.035);
  d = smax(d, -cap(x, y, z, [0, 0.12, 0.0], [0, 0.03, 0.0], 0.06), 0.015);
  return d + 0.0035 * Math.sin(y * 42 + ax * 26 + Math.sin(z * 30)) * Math.min(1, Math.max(0, -y * 5));
};
const handSdf: Sdf = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ell(ax, y, z, [0.06, -0.004, -0.024], [0.016, 0.034, 0.03]);
  d = smin(d, cap(ax, y, z, [0.064, -0.02, -0.035], [0.078, -0.042, -0.062], 0.02, 0.021), 0.02);
  for (let i = 0; i < 4; i++) {
    const h = 0.022 - i * 0.0165, R = 0.0535, reach = [1.02, 1.12, 1.08, 0.95][i];
    let q: V3 = [R + 0.004, h, -0.012];
    for (let k = 1; k <= 3; k++) { const a = (k / 3) * reach, n: V3 = [Math.cos(a) * R, h - k * 0.0012, Math.sin(a) * R]; d = smin(d, cap(ax, y, z, q, n, 0.0096 - k * 0.0006, 0.009 - k * 0.0006), 0.0045); q = n; }
  }
  return smin(d, cap(ax, y, z, [0.054, 0.012, -0.03], [0.03, 0.03, -0.047], 0.0105, 0.0088), 0.008);
};

const drop = (f: Sdf, x: number, y: number, from = 0.3) => { let z = from; for (let i = 0; i < 60; i++) { const d = f(x, y, z); if (d < 0.0002) break; z -= d * 0.8; } return z; };
/** A line drawn on the face. */
function stroke(pts: [number, number][], r: number, lift: number, mat: Material, taper = true) {
  const c = new CatmullRomCurve3(pts.map(([x, y]) => new Vector3(x, y, drop(headSdf, x, y) + lift))), g = new TubeGeometry(c, 24, r, 8);
  const p = g.getAttribute("position");
  if (taper) for (let i = 0; i <= 24; i++) { const o = c.getPointAt(i / 24), s = 0.02 + 0.98 * Math.sin(Math.PI * (i / 24)) ** 0.55; for (let j = 0; j <= 8; j++) { const k = i * 9 + j, v = new Vector3().fromBufferAttribute(p, k).sub(o).multiplyScalar(s).add(o); p.setXYZ(k, v.x, v.y, v.z); } }
  return new Mesh(g, mat);
}

export function makeMug() {
  const g = new Group(), clay = new MeshPhysicalMaterial({ color: "#f3ead9", roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.25 });
  const prof = [[0.0, -0.046], [0.034, -0.046], [0.041, -0.04], [0.044, 0.0], [0.045, 0.044], [0.0435, 0.0465], [0.0415, 0.044], [0.0405, 0.0], [0.037, -0.036], [0, -0.038]].map(([x, y]) => new Vector2(x, y)).flatMap((p, i, all) => { const q = all[i + 1]; if (!q) return [p]; const n = Math.ceil(p.distanceTo(q) / 0.0036); return [...Array(n)].map((_, k) => p.clone().lerp(q, k / n)); });
  const cup = new Mesh(new LatheGeometry(prof, 72), clay); cup.castShadow = true; clay.side = DoubleSide; g.add(cup);
  const h = new Mesh(new TorusGeometry(0.023, 0.0058, 12, 32), clay); h.rotation.y = Math.PI / 2; h.position.set(0, 0, 0.056); h.scale.y = 1.15; g.add(h);
  return g;
}

/** What her eyes are made of up close: brown fibres, and a pupil that is a window onto `uNext`. */
function eyeMaterial(base: MeshPhysicalMaterial, u: EyeUniforms) {
  base.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vE;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvE = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vE; uniform float uDive, uT; uniform vec2 uRes; uniform sampler2D uNext; ${NOISE}`)
      .replace("#include <opaque_fragment>", `
      float er = length(vE.xy), ea = atan(vE.y, vE.x), pr = mix(.36, 1.25, smoothstep(.80, 1., uDive)), near = smoothstep(.12, .5, uDive);
      vec2 dir = vec2(cos(ea), sin(ea));
      float fib = fbm(vec2(dir.x*9.+dir.y*4., dir.y*9.-dir.x*4.) + er*1.6), fine = noise(vec2(ea*46., er*5.)), ruff = smoothstep(.09, .0, abs(er - pr - .10 - .05*fib));
      vec3 ir = mix(vec3(.050,.016,.007), vec3(.42,.17,.05), smoothstep(.25,.8,fib)*.75 + fine*.25); ir = mix(ir, vec3(.95,.50,.16), ruff*(.35+.5*fine)); ir *= .55 + .75*smoothstep(.75, -.85, vE.y);
      ir *= smoothstep(.98, .74, er); ir += vec3(.20,.13,.42)*pow(max(0., 1.-length(vE.xy-vec2(-.1,.62))*1.7), 2.)*.5;
      outgoingLight = mix(outgoingLight, ir + outgoingLight*.35, near);
      vec2 local = vec2(.5) + (vE.xy/pr)*.5*(uRes.x > uRes.y ? vec2(uRes.y/uRes.x, 1.) : vec2(1., uRes.x/uRes.y)), scr = gl_FragCoord.xy/uRes;
      vec3 through = texture2D(uNext, mix(local, scr, smoothstep(.72, .99, uDive))).rgb;
      float hole = smoothstep(pr + .025, pr - .025, er); vec3 deep = mix(vec3(.006,.003,.004), through, smoothstep(.18, .5, uDive)); deep *= mix(smoothstep(pr*1.02, pr*.55, er), 1., smoothstep(.8, .95, uDive));
      outgoingLight = mix(outgoingLight, deep, hole*near);
      // The window she is looking out of, mirrored in her eye.
      vec2 wq = (vE.xy - vec2(.30, .40))*vec2(.95, 1.15); wq += wq.yx*vec2(.10, -.06); vec2 wa = abs(wq); float pane = smoothstep(.215, .19, max(wa.x, wa.y))*smoothstep(.010, .024, wa.x)*smoothstep(.010, .024, wa.y);
      float low = smoothstep(.13, .02, length((vE.xy - vec2(-.36, -.46))*vec2(1., .8))); float shown = near*(1. - smoothstep(.74, .92, uDive));
      outgoingLight += (vec3(.80,.74,1.)*(.55 + 1.2*(wq.y + .2))*pane*.9 + vec3(1.,.72,.42)*low*.5)*shown;
      #include <opaque_fragment>`);
  };
  return base;
}
export interface EyeUniforms { uDive: { value: number }; uT: { value: number }; uRes: { value: Vector2 }; uNext: { value: Texture | null } }

export function makeGirl() {
  const root = new Group(), look: EyeUniforms = { uDive: { value: 0 }, uT: uSky.uT, uRes: { value: new Vector2(1, 1) }, uNext: { value: null } };
  const skin = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, sheen: 0.5, sheenColor: new Color("#ff8a5c"), sheenRoughness: 0.5 });
  const cloth = new MeshPhysicalMaterial({ color: HOODIE, roughness: 0.85, sheen: 1, sheenColor: new Color("#d9ceff"), sheenRoughness: 0.55 });
  const ink = eyeMaterial(new MeshPhysicalMaterial({ color: "#120809", roughness: 0.35, envMapIntensity: 0.25, specularIntensity: 0.35 }), look), brow = new MeshStandardMaterial({ color: "#23141a", roughness: 0.8 });
  const lip = new MeshStandardMaterial({ color: "#a8404e", roughness: 0.45 }), gold = new MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.22 });

  // Head
  const head = new Group(); root.add(head);
  const hg = sculpt(headSdf, [-0.18, -0.3, -0.19], [0.18, 0.2, 0.19], 0.0062);
  const tone = new Color(SKIN), blush = new Color("#dd6a58");
  paint(hg, (p, c) => { const b = Math.exp(-(((Math.abs(p.x) - 0.078) / 0.028) ** 2 + ((p.y + 0.05) / 0.02) ** 2)) * (p.z > 0 ? 0.5 : 0), n = Math.exp(-((p.x / 0.016) ** 2 + ((p.y + 0.034) / 0.014) ** 2)) * (p.z > 0.12 ? 0.22 : 0); c.copy(tone).lerp(blush, b + n); });
  const face = new Mesh(hg, skin); face.castShadow = face.receiveShadow = true; head.add(face);

  const hairMat = new MeshPhysicalMaterial({ color: HAIR, roughness: 0.4, sheen: 0.6, sheenColor: new Color("#7a5cff"), sheenRoughness: 0.4 });
  const hair = new Mesh(sculpt(hairSdf, [-0.22, -0.52, -0.25], [0.22, 0.23, 0.2], 0.0068), hairMat); hair.receiveShadow = true; head.add(hair);

  // Face details
  const eyes: Group[] = [], lashes: Group[] = [], extras: Mesh[] = [];
  for (const s of [-1, 1]) {
    const x = s * 0.054, y = -0.004, z = drop(headSdf, x, y), e = new Group(); e.position.set(x, y, z - 0.004); e.rotation.y = s * 0.33;
    const ball = new Mesh(new SphereGeometry(1, 96, 64), ink); ball.scale.set(0.0175, 0.0235, 0.0085); e.add(ball);
    const iris = new Mesh(new SphereGeometry(1, 24, 16), new MeshStandardMaterial({ color: "#5a2f1c", roughness: 0.3, emissive: "#3a1708", emissiveIntensity: 0.6 })); iris.scale.set(0.0115, 0.0125, 0.003); iris.position.set(0, -0.006, 0.0062); e.add(iris); extras.push(iris);
    const shine = new MeshBasicMaterial({ color: "#fbf8ff" });
    for (const [a, b, r] of [[0.0055, 0.009, 0.0046], [-0.006, -0.008, 0.0022]]) { const h = new Mesh(new SphereGeometry(r, 12, 10), shine); h.position.set(a, b, 0.0082); h.scale.z = 0.4; e.add(h); extras.push(h); }
    head.add(e); eyes.push(e);
    const pair = new Group();
    const arc = (d: number): [number, number][] => [[x - s * 0.017, y + 0.012 + d], [x - s * 0.006, y + 0.0235 + d * 0.2], [x + s * 0.008, y + 0.0225 + d * 0.2], [x + s * 0.019, y + 0.012 + d], [x + s * 0.0255, y + 0.0145 + d]];
    const up = stroke(arc(0), 0.0027, 0.0045, brow), down = stroke([[x - s * 0.018, y - 0.002], [x - s * 0.007, y - 0.0095], [x + s * 0.007, y - 0.0095], [x + s * 0.018, y - 0.002], [x + s * 0.025, y - 0.0005]], 0.0027, 0.002, brow);
    pair.add(up, down); head.add(pair); lashes.push(pair);
    head.add(stroke([[x - s * 0.021, y + 0.041], [x - s * 0.004, y + 0.0475], [x + s * 0.013, y + 0.0465], [x + s * 0.028, y + 0.037]], 0.0042, 0.0005, brow));
    const hoop = new Mesh(new TorusGeometry(0.025, 0.0019, 10, 40), gold); hoop.position.set(s * 0.147, -0.079, 0.018); hoop.rotation.y = s * 0.75; head.add(hoop);
  }
  const mouth = stroke([[-0.021, -0.071], [-0.011, -0.0775], [0, -0.079], [0.011, -0.0775], [0.021, -0.071]], 0.0031, 0.0006, lip); { mouth.geometry.computeBoundingBox(); const c = mouth.geometry.boundingBox!.getCenter(new Vector3()); mouth.geometry.translate(-c.x, -c.y, -c.z); mouth.position.copy(c); } head.add(mouth);

  // Body
  const body = new Mesh(sculpt(bodySdf, [-0.24, -0.5, -0.2], [0.24, 0.07, 0.17], 0.009), cloth); body.castShadow = body.receiveShadow = true; body.position.y = -0.262; root.add(body);
  for (const s of [-1, 1]) { const c = new CatmullRomCurve3([[0.04, -0.302, 0.095], [0.045, -0.345, 0.128], [0.042, -0.405, 0.137]].map(([x, y, z]) => new Vector3(x * s, y, z))); root.add(new Mesh(new TubeGeometry(c, 12, 0.0038, 8), new MeshStandardMaterial({ color: "#efe9ff", roughness: 0.7 }))); }

  // Mug and the two hands holding it
  const mug = makeMug(); root.add(mug);
  const flat = new MeshPhysicalMaterial({ color: SKIN, roughness: 0.55, sheen: 0.5, sheenColor: new Color("#ff8a5c") });
  const hands = new Mesh(sculpt(handSdf, [-0.11, -0.075, -0.095], [0.11, 0.045, 0.075], 0.0034), flat); hands.castShadow = true; mug.add(hands);

  // Sleeves: tubes re-bent every frame from shoulder to wrist.
  const RINGS = 22, SIDES = 14;
  const arms = [-1, 1].map((s) => {
    const g = new BufferGeometry(), idx: number[] = [];
    g.setAttribute("position", new BufferAttribute(new Float32Array((RINGS + 1) * (SIDES + 1) * 3), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array((RINGS + 1) * (SIDES + 1) * 3), 3));
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) { const a = i * (SIDES + 1) + j, b = a + SIDES + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setIndex(idx); const m = new Mesh(g, new MeshPhysicalMaterial().copy(cloth)); m.material.side = DoubleSide; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m); return { s, g };
  });
  const bend = (s: number, g: BufferGeometry, wrist: Vector3) => {
    const sh = new Vector3(s * 0.15, -0.35, -0.005), A = 0.225, B = 0.215, d = wrist.clone().sub(sh), L = Math.min(d.length(), A + B - 0.002); d.normalize();
    const x = (A * A - B * B + L * L) / (2 * L), h = Math.sqrt(Math.max(0, A * A - x * x)), hint = new Vector3(s * 0.75, -1, -0.15); hint.addScaledVector(d, -hint.dot(d)).normalize();
    const el = sh.clone().addScaledVector(d, x).addScaledVector(hint, h), c = new CatmullRomCurve3([sh, sh.clone().lerp(el, 0.55), el, el.clone().lerp(wrist, 0.5), wrist], false, "centripetal");
    const P = g.getAttribute("position"), N = g.getAttribute("normal"), up = new Vector3(0, 0, 1), n = new Vector3(), b = new Vector3(), v = new Vector3();
    for (let i = 0; i <= RINGS; i++) {
      const u = i / RINGS, o = c.getPointAt(u), t = c.getTangentAt(u); b.crossVectors(t, up).normalize(); n.crossVectors(b, t).normalize();
      let r = 0.064 - 0.024 * u + 0.0035 * Math.sin(u * 34) * Math.sin(u * Math.PI) + (u > 0.8 && u < 0.93 ? 0.005 : 0); if (i === RINGS) r = 0.024;
      for (let j = 0; j <= SIDES; j++) { const a = (j / SIDES) * Math.PI * 2; v.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a)); N.setXYZ(i * (SIDES + 1) + j, v.x, v.y, v.z); P.setXYZ(i * (SIDES + 1) + j, o.x + v.x * r, o.y + v.y * r, o.z + v.z * r); }
    }
    P.needsUpdate = N.needsUpdate = true;
  };
  root.position.set(...HEAD);

  const rest = new Vector3(0, -0.42, 0.265), lips = new Vector3(0, -0.098, 0.204), w = new Vector3();
  function pose(p: Pose) {
    const calm = 1 - Math.min(1, p.dive * 3), breathe = Math.sin(p.t * 1.5) * 0.0025 * calm, s = p.sip;
    head.position.y = breathe; body.scale.set(1 + breathe * 2, 1, 1 + breathe * 5);
    head.rotation.set(0.05 - s * 0.13 + Math.sin(p.t * 0.6) * 0.012 * calm, p.turn * (1 - s) + Math.sin(p.t * 0.37) * 0.03 * (1 - s) * calm, 0.05 * (1 - s) + Math.sin(p.t * 0.45) * 0.015 * calm);
    mug.position.lerpVectors(rest, lips, s); mug.position.z += Math.sin(s * Math.PI) * 0.03; mug.position.y += breathe; mug.rotation.x = -0.62 * s * s;
    mug.updateMatrix();
    for (const a of arms) bend(a.s, a.g, w.set(a.s * 0.079, -0.045, -0.066).applyMatrix4(mug.matrix));
    const blink = Math.max(0, 1 - Math.abs(((p.t + 1.4) % 4.3) - 0.1) / 0.09), shut = Math.max(p.shut, p.dive > 0.02 ? 0 : blink);
    eyes.forEach((e) => { e.scale.y = Math.max(0.02, 1 - shut); e.visible = shut < 0.9; });
    lashes.forEach((l) => { l.children[0].visible = shut < 0.55; l.children[1].visible = shut >= 0.55; });
    look.uDive.value = p.dive; const iris = 1 - Math.min(1, Math.max(0, (p.dive - 0.12) / 0.3)), glint = 1 - Math.min(1, Math.max(0, (p.dive - 0.2) / 0.22));
    extras.forEach((m, i) => { const k = i % 3 ? glint : iris; m.visible = k > 0.01; if (i % 3) m.scale.set(k, k, 0.4 * k); else m.scale.set(0.0115 * k, 0.0125 * k, 0.003 * k); });
  }
  return { root, head, mug, pose, look, /** The eye the camera goes through: surface point and direction, in world space. */ eye(at: Vector3, out: Vector3) { root.updateMatrixWorld(true); eyes[1].localToWorld(at.set(0, 0, 0.0085)); out.set(0, 0, 1).transformDirection(eyes[1].matrixWorld); } };
}
export const disc = (r: number) => new CircleGeometry(r, 48).rotateX(-Math.PI / 2);
