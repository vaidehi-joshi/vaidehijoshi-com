import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Color, DirectionalLight, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, 
  MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Quaternion, Scene,
  ShadowMaterial, Sprite, SpriteMaterial, Vector3,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { makeRenderer, run, trackPointer, type Ctx, type Option } from "./shared";

export type Mode = "full" | "partial";
export type Subject = "android" | "core" | "knot";
export interface ShardScene extends Option {
  /** "full" shatters everything; "partial" breaks one area open and leaves the rest standing. */
  mode(m: Mode): void;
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

interface Cloud { home: Float32Array; rot: Float32Array; heat: Float32Array }
/** Scatters n evenly spaced plates over the surface, each lying flat against it. */
function sample(s: Subject, n: number): Cloud {
  const { f, box } = fields[s];
  const home = new Float32Array(n * 3), rot = new Float32Array(n * 4), heat = new Float32Array(n);
  const q = new Quaternion(), spin = new Quaternion(), fwd = new Vector3(0, 0, 1), nv = new Vector3();
  const grid = new Map<number, number[]>(), cell = 0.15, wide = Math.sqrt(8500 / n);
  const key = (x: number, y: number, z: number) => (Math.floor(x / cell) + 64) * 16384 + (Math.floor(y / cell) + 64) * 128 + Math.floor(z / cell) + 64;
  let count = 0, gap = 0.061 * wide;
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
  return { home, rot, heat };
}

export default function shards({ host, still, say, onSubject }: Ctx & { onSubject(s: Subject): void }): ShardScene {
  const phone = host.clientWidth < 720, N = phone ? 1900 : 2800;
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
  const cloud = (s: Subject) => cache.get(s) ?? cache.set(s, sample(s, N)).get(s)!;
  let subject: Subject = "android", target = cloud(subject);
  const pos = target.home.slice(), vel = new Float32Array(N * 3), rot = target.rot.slice(), spin = new Float32Array(N * 3);
  const loose = new Float32Array(N), hot = new Float32Array(N), glowy = new Float32Array(N).map(() => Math.random() ** 2.5 * 1.3), size = new Float32Array(N * 3);
  const c = new Color();
  const plate = Math.sqrt(8500 / N) * 1.04;
  for (let i = 0; i < N; i++) {
    const big = 0.066 + Math.random() ** 3 * 0.05;
    size.set([big * (0.8 + Math.random() * 0.7) * plate, big * (0.8 + Math.random() * 0.5) * plate, 0.04 + Math.random() ** 2 * 0.1], i * 3);
    c.setHSL(0.7, 0.1, 0.1 + Math.random() ** 2.2 * 0.42); mesh.setColorAt(i, c);
  }

  const ptr = trackPointer(host), inv = new Matrix4(), ro = new Vector3(), rd = new Vector3(), prev = new Vector3(), cur = new Vector3(), sweep = new Vector3();
  let moved = false, pulse = 0, clock = 0, mode: Mode = "full", spot = 0, queued: Subject | null = null, queuedAt = 0;
  const rayAt = (nx: number, ny: number) => {
    root.updateMatrixWorld(); inv.copy(root.matrixWorld).invert();
    ro.copy(cam.position).applyMatrix4(inv);
    rd.set(nx, ny, 0.5).unproject(cam).applyMatrix4(inv).sub(ro).normalize();
  };
  /** Throws everything near a point outward. */
  function blast(px: number, py: number, pz: number, radius: number, power: number, hold: number) {
    for (let i = 0; i < N; i++) {
      const a = i * 3, dx = pos[a] - px, dy = pos[a + 1] - py, dz = pos[a + 2] - pz, d = Math.hypot(dx, dy, dz) || 0.01;
      if (d > radius) continue;
      const f = power * (1 - (d / radius) * 0.65) * (0.35 + Math.random() * 1.15);
      vel[a] += (dx / d) * f; vel[a + 1] += (dy / d) * f + f * 0.22; vel[a + 2] += (dz / d) * f;
      for (let k = 0; k < 3; k++) spin[a + k] += (Math.random() - 0.5) * f * 5;
      loose[i] = Math.max(loose[i], hold * (0.6 + Math.random() * 0.8)); hot[i] = 1;
    }
    pulse = 1;
  }

  function step(dt: number) {
    const { home, rot: hr } = target;
    const speed = sweep.length(), floorY = FLOOR;
    // root only turns, never moves, so the floor test needs just the vertical part of its rotation.
    const e = root.matrixWorld.elements, ux = e[1], uy = e[5], uz = e[9];
    const g = 9.5;
    for (let i = 0; i < N; i++) {
      const a = i * 3, b = i * 4;
      if (moved) { // the cursor is a solid ball pushed through the scene
        const ox = pos[a] - ro.x, oy = pos[a + 1] - ro.y, oz = pos[a + 2] - ro.z, along = ox * rd.x + oy * rd.y + oz * rd.z;
        const qx = ox - rd.x * along, qy = oy - rd.y * along, qz = oz - rd.z * along, d2 = qx * qx + qy * qy + qz * qz;
        const front = along - ro.length() < 0.25;
        if (d2 < 0.16 && speed > 0.35 && front) {
          const d = Math.sqrt(d2) || 0.01, f = (1 - d / 0.4) * Math.min(speed, 9);
          vel[a] += (qx / d) * f * 0.35 + sweep.x * 0.2 * (0.3 + Math.random()); vel[a + 1] += (qy / d) * f * 0.35 + sweep.y * 0.2 * (0.3 + Math.random());
          vel[a + 2] += (qz / d) * f * 0.35 + sweep.z * 0.2 - rd.z * f * 0.25 * Math.random();
          for (let k = 0; k < 3; k++) spin[a + k] += (Math.random() - 0.5) * f * 3;
          loose[i] = Math.max(loose[i], 0.7 + Math.random() * 1.1); hot[i] = Math.min(1, hot[i] + 0.55);
        }
      }
      if (loose[i] > 0) {
        loose[i] -= dt;
        vel[a] -= ux * g * dt; vel[a + 1] -= uy * g * dt; vel[a + 2] -= uz * g * dt;
        const drag = Math.exp(-dt * 0.55); vel[a] *= drag; vel[a + 1] *= drag; vel[a + 2] *= drag;
        const h = pos[a] * ux + pos[a + 1] * uy + pos[a + 2] * uz;
        const vn = vel[a] * ux + vel[a + 1] * uy + vel[a + 2] * uz;
        if (h < floorY && vn < 0) {
          const j = -vn * 1.42; vel[a] = (vel[a] + ux * j) * 0.72; vel[a + 1] = (vel[a + 1] + uy * j) * 0.72; vel[a + 2] = (vel[a + 2] + uz * j) * 0.72;
          const lift = floorY - h; pos[a] += ux * lift; pos[a + 1] += uy * lift; pos[a + 2] += uz * lift;
          spin[a] *= 0.6; spin[a + 1] *= 0.6; spin[a + 2] *= 0.6;
        }
      } else { // magnet: pull back into place
        const k = 34, damp = Math.exp(-dt * 7.5);
        const hx = home[a] - pos[a], hy = home[a + 1] - pos[a + 1], hz = home[a + 2] - pos[a + 2];
        vel[a] = (vel[a] + hx * k * dt) * damp; vel[a + 1] = (vel[a + 1] + hy * k * dt) * damp; vel[a + 2] = (vel[a + 2] + hz * k * dt) * damp;
        const sd = Math.exp(-dt * 6); spin[a] *= sd; spin[a + 1] *= sd; spin[a + 2] *= sd;
        const s = rot[b] * hr[b] + rot[b + 1] * hr[b + 1] + rot[b + 2] * hr[b + 2] + rot[b + 3] * hr[b + 3] < 0 ? -1 : 1, t = 1 - Math.exp(-dt * 5);
        for (let j = 0; j < 4; j++) rot[b + j] += (hr[b + j] * s - rot[b + j]) * t;
      }
      pos[a] += vel[a] * dt; pos[a + 1] += vel[a + 1] * dt; pos[a + 2] += vel[a + 2] * dt;
      const wx = spin[a] * dt * 0.5, wy = spin[a + 1] * dt * 0.5, wz = spin[a + 2] * dt * 0.5;
      const x = rot[b], y = rot[b + 1], z = rot[b + 2], w = rot[b + 3];
      rot[b] = x + wx * w + wy * z - wz * y; rot[b + 1] = y + wy * w + wz * x - wx * z; rot[b + 2] = z + wz * w + wx * y - wy * x; rot[b + 3] = w - wx * x - wy * y - wz * z;
      const l = 1 / (Math.hypot(rot[b], rot[b + 1], rot[b + 2], rot[b + 3]) || 1); rot[b] *= l; rot[b + 1] *= l; rot[b + 2] *= l; rot[b + 3] *= l;
      hot[i] *= Math.exp(-dt * 1.15);
    }
  }
  function write() {
    const m = mesh.instanceMatrix.array as Float32Array, ha = heatAttr.array as Float32Array, beat = 0.78 + 0.22 * Math.sin(clock * 2.1);
    for (let i = 0; i < N; i++) {
      const a = i * 3, b = i * 4, o = i * 16, x = rot[b], y = rot[b + 1], z = rot[b + 2], w = rot[b + 3], sx = size[a], sy = size[a + 1], sz = size[a + 2];
      m[o] = (1 - 2 * (y * y + z * z)) * sx; m[o + 1] = 2 * (x * y + w * z) * sx; m[o + 2] = 2 * (x * z - w * y) * sx;
      m[o + 4] = 2 * (x * y - w * z) * sy; m[o + 5] = (1 - 2 * (x * x + z * z)) * sy; m[o + 6] = 2 * (y * z + w * x) * sy;
      m[o + 8] = 2 * (x * z + w * y) * sz; m[o + 9] = 2 * (y * z - w * x) * sz; m[o + 10] = (1 - 2 * (x * x + y * y)) * sz;
      m[o + 12] = pos[a]; m[o + 13] = pos[a + 1]; m[o + 14] = pos[a + 2]; m[o + 15] = 1;
      ha[i] = Math.max(hot[i] * hot[i] * hot[i] * glowy[i], target.heat[i] * beat);
    }
    mesh.instanceMatrix.needsUpdate = true; heatAttr.needsUpdate = true;
  }

  const setSubject = (s: Subject) => { subject = s; target = cloud(s); onSubject(s); };
  const stop = run(renderer, host, still, (w, h) => {
    cam.aspect = w / h;
    const dist = Math.max(12.6, 8.6 / cam.aspect);
    cam.position.set(0, 0.35, dist); cam.lookAt(0, phone ? -dist * 0.075 : -dist * 0.062, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }, (dt) => {
    clock += dt;
    const { p, inside } = ptr.state, k = still ? 1 : 1 - Math.exp(-dt * 2.6);
    const ry = inside && !phone ? p.x * 0.6 : Math.sin(clock * 0.45) * 0.5, rx = inside && !phone ? -p.y * 0.16 : 0;
    root.rotation.y += ((still ? -0.45 : ry) - root.rotation.y) * k; root.rotation.x += (rx - root.rotation.x) * k;
    if (subject !== "android" && !still) root.rotation.z += (Math.sin(clock * 0.3) * 0.12 - root.rotation.z) * k; else root.rotation.z *= 1 - k;
    if (dt > 0) {
      moved = inside; rayAt(p.x, p.y);
      const t = ro.length(); cur.copy(rd).multiplyScalar(t).add(ro);
      if (inside && prev.lengthSq() > 0) sweep.subVectors(cur, prev).divideScalar(dt).clampLength(0, 14); else sweep.set(0, 0, 0);
      prev.copy(cur);
      if (queued && clock > queuedAt) { setSubject(queued); queued = null; }
      step(dt);
    }
    write();
    pulse *= Math.exp(-dt * 1.7);
    inner.intensity = 8 + pulse * 60;
    glow.scale.setScalar(2.4 + pulse * 7); glow.material.opacity = 0.85;
    renderer.render(scene, cam);
  });

  const order: Subject[] = ["android", "core", "knot"];
  const lines: Record<Subject, string> = { core: "Fixed. It came back different.", knot: "Refactored it. Nobody understands it now.", android: "Rolled back. All good." };
  const settle = () => { pos.set(target.home); rot.set(target.rot); write(); renderer.render(scene, cam); };
  // Partial breaks move around the head: brow, jaw, then the other side.
  const spots: { at: Vec; line: string }[] = [
    { at: [0.72, 0.72, 0.72], line: "Just a scratch." },
    { at: [-0.62, -0.25, 0.85], line: "It still works. Don't touch it." },
    { at: [-0.5, 1.15, 0.55], line: "Known issue." },
  ];
  return {
    poke() {
      if (mode === "partial") {
        const { at, line } = spots[spot++ % spots.length];
        say(line);
        if (!still) blast(at[0] * 0.75, at[1] * 0.75, at[2] * 0.75, 0.98, 5.2, 1.7);
        return;
      }
      const next = order[(order.indexOf(queued ?? subject) + 1) % order.length];
      say(lines[next]);
      if (still) { setSubject(next); settle(); return; }
      blast(0, -0.1, -0.2, 4, 6.4, 1.5); queued = next; queuedAt = clock + 0.9;
      setTimeout(() => cloud(next), 0);
    },
    mode(m) {
      mode = m; say(""); spot = 0;
      if (subject === "android" && !queued) return;
      queued = null; setSubject("android"); if (still) settle();
    },
    hit(x, y) {
      if (still) return;
      const r = host.getBoundingClientRect(); rayAt(((x - r.left) / r.width) * 2 - 1, -(((y - r.top) / r.height) * 2 - 1));
      let best = -1, near = 1e9; // first shard along the ray
      for (let i = 0; i < N; i++) { const a = i * 3, ox = pos[a] - ro.x, oy = pos[a + 1] - ro.y, oz = pos[a + 2] - ro.z, al = ox * rd.x + oy * rd.y + oz * rd.z; if (al < near && ox * ox + oy * oy + oz * oz - al * al < 0.012) { near = al; best = i; } }
      if (best >= 0) blast(pos[best * 3] + rd.x * 0.25, pos[best * 3 + 1] + rd.y * 0.25, pos[best * 3 + 2] + rd.z * 0.25, mode === "partial" ? 0.75 : 1.1, 5.5, 1.1);
    },
    tint(hex, hex2) {
      accent.set(hex); second.set(hex2);
      rim.color.copy(accent); inner.color.copy(accent); rim2.color.copy(second); glow.material.color.copy(accent); uAccent.value.copy(accent);
      if (still) renderer.render(scene, cam);
    },
    destroy() { ptr.stop(); stop(); pm.dispose(); geo.dispose(); mat.dispose(); mesh.dispose(); glowTex.dispose(); },
  };
}
