import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Color, DirectionalLight, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh,
  MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Quaternion, Scene,
  ShadowMaterial, Sprite, SpriteMaterial, Vector3,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { makeRenderer, run, trackPointer, type Ctx, type Option } from "./shared";

export type Subject = "android" | "core" | "knot";
export interface ShardScene extends Option {
  show(s: Subject): void;
  /** Main accent, and the second light on the far side. */
  tint(hex: string, second: string): void;
  hit(clientX: number, clientY: number): void;
}
type Vec = [number, number, number];
/** Signed distance, plus how hot the surface glows there (0 to 1). */
type Field = (x: number, y: number, z: number) => [number, number];

const FLOOR = -2.05;
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
const ell = (x: number, y: number, z: number, a: number, b: number, c: number) => {
  const k = Math.hypot(x / a, y / b, z / c), g = Math.hypot(x / a / a, y / b / b, z / c / c);
  return g < 1e-6 ? -Math.min(a, b, c) : (k * (k - 1)) / g;
};

const fields: Record<Subject, { f: Field; box: Vec }> = {
  android: {
    box: [1.5, 2.1, 1.6],
    f: (x, y, z) => {
      const ax = Math.abs(x);
      let d = ell(x, y - 0.55, z + 0.12, 0.98, 1.12, 1.16);
      d = smin(d, ell(x, y + 0.42, z - 0.22, 0.66, 0.78, 0.8), 0.42); // jaw
      d = smin(d, ell(ax - 0.52, y + 0.02, z - 0.62, 0.3, 0.2, 0.3), 0.22); // cheekbones
      d = Math.min(d, Math.max(Math.hypot(x, z + 0.18) - 0.44 - 0.035 * Math.sign(Math.sin(y * 26)), Math.abs(y + 1.45) - 0.55)); // ribbed neck
      const ear = Math.max(Math.hypot(y - 0.3, z + 0.12) - 0.36, Math.abs(ax - 0.98) - 0.14);
      d = Math.min(d, ear);
      let heat = 0;
      const visor = Math.abs(y - 0.36 + ax * 0.1) - 0.13;
      if (z > 0.25 && visor < 0 && ax < 0.84) { d += 0.1; heat = 1; }
      if (z > 0.6 && ax < 0.24 && Math.abs(y + 0.62) < 0.09 && Math.sin(x * 50) > 0) { d += 0.05; heat = 0.75; } // mouth grille
      if (ax > 1.02 && Math.abs(Math.hypot(y - 0.3, z + 0.12) - 0.2) < 0.045) heat = 1;
      if (y > 0.75 && ax < 0.05) d += 0.07; // centre seam
      return [d, heat];
    },
  },
  core: {
    box: [1.9, 1.9, 1.9],
    f: (x, y, z) => {
      const r = Math.hypot(x, y, z);
      const groove = Math.min(Math.abs(y), Math.abs(x * 0.5 + y * 0.866), Math.abs(x * 0.5 - y * 0.866)) < 0.075;
      const shell = r - 1.42 + (groove ? 0.17 : 0);
      const ring = Math.hypot(Math.hypot(x, z) - 1.78, y) - 0.07;
      return ring < shell ? [ring, 0] : [shell, groove ? 1 : 0];
    },
  },
  knot: {
    box: [2.1, 2.0, 1.1],
    f: (() => {
      const pts: Vec[] = [];
      for (let i = 0; i < 220; i++) { const t = (i / 220) * Math.PI * 2, r = 1.12 + 0.5 * Math.cos(3 * t); pts.push([r * Math.cos(2 * t), r * Math.sin(2 * t), 0.62 * Math.sin(3 * t)]); }
      return (x: number, y: number, z: number): [number, number] => {
        let m = 99, at = 0;
        for (let i = 0; i < pts.length; i++) { const p = pts[i], d = (x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2; if (d < m) { m = d; at = i; } }
        const hot = at % 22 < 3;
        return [Math.sqrt(m) - (hot ? 0.24 : 0.32), hot ? 1 : 0];
      };
    })(),
  },
};

interface Cloud {
  home: Float32Array; rot: Float32Array; heat: Float32Array;
  /** Which solid chunk each plate belongs to, and how close it is to a crack (1 = on it). */
  chunk: Uint8Array; crack: Float32Array;
  /** Chunk centres and the direction each one breaks away in. */
  mid: Float32Array; out: Float32Array;
}
const CHUNKS = 44;
/** Scatters n evenly spaced plates over the surface, each lying flat against it. */
function sample(s: Subject, n: number): Cloud {
  const { f, box } = fields[s];
  const home = new Float32Array(n * 3), rot = new Float32Array(n * 4), heat = new Float32Array(n);
  const q = new Quaternion(), spin = new Quaternion(), fwd = new Vector3(0, 0, 1), nv = new Vector3();
  const grid = new Map<number, number[]>(), cell = 0.07;
  const key = (x: number, y: number, z: number) => (Math.floor(x / cell) + 64) * 16384 + (Math.floor(y / cell) + 64) * 128 + Math.floor(z / cell) + 64;
  let count = 0, gap = s === "knot" ? 0.062 : 0.06;
  for (let tries = 0; count < n && tries < n * 14; tries++) {
    if (tries && tries % (n * 2) === 0) gap *= 0.8;
    let x = (Math.random() * 2 - 1) * box[0], y = (Math.random() * 2 - 1) * box[1], z = (Math.random() * 2 - 1) * box[2];
    const e = 0.012; let h = 0, d = 0, gx = 0, gy = 0, gz = 1;
    if (Math.abs(f(x, y, z)[0]) > 0.45) continue;
    for (let i = 0; i < 4; i++) {
      [d, h] = f(x, y, z);
      gx = f(x + e, y, z)[0] - f(x - e, y, z)[0]; gy = f(x, y + e, z)[0] - f(x, y - e, z)[0]; gz = f(x, y, z + e)[0] - f(x, y, z - e)[0];
      const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      x -= gx * d * 0.95; y -= gy * d * 0.95; z -= gz * d * 0.95;
    }
    if (Math.abs(f(x, y, z)[0]) > 0.03) continue;
    let ok = true;
    for (let a = -1; a < 2 && ok; a++) for (let b = -1; b < 2 && ok; b++) for (let c = -1; c < 2 && ok; c++)
      for (const j of grid.get(key(x + a * cell, y + b * cell, z + c * cell)) ?? []) if (Math.hypot(home[j * 3] - x, home[j * 3 + 1] - y, home[j * 3 + 2] - z) < gap) { ok = false; break; }
    if (!ok) continue;
    const k = key(x, y, z); (grid.get(k) ?? grid.set(k, []).get(k)!).push(count);
    home.set([x, y, z], count * 3); heat[count] = h;
    q.setFromUnitVectors(fwd, nv.set(gx, gy, gz)); spin.setFromAxisAngle(fwd, Math.random() * 0.5); q.multiply(spin);
    rot.set([q.x, q.y, q.z, q.w], count * 4); count++;
  }
  for (let i = count; i < n; i++) { // Any left over double up on existing plates.
    const j = Math.floor(Math.random() * count);
    home.copyWithin(i * 3, j * 3, j * 3 + 3); rot.copyWithin(i * 4, j * 4, j * 4 + 4); heat[i] = heat[j];
  }
  // Put plates in bottom-to-top, round-the-axis order, so one shape flows into the next without crossing.
  const order = [...Array(n).keys()].map((i) => ({ i, k: Math.floor((home[i * 3 + 1] + 3) * 7) * 10 + Math.atan2(home[i * 3 + 2], home[i * 3]) })).sort((a, b) => a.k - b.k);
  const h2 = new Float32Array(n * 3), r2 = new Float32Array(n * 4), t2 = new Float32Array(n);
  order.forEach(({ i }, j) => { h2.set(home.subarray(i * 3, i * 3 + 3), j * 3); r2.set(rot.subarray(i * 4, i * 4 + 4), j * 4); t2[j] = heat[i]; });

  // Split the surface into chunks around evenly spread seeds.
  const near = new Float32Array(n).fill(1e9), seeds: number[] = [];
  let far = Math.floor(n * 0.6);
  for (let c = 0; c < CHUNKS; c++) {
    seeds.push(far); let best = -1;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(h2[i * 3] - h2[seeds[c] * 3], h2[i * 3 + 1] - h2[seeds[c] * 3 + 1], h2[i * 3 + 2] - h2[seeds[c] * 3 + 2]);
      near[i] = Math.min(near[i], d); if (near[i] > best) { best = near[i]; far = i; }
    }
  }
  const chunk = new Uint8Array(n), crack = new Float32Array(n), mid = new Float32Array(CHUNKS * 3), out = new Float32Array(CHUNKS * 3), size = new Float32Array(CHUNKS);
  for (let i = 0; i < n; i++) {
    const x = h2[i * 3], y = h2[i * 3 + 1], z = h2[i * 3 + 2];
    const wob = 0.05 * Math.sin(x * 9 + y * 5) + 0.05 * Math.sin(y * 11 - z * 8); // jagged, not straight, cracks
    let a = 1e9, b = 1e9, at = 0;
    for (let c = 0; c < CHUNKS; c++) {
      const q = seeds[c] * 3, d = Math.hypot(h2[q] - x, h2[q + 1] - y, h2[q + 2] - z) + wob * (c % 2 ? 1 : -1);
      if (d < a) { b = a; a = d; at = c; } else if (d < b) b = d;
    }
    chunk[i] = at; crack[i] = Math.max(0, 1 - (b - a) / 0.05); size[at]++;
    mid[at * 3] += x; mid[at * 3 + 1] += y; mid[at * 3 + 2] += z;
  }
  for (let c = 0; c < CHUNKS; c++) {
    const q = c * 3; for (let k = 0; k < 3; k++) mid[q + k] /= size[c] || 1;
    const l = Math.hypot(mid[q], mid[q + 1] * 0.75, mid[q + 2]) || 1;
    out[q] = mid[q] / l; out[q + 1] = (mid[q + 1] * 0.75) / l; out[q + 2] = mid[q + 2] / l;
  }
  return { home: h2, rot: r2, heat: t2, chunk, crack, mid, out };
}

export default function shards({ host, still, say, onSubject }: Ctx & { onSubject(s: Subject): void }): ShardScene {
  const phone = host.clientWidth < 720, N = phone ? 4200 : 8500;
  const renderer = makeRenderer(host, phone ? 1.75 : 2);
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = !phone; renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), cam = new PerspectiveCamera(30, 1, 0.1, 60), root = new Group();
  scene.add(root);
  const pm = new PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.02).texture; scene.environmentIntensity = 0.42;
  const key = new DirectionalLight("#ffffff", 3.4); key.position.set(-4, 6, 5); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
  const accent = new Color("#8b5cff"), second = new Color("#3d7bff");
  const rim = new DirectionalLight(accent, 5); rim.position.set(5, 2.5, -4);
  const rim2 = new DirectionalLight(second, 4.5); rim2.position.set(-5, -1, -3);
  const inner = new PointLight(accent, 9, 9, 1.6);
  scene.add(key, rim, rim2); root.add(inner);
  const floor = new Mesh(new PlaneGeometry(40, 30), new ShadowMaterial({ opacity: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR - 0.03; floor.receiveShadow = true; scene.add(floor);

  // The light at the centre: hidden behind the shell until you break it open.
  const gc = document.createElement("canvas"); gc.width = gc.height = 128;
  const g2 = gc.getContext("2d")!, gr = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,.9)"); gr.addColorStop(0.2, "rgba(255,255,255,.35)"); gr.addColorStop(0.5, "rgba(255,255,255,.07)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128);
  const glowTex = new CanvasTexture(gc);
  const glow = new Sprite(new SpriteMaterial({ map: glowTex, color: accent, blending: AdditiveBlending, transparent: true, depthWrite: false })); root.add(glow);

  const uAccent = { value: accent.clone() };
  const geo = new BoxGeometry(1, 1, 1);
  const heatAttr = new InstancedBufferAttribute(new Float32Array(N), 1); heatAttr.setUsage(DynamicDrawUsage);
  geo.setAttribute("aHeat", heatAttr);
  const mat = new MeshStandardMaterial({ color: "#ffffff", metalness: 0.92, roughness: 0.33 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uAccent = uAccent;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aHeat; varying float vHeat;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHeat=aHeat;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uAccent; varying float vHeat;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uAccent*vHeat*2.2+vec3(1.)*pow(min(vHeat,1.),4.)*.55;");
  };
  const mesh = new InstancedMesh(geo, mat, N);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);

  const cache = new Map<Subject, Cloud>();
  const cloud = (k: Subject) => cache.get(k) ?? cache.set(k, sample(k, N)).get(k)!;
  let subject: Subject = "android", target = cloud(subject);
  const pos = target.home.slice(), rot = target.rot.slice(), hot = new Float32Array(N), size = new Float32Array(N * 3);
  const c = new Color(), plate = phone ? 1.4 : 1;
  for (let i = 0; i < N; i++) {
    const big = 0.066 + Math.random() ** 3 * 0.05;
    size.set([big * (0.8 + Math.random() * 0.7) * plate, big * (0.8 + Math.random() * 0.5) * plate, 0.02 + Math.random() ** 2 * 0.075], i * 3);
    c.setHSL(0.7, 0.1, 0.1 + Math.random() ** 2.2 * 0.42); mesh.setColorAt(i, c);
  }

  // Each chunk moves as one solid piece: an offset and a turn about its own centre.
  const parts = Array.from({ length: CHUNKS }, (_, i) => ({
    off: new Vector3(), vel: new Vector3(), turn: new Quaternion(), spin: new Vector3(), hold: 0, away: false, flash: 0,
    axis: new Vector3(Math.sin(i * 7.1), Math.cos(i * 4.3), Math.sin(i * 2.7 + 1)).normalize(), reach: 0.72 + ((i * 0.618) % 1) * 0.4,
  }));
  const still0 = new Quaternion(), dq = new Quaternion(), v = new Vector3(), pq = new Quaternion();

  // The break: charge (cracks light up), hang (chunks drift in slow motion), weave (plates spiral into the next shape).
  type Phase = "idle" | "charge" | "hang" | "weave";
  const CHARGE = 0.5, HANG = 1.45, WAVE = 1.15, FLIGHT = 0.75;
  let phase: Phase = "idle", t = 0, next: Subject = subject, reach = 1, clock = 0, pulse = 0, charge = 0;
  const fromPos = new Float32Array(N * 3), fromRot = new Float32Array(N * 4), landed = new Uint8Array(N);

  function pose(squeeze: number) {
    const { home, rot: hr, chunk, mid } = target;
    for (let i = 0; i < N; i++) {
      const a = i * 3, b = i * 4, k = chunk[i], p = parts[k], m = k * 3;
      v.set(home[a] - mid[m], home[a + 1] - mid[m + 1], home[a + 2] - mid[m + 2]).applyQuaternion(p.turn);
      pos[a] = (v.x + mid[m]) * squeeze + p.off.x; pos[a + 1] = (v.y + mid[m + 1]) * squeeze + p.off.y; pos[a + 2] = (v.z + mid[m + 2]) * squeeze + p.off.z;
      pq.set(hr[b], hr[b + 1], hr[b + 2], hr[b + 3]).premultiply(p.turn);
      rot[b] = pq.x; rot[b + 1] = pq.y; rot[b + 2] = pq.z; rot[b + 3] = pq.w;
    }
  }
  function startWeave() {
    fromPos.set(pos); fromRot.set(rot); landed.fill(0);
    subject = next; target = cloud(next); onSubject(next);
    for (const p of parts) { p.off.set(0, 0, 0); p.vel.set(0, 0, 0); p.turn.identity(); p.spin.set(0, 0, 0); p.hold = 0; p.away = false; p.flash = 0; }
    phase = "weave"; t = 0;
  }
  function weave() {
    const { home, rot: hr } = target;
    for (let i = 0; i < N; i++) {
      const a = i * 3, b = i * 4, raw = Math.min(1, Math.max(0, (t - (i / N) * WAVE) / FLIGHT));
      const e = raw < 0.5 ? 4 * raw ** 3 : 1 - (-2 * raw + 2) ** 3 / 2, arc = Math.sin(Math.PI * e);
      const a0 = Math.atan2(fromPos[a + 2], fromPos[a]), a1 = Math.atan2(home[a + 2], home[a]);
      let da = a1 - a0; da -= Math.round(da / (Math.PI * 2)) * Math.PI * 2;
      // Everything turns the same way round, which is what makes it read as one motion.
      const ang = a0 + da * e + (1 - Math.cos(Math.PI * 2 * e)) * 0.42;
      const r0 = Math.hypot(fromPos[a], fromPos[a + 2]), r1 = Math.hypot(home[a], home[a + 2]), rad = r0 + (r1 - r0) * e + arc * 0.22;
      pos[a] = Math.cos(ang) * rad; pos[a + 2] = Math.sin(ang) * rad; pos[a + 1] = fromPos[a + 1] + (home[a + 1] - fromPos[a + 1]) * e;
      const s = fromRot[b] * hr[b] + fromRot[b + 1] * hr[b + 1] + fromRot[b + 2] * hr[b + 2] + fromRot[b + 3] * hr[b + 3] < 0 ? -1 : 1;
      let l = 0; for (let j = 0; j < 4; j++) { rot[b + j] = fromRot[b + j] * s * (1 - e) + hr[b + j] * e; l += rot[b + j] ** 2; }
      l = 1 / Math.sqrt(l || 1); for (let j = 0; j < 4; j++) rot[b + j] *= l;
      if (raw > 0.93 && !landed[i]) { landed[i] = 1; hot[i] = 0.55 + ((i * 0.618) % 1) * 0.5; }
    }
    if (t > WAVE + FLIGHT) { phase = "idle"; t = 0; pos.set(home); rot.set(hr); pulse = 0.55; }
  }

  const ptr = trackPointer(host), inv = new Matrix4(), ro = new Vector3(), rd = new Vector3(), prev = new Vector3(), cur = new Vector3(), sweep = new Vector3();
  const rayAt = (nx: number, ny: number) => {
    root.updateMatrixWorld(); inv.copy(root.matrixWorld).invert();
    ro.copy(cam.position).applyMatrix4(inv); rd.set(nx, ny, 0.5).unproject(cam).applyMatrix4(inv).sub(ro).normalize();
  };
  /** Pops one chunk out along its own direction. */
  function knock(k: number, power: number, push?: Vector3) {
    const p = parts[k], m = k * 3;
    p.vel.set(target.out[m], target.out[m + 1], target.out[m + 2]).multiplyScalar(power);
    if (push) p.vel.addScaledVector(push, 0.22);
    p.spin.copy(p.axis).multiplyScalar(power * 0.34); p.hold = 0.55; p.away = true; p.flash = 1;
  }
  function loose(dt: number) {
    if (ptr.state.inside && sweep.length() > 2.2) {
      const { mid, out } = target;
      for (let k = 0; k < CHUNKS; k++) {
        const m = k * 3; if (parts[k].away) continue;
        if (out[m] * rd.x + out[m + 1] * rd.y + out[m + 2] * rd.z > 0.05) continue; // far side
        const ox = mid[m] - ro.x, oy = mid[m + 1] - ro.y, oz = mid[m + 2] - ro.z, al = ox * rd.x + oy * rd.y + oz * rd.z;
        if (ox * ox + oy * oy + oz * oz - al * al < 0.15) knock(k, 2.6 + Math.min(sweep.length(), 10) * 0.18, sweep);
      }
    }
    for (const p of parts) {
      if (!p.away) continue;
      p.hold -= dt;
      if (p.hold > 0) { p.vel.multiplyScalar(Math.exp(-dt * 3.6)); p.spin.multiplyScalar(Math.exp(-dt * 1.6)); }
      else {
        p.vel.addScaledVector(p.off, -95 * dt).multiplyScalar(Math.exp(-dt * 15)); p.spin.multiplyScalar(Math.exp(-dt * 9));
        p.turn.slerp(still0, 1 - Math.exp(-dt * 8));
        if (p.off.length() < 0.012) { p.off.set(0, 0, 0); p.vel.set(0, 0, 0); p.spin.set(0, 0, 0); p.turn.identity(); p.away = false; p.flash = 0.9; }
      }
      p.off.addScaledVector(p.vel, dt);
      const w = p.spin.length() * dt; if (w > 1e-5) p.turn.premultiply(dq.setFromAxisAngle(v.copy(p.spin).normalize(), w));
    }
  }
  function step(dt: number) {
    t += dt; charge *= Math.exp(-dt * 2.4);
    if (phase === "idle") { loose(dt); pose(1); }
    else if (phase === "charge") {
      const e = Math.min(1, t / CHARGE); charge = e * e;
      for (const p of parts) { p.off.multiplyScalar(Math.exp(-dt * 12)); p.turn.slerp(still0, 1 - Math.exp(-dt * 12)); }
      pose(1 - 0.055 * e * e);
      if (e >= 1) { phase = "hang"; t = 0; pulse = 1; charge = 1.2; }
    } else if (phase === "hang") {
      // Fast off the mark, then almost stopped: the slow-motion beat.
      const spread = (1 - Math.exp(-t * 7.5)) * 0.88 + t * 0.09;
      parts.forEach((p, k) => {
        const m = k * 3; p.off.set(target.out[m], target.out[m + 1], target.out[m + 2]).multiplyScalar(spread * p.reach * reach);
        p.turn.setFromAxisAngle(p.axis, spread * 0.42 + t * 0.06); p.away = false;
      });
      pose(1);
      if (t > HANG * (reach < 1 ? 0.3 : 1)) startWeave();
    } else weave();
    for (let i = 0; i < N; i++) hot[i] *= Math.exp(-dt * (phase === "weave" ? 6.5 : 3.1));
    for (const p of parts) p.flash *= Math.exp(-dt * 2.6);
  }
  function write() {
    const m = mesh.instanceMatrix.array as Float32Array, ha = heatAttr.array as Float32Array, beat = 0.8 + 0.2 * Math.sin(clock * 2.1);
    const { chunk, crack, heat } = target, woven = phase === "weave";
    for (let i = 0; i < N; i++) {
      const a = i * 3, b = i * 4, o = i * 16, x = rot[b], y = rot[b + 1], z = rot[b + 2], w = rot[b + 3], sx = size[a], sy = size[a + 1], sz = size[a + 2];
      m[o] = (1 - 2 * (y * y + z * z)) * sx; m[o + 1] = 2 * (x * y + w * z) * sx; m[o + 2] = 2 * (x * z - w * y) * sx;
      m[o + 4] = 2 * (x * y - w * z) * sy; m[o + 5] = (1 - 2 * (x * x + z * z)) * sy; m[o + 6] = 2 * (y * z + w * x) * sy;
      m[o + 8] = 2 * (x * z + w * y) * sz; m[o + 9] = 2 * (y * z - w * x) * sz; m[o + 10] = (1 - 2 * (x * x + y * y)) * sz;
      m[o + 12] = pos[a]; m[o + 13] = pos[a + 1]; m[o + 14] = pos[a + 2]; m[o + 15] = 1;
      const edge = woven ? 0 : crack[i] * Math.max(charge, parts[chunk[i]].flash);
      ha[i] = Math.max(hot[i], edge, woven && !landed[i] ? 0 : heat[i] * beat);
    }
    mesh.instanceMatrix.needsUpdate = true; heatAttr.needsUpdate = true;
  }

  const stop = run(renderer, host, still, (w, h) => {
    cam.aspect = w / h;
    const dist = Math.max(12.6, 8.6 / cam.aspect);
    cam.position.set(0, 0.35, dist); cam.lookAt(0, phone ? -dist * 0.075 : -dist * 0.062, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }, (dt) => {
    clock += dt;
    const { p, inside } = ptr.state, k = still ? 1 : 1 - Math.exp(-dt * 2.6);
    const ry = inside && !phone ? p.x * 0.6 : Math.sin(clock * 0.45) * 0.5, rx = inside && !phone ? -p.y * 0.16 : 0;
    root.rotation.y += ((still ? -0.45 : ry) - root.rotation.y) * k; root.rotation.x += (rx - root.rotation.x) * k;
    if (dt > 0) {
      rayAt(p.x, p.y); cur.copy(rd).multiplyScalar(ro.length()).add(ro);
      if (inside && prev.lengthSq() > 0) sweep.subVectors(cur, prev).divideScalar(dt).clampLength(0, 14); else sweep.set(0, 0, 0);
      prev.copy(cur); step(dt);
    }
    write();
    pulse *= Math.exp(-dt * (phase === "hang" ? 0.9 : 2.2));
    inner.intensity = 8 + charge * 16 + pulse * 75;
    glow.scale.setScalar(2.4 + charge * 1.2 + pulse * 5.5); glow.material.opacity = 0.8;
    renderer.render(scene, cam);
  });

  const order: Subject[] = ["android", "core", "knot"];
  const lines: Record<Subject, string> = { core: "Fixed. It came back different.", knot: "Refactored it. Nobody understands it now.", android: "Rolled back. All good." };
  const settle = (s: Subject) => { subject = next = s; target = cloud(s); onSubject(s); pos.set(target.home); rot.set(target.rot); write(); renderer.render(scene, cam); };
  if (!still) { // Assemble on arrival.
    for (let i = 0; i < N; i++) { pos[i * 3] *= 2.6; pos[i * 3 + 1] = pos[i * 3 + 1] * 1.5 - 0.4; pos[i * 3 + 2] *= 2.6; }
    startWeave();
  }
  return {
    poke() {
      if (phase !== "idle") return;
      const to = order[(order.indexOf(subject) + 1) % order.length];
      say(lines[to]);
      if (still) return settle(to);
      next = to; reach = 1; phase = "charge"; t = 0; setTimeout(() => cloud(to), 60);
    },
    show(s) {
      if (phase !== "idle" || s === subject) return;
      if (still) return settle(s);
      say(""); next = s; reach = 0.35; cloud(s); phase = "charge"; t = CHARGE * 0.6;
    },
    hit(x, y) {
      if (still || phase !== "idle") return;
      const r = host.getBoundingClientRect(); rayAt(((x - r.left) / r.width) * 2 - 1, -(((y - r.top) / r.height) * 2 - 1));
      let best = -1, near = 1e9;
      for (let i = 0; i < N; i++) { const a = i * 3, ox = pos[a] - ro.x, oy = pos[a + 1] - ro.y, oz = pos[a + 2] - ro.z, al = ox * rd.x + oy * rd.y + oz * rd.z; if (al < near && ox * ox + oy * oy + oz * oz - al * al < 0.012) { near = al; best = i; } }
      if (best < 0) return;
      const k0 = target.chunk[best] * 3, { mid } = target; pulse = Math.max(pulse, 0.4);
      for (let k = 0; k < CHUNKS; k++) { // the chunk you hit goes furthest, its neighbours follow
        const d = Math.hypot(mid[k * 3] - mid[k0], mid[k * 3 + 1] - mid[k0 + 1], mid[k * 3 + 2] - mid[k0 + 2]);
        if (d < 0.75) knock(k, 5 - d * 4);
      }
    },
    tint(hex, hex2) {
      accent.set(hex); second.set(hex2); rim.color.copy(accent); inner.color.copy(accent); rim2.color.copy(second);
      glow.material.color.copy(accent); uAccent.value.copy(accent); if (still) renderer.render(scene, cam);
    },
    destroy() { ptr.stop(); stop(); pm.dispose(); geo.dispose(); mat.dispose(); mesh.dispose(); glowTex.dispose(); },
  };
}
