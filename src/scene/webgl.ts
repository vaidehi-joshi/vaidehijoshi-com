import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, LineSegments, Mesh,
  PerspectiveCamera, Points, Raycaster, RingGeometry, Scene, ShaderMaterial, SphereGeometry, Sprite,
  SpriteMaterial, Vector2, Vector3, WebGLRenderer, MeshBasicMaterial,
} from "three";
import { cameraDistance, edges, FOV, nodeById, nodes, seeded, strand, TALL_QUERY, type Layout } from "./graph";

export interface Hop {
  edge: number;
  reversed: boolean;
  /** 0 to 1 along the edge. */
  progress: number;
}
export interface RunState {
  active: string | null;
  hop: Hop | null;
}
export interface SceneHandle {
  /** Draw one frame now. Needed when motion is reduced and nothing loops. */
  draw(): void;
  destroy(): void;
}
interface Options {
  stage: HTMLElement;
  labels: Map<string, HTMLElement>;
  state: RunState;
  still: boolean;
}

const ACCENT = new Color("#ff3d8b");
const PALE = new Color("#f3dfe9");
// The custom shaders write display values directly, so they need sRGB numbers.
const ACCENT_RAW = ACCENT.clone().convertLinearToSRGB();
const PALE_RAW = PALE.clone().convertLinearToSRGB();
const SEGMENTS = 44;

const strandVertex = /* glsl */ `
  attribute float t; attribute float edge; attribute float rnd; attribute vec3 side;
  uniform float uTime; uniform float uHead[${edges.length}]; uniform float uDir[${edges.length}];
  varying float vHot; varying float vCool; varying float vBase;
  void main() {
    int e = int(edge + 0.5);
    float swell = sin(3.14159 * t);
    vec3 p = position + side * swell * 0.07 * sin(uTime * (0.5 + rnd * 0.6) + rnd * 40.0 + t * 5.0);
    float d = (uHead[e] - t) * uDir[e] - rnd * 0.07;
    vHot = uHead[e] < -5.0 ? 0.0 : (d < 0.0 ? exp(-pow(d * 26.0, 2.0)) : exp(-d * 5.5));
    float a = fract(uTime * (0.05 + 0.05 * rnd) + rnd * 13.7 + edge * 0.37);
    vCool = exp(-pow((a * 1.4 - 0.2 - t) * 15.0, 2.0)) * step(0.55, fract(rnd * 7.3));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vBase = (0.35 + 0.65 * fract(rnd * 3.1)) * smoothstep(-22.0, -9.0, mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const strandFragment = /* glsl */ `
  uniform vec3 uAccent; uniform vec3 uPale;
  varying float vHot; varying float vCool; varying float vBase;
  void main() {
    vec3 c = vec3(0.72, 0.36, 0.56) * 0.34 * vBase + uPale * vCool * 0.8 + uAccent * vHot * 0.95 + vec3(1.0) * pow(vHot, 4.0) * 0.3;
    gl_FragColor = vec4(c, 1.0);
  }`;
const orbVertex = /* glsl */ `
  varying vec3 vN; varying vec3 vV; varying vec3 vP;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position;
    gl_Position = projectionMatrix * mv;
  }`;
const orbFragment = /* glsl */ `
  uniform float uTime; uniform float uEnergy; uniform float uSeed; uniform vec3 uAccent; uniform vec3 uPale;
  varying vec3 vN; varying vec3 vV; varying vec3 vP;
  float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  void main() {
    float facing = max(dot(normalize(vN), normalize(vV)), 0.0);
    float rim = pow(1.0 - facing, 2.4);
    vec3 q = normalize(vP) * 1.7 + uSeed;
    q += 0.9 * vec3(noise(q + uTime * 0.14), noise(q + 5.2), noise(q + 9.1 - uTime * 0.1));
    float vein = pow(1.0 - abs(2.0 * noise(q * 1.5) - 1.0), 7.0);
    float key = pow(max(dot(normalize(vN), normalize(vec3(-0.5, 0.75, 0.55))), 0.0), 22.0);
    vec3 c = vec3(0.055, 0.032, 0.066);
    c += mix(uPale, uAccent, 0.35) * (vein * 0.42 + rim * 0.62) + uPale * key * 0.5;
    c = mix(c, uAccent * (0.30 + rim * 0.9 + vein * 1.1) + vec3(1.0, 0.82, 0.9) * (key * 0.7 + pow(vein, 3.0) * 0.6), uEnergy);
    gl_FragColor = vec4(c, 1.0);
  }`;
const dustVertex = /* glsl */ `
  attribute float rnd; uniform float uTime; uniform float uDpr; varying float vA;
  void main() {
    vec3 p = position; p.y += sin(uTime * 0.12 + rnd * 30.0) * 0.25;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vA = 0.12 + 0.35 * fract(rnd * 9.7);
    gl_PointSize = uDpr * (1.0 + 2.2 * pow(rnd, 6.0)) * 11.0 / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const dustFragment = /* glsl */ `
  uniform vec3 uPale; varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    gl_FragColor = vec4(uPale * smoothstep(0.5, 0.1, d) * vA, 1.0);
  }`;

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,.75)");
  r.addColorStop(0.25, "rgba(255,255,255,.26)");
  r.addColorStop(0.55, "rgba(255,255,255,.06)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

export function createScene({ stage, labels, state, still }: Options): SceneHandle {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  const small = matchMedia("(max-width: 720px)");
  const tall = matchMedia(TALL_QUERY);
  const dpr = Math.min(devicePixelRatio, small.matches ? 1.75 : 2);
  renderer.setPixelRatio(dpr);
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.append(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  const root = new Group();
  scene.add(root);

  const time = { value: 11 };
  const shared = { uTime: time, uAccent: { value: ACCENT_RAW }, uPale: { value: PALE_RAW } };
  const heads = new Float32Array(edges.length).fill(-10);
  const dirs = new Float32Array(edges.length).fill(1);
  const additive = { blending: AdditiveBlending, transparent: true, depthWrite: false };

  const strands = new LineSegments(
    new BufferGeometry(),
    new ShaderMaterial({
      ...additive, vertexShader: strandVertex, fragmentShader: strandFragment,
      uniforms: { ...shared, uHead: { value: heads }, uDir: { value: dirs } },
    }),
  );
  strands.frustumCulled = false;
  root.add(strands);

  const glow = glowTexture();
  const sphere = new SphereGeometry(1, 48, 32);
  const ring = new RingGeometry(0.985, 1, 96);
  const orbs = nodes.filter((n) => n.radius > 0).map((node, i) => {
    const energy = { value: 0 };
    const mesh = new Mesh(sphere, new ShaderMaterial({
      vertexShader: orbVertex, fragmentShader: orbFragment,
      uniforms: { ...shared, uEnergy: energy, uSeed: { value: i * 4.3 } },
    }));
    mesh.scale.setScalar(node.radius);
    const halo = new Sprite(new SpriteMaterial({ map: glow, color: PALE.clone(), ...additive }));
    const ripple = new Mesh(ring, new MeshBasicMaterial({ color: ACCENT, ...additive, opacity: 0 }));
    const group = new Group();
    group.add(mesh, halo, ripple);
    root.add(group);
    return { node, mesh, halo, ripple, group, energy, rippleAt: -10, wasActive: false };
  });

  const rand = seeded(7);
  const dustCount = small.matches ? 140 : 320;
  const dustPos = new Float32Array(dustCount * 3);
  const dustRnd = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPos.set([(rand() - 0.5) * 20, (rand() - 0.5) * 9, (rand() - 0.6) * 9], i * 3);
    dustRnd[i] = rand();
  }
  const dustGeo = new BufferGeometry();
  dustGeo.setAttribute("position", new BufferAttribute(dustPos, 3));
  dustGeo.setAttribute("rnd", new BufferAttribute(dustRnd, 1));
  const dust = new Points(dustGeo, new ShaderMaterial({
    ...additive, vertexShader: dustVertex, fragmentShader: dustFragment,
    uniforms: { ...shared, uDpr: { value: dpr } },
  }));
  root.add(dust);

  let layout: Layout | null = null;
  function build(next: Layout) {
    layout = next;
    const perEdge = next === "tall" ? 38 : 64;
    const count = edges.length * perEdge * SEGMENTS * 2;
    const pos = new Float32Array(count * 3), side = new Float32Array(count * 3);
    const ts = new Float32Array(count), es = new Float32Array(count), rs = new Float32Array(count);
    const r = seeded(21);
    let v = 0;
    edges.forEach(([from, to], e) => {
      const a = nodeById(from)[next], b = nodeById(to)[next];
      const bow = (e % 2 ? 1 : -1) * (next === "tall" ? 0.16 : 0.3);
      for (let s = 0; s < perEdge; s++) {
        const angle = r() * Math.PI * 2, rnd = r();
        const curve = strand(a, b, bow, angle, (next === "tall" ? 0.26 : 0.44) * Math.sqrt(r()), 2.6);
        for (let k = 0; k < SEGMENTS; k++) {
          for (const t of [k / SEGMENTS, (k + 1) / SEGMENTS]) {
            pos.set(curve(t), v * 3);
            side.set([Math.cos(angle), Math.sin(angle), Math.sin(angle * 2)], v * 3);
            ts[v] = t; es[v] = e; rs[v] = rnd;
            v++;
          }
        }
      }
    });
    strands.geometry.dispose();
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("side", new BufferAttribute(side, 3));
    g.setAttribute("t", new BufferAttribute(ts, 1));
    g.setAttribute("edge", new BufferAttribute(es, 1));
    g.setAttribute("rnd", new BufferAttribute(rs, 1));
    strands.geometry = g;
    for (const o of orbs) {
      o.group.position.set(...o.node[next]);
      o.mesh.scale.setScalar(o.node.radius * (next === "tall" ? 0.66 : 1));
    }
  }

  const pointer = new Vector2(), eased = new Vector2(), ndc = new Vector2(9, 9);
  const ray = new Raycaster();
  let hovered: string | null = null;
  function onMove(e: PointerEvent) {
    const r = stage.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    if (e.pointerType === "mouse") pointer.copy(ndc).clampScalar(-1, 1);
  }

  let width = 1, height = 1;
  function resize() {
    width = stage.clientWidth || 1;
    height = stage.clientHeight || 1;
    const next: Layout = tall.matches ? "tall" : "wide";
    if (next !== layout) build(next);
    // Too short for every label: show only the agent that's talking.
    stage.classList.toggle("is-short", height < 230);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = cameraDistance(next, camera.aspect);
    camera.updateProjectionMatrix();
    if (!looping) render(0);
  }

  const projected = new Vector3(), up = new Vector3();
  function placeLabels() {
    for (const o of orbs) {
      const el = labels.get(o.node.id);
      if (!el) continue;
      const r = o.mesh.scale.x;
      o.group.getWorldPosition(projected);
      const above = layout !== null && !!o.node.above?.includes(layout);
      up.copy(projected).setY(projected.y + r * (above ? 1.12 : -1.12)).project(camera);
      const w = el.offsetWidth / 2 + 12;
      const x = Math.min(width - w, Math.max(w, (up.x * 0.5 + 0.5) * width));
      const y = (-up.y * 0.5 + 0.5) * height;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${above ? "-100%" : "0"})`;
      el.classList.toggle("is-active", state.active === o.node.id);
    }
  }

  function render(dt: number) {
    time.value += dt;
    eased.lerp(pointer, still ? 0 : 1 - Math.exp(-dt * 3));
    root.rotation.y = eased.x * 0.13 + (still ? 0 : Math.sin(time.value * 0.17) * 0.05);
    root.rotation.x = -eased.y * 0.08;

    heads.fill(-10);
    stepIdle(dt);
    const hop = state.hop ?? (!still && idle.t > 0 && idle.t < 1.35 ? { ...idle, progress: idle.t } : null);
    if (hop) {
      const { edge, reversed, progress } = hop;
      const p = progress * 1.12;
      heads[edge] = reversed ? 1 - p : p;
      dirs[edge] = reversed ? -1 : 1;
    }
    if (!still) {
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(orbs.map((o) => o.mesh), false)[0];
      hovered = hit ? orbs.find((o) => o.mesh === hit.object)!.node.id : null;
    }
    for (const o of orbs) {
      const on = state.active === o.node.id;
      const target = on ? 1 : hovered === o.node.id || idle.lit === o.node.id ? 0.7 : 0;
      o.energy.value = still ? target : o.energy.value + (target - o.energy.value) * (1 - Math.exp(-dt * (on ? 9 : 2.6)));
      if (on && !o.wasActive) o.rippleAt = time.value;
      o.wasActive = on;
      const r = o.mesh.scale.x, e = o.energy.value;
      o.halo.scale.setScalar(r * (4.6 + e * 3.4));
      o.halo.material.color.lerpColors(PALE, ACCENT, Math.min(1, 0.45 + e)).multiplyScalar(0.26 + e * 0.7);
      const age = (time.value - o.rippleAt) / 1.5;
      o.ripple.visible = !still && age < 1;
      o.ripple.scale.setScalar(r * (1 + 2.6 * (1 - Math.pow(1 - Math.min(age, 1), 3))));
      o.ripple.material.opacity = Math.max(0, 1 - age);
    }
    scene.updateMatrixWorld();
    placeLabels();
    renderer.render(scene, camera);
  }

  // Between bugs, the agents quietly pass work to each other.
  const chance = seeded(5);
  const idle = { edge: 1, reversed: false, t: -0.4, lit: null as string | null };
  function stepIdle(dt: number) {
    if (state.hop || state.active) {
      idle.t = -1.2;
      idle.lit = null;
      return;
    }
    idle.t += dt / 1.5;
    if (idle.t < 1) return;
    const [from, to] = edges[idle.edge];
    const at = idle.reversed ? from : to;
    idle.lit = at;
    if (idle.t < 1.35) return;
    const next = edges
      .map((pair, edge) => ({ edge, pair }))
      .filter(({ edge, pair }) => edge !== idle.edge && pair.includes(at) && !pair.includes("in") && !pair.includes("out"));
    const pick = next[Math.floor(chance() * next.length)];
    idle.edge = pick.edge;
    idle.reversed = pick.pair[1] === at;
    idle.t = 0;
    idle.lit = null;
  }

  let looping = false, visible = true, last = 0;
  function sync() {
    const should = !still && visible && !document.hidden;
    if (should === looping) return;
    looping = should;
    last = performance.now();
    renderer.setAnimationLoop(should ? (now) => {
      render(Math.min(0.05, Math.max(0, (now - last) / 1000)));
      last = now;
    } : null);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
  io.observe(stage);
  document.addEventListener("visibilitychange", sync);
  if (!still) addEventListener("pointermove", onMove, { passive: true });
  resize();
  sync();

  return {
    draw: () => render(0),
    destroy() {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      removeEventListener("pointermove", onMove);
      scene.traverse((o) => {
        const m = o as Mesh;
        m.geometry?.dispose();
        (m.material as ShaderMaterial | undefined)?.dispose?.();
      });
      glow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
