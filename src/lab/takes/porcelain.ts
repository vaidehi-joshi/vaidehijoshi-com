import { BackSide, Color, DirectionalLight, type Group, HalfFloatType, HemisphereLight, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, ShadowMaterial, SphereGeometry, Vector3, WebGLRenderTarget, type PerspectiveCamera } from "three";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { highlights } from "../../data/works";
import { cuts } from "./cuts";
import { clamp, curve, ease, HOME, mix, OPEN, ramp, type Kit, type Take } from "./kit";
import { breadth, carve, type Break, type Carved } from "./porcelain-carve";
import { mended, type Mended } from "./porcelain-shards";
import { wall, type Wall } from "./porcelain-wall";

/** How each letter breaks. Picked out of a few hundred tries for having no small bits: every piece is a big one. */
const BREAKS: [Break[], number][] = [
  [[[[0.808, 0.298, 0.041], [0.842, 0.762, 0.058], [0.225, 0.248, -0.014]], [[0.302, 0.153, -0.013], [0.562, 0.892, 0.019], [0.806, 0.168, -0.057]], [[0.622, 0.123, 0.044], [0.698, 0.532, 0.058], [0.663, 0.85, 0.054]], [[0.198, 0.682, -0.01], [0.496, 0.824, 0.004], [1.438, 0.452, -0.021], [1.011, 0.473, -0.02]]], 5],
  [[[[0.683, 0.051, -0.023], [0.528, 0.445, -0.025], [0.45, 0.75, 0.014]], [[0.844, 0.625, -0.019], [0.482, 0.067, -0.042], [0.842, 0.301, 0.008], [0.629, 0.976, -0.052]]], 11],
  [[[[0.284, 0.096, 0.004], [0.526, 0.941, -0.02], [0.335, 0.605, -0.034]], [[0.53, 0.1, 0.055], [0.506, 0.902, 0.054], [0.603, 0.483, -0.009]], [[1.038, 0.339, -0.03], [0.226, 0.792, -0.023], [1.377, 0.288, -0.018], [1.013, 0.791, -0.036], [0.568, 0.894, 0.033]]], 23],
  [[[[0.903, 0.507, -0.022], [0.244, 0.02, 0.002], [0.71, 0.806, 0.053], [0.429, 0.615, 0.007], [0.754, 0.268, -0.027]], [[0.215, 0.804, -0.036], [0.264, 0.15, 0.009], [0.181, 0.487, -0.013]]], 8],
];

/** Where the first shot starts, on the 5: x, y, and which piece that is. */
const START = [0.3, 0.1, 6];

/** A dark violet studio with a few big soft lights: what the glaze has to reflect. Gold gets a warmer room and narrower lights, so it has something bright and something dark to mirror. */
function softboxes(gold: boolean) {
  const s = new Scene(), box = (c: string, k: number, w: number, h: number, x: number, y: number, z: number) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new Mesh(new SphereGeometry(20, 32, 16), new ShaderMaterial({ side: BackSide, vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec3 vD; void main(){ gl_FragColor=vec4(${gold ? "mix(vec3(.05,.025,.02),vec3(.34,.20,.14),smoothstep(-.5,1.,vD.y))" : "mix(vec3(.035,.022,.11),vec3(.20,.15,.50),smoothstep(-.4,1.,vD.y))"},1.); }` })));
  if (gold) { // The broken faces lie edge-on to us, so what they mirror is mostly the far wall: tall lights there, with dark between them.
    for (const [x, w, k] of [[-10, 1.6, 6], [-5.6, 0.9, 9], [-2.2, 1.7, 8], [1.9, 0.8, 10], [5.2, 2, 7], [10, 1.4, 6]]) box("#fff0dc", k, w, 7, x, 4.2, -9); box("#ffd9a8", 3.5, 16, 0.9, 0, -3, -9);
    box("#fff0dc", 9, 8, 2.6, -1, 9, 2); box("#fff0dc", 9, 1.3, 9, -5, 3, 8); box("#ffe6c8", 7, 0.9, 8, 4.5, 2, 8); box("#fff0dc", 6, 9, 0.9, 0, 5.5, 8.5); return s; }
  box("#fff6ee", 7, 9, 4.5, -2, 9, 3); box("#fff1e4", 5, 3.2, 8, -9, 3, 4); box("#9a86ff", 6, 1.6, 9, 9, 2, -2.5); box("#8f7dff", 3, 1.4, 8, -7, 2, -7); box("#ffd9b8", 1.1, 6, 1.2, 5, -1, 8); return s;
}

export default function make(kit: Kit): Take {
  const cut = cuts.porcelain, { facts, me } = cut, studio = new Scene(), pm = new PMREMGenerator(kit.renderer), leaf = pm.fromScene(softboxes(true), 0.01).texture; studio.environment = pm.fromScene(softboxes(false), 0.01).texture; pm.dispose(); studio.environmentIntensity = 0.42;
  // Seamless backdrop: one soft pool of violet light that travels with the camera. The floor only shows as shadow and reflection.
  const air = { uX: { value: 0 }, uAsp: { value: 1 } };
  const back = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: air, depthTest: false, depthWrite: false, vertexShader: `varying vec2 vU; void main(){ vU=position.xy; gl_Position=vec4(position.xy,1.,1.); }`,
    fragmentShader: `uniform float uAsp; varying vec2 vU; void main(){ vec2 p=vec2(vU.x*max(1.,uAsp*.62),vU.y); float g=exp(-dot(p*vec2(.62,1.),p*vec2(.62,1.))*1.25), low=smoothstep(-.18,-1.,vU.y); vec3 c=mix(vec3(.0045,.0034,.020),vec3(.030,.021,.125),g); c+=vec3(.030,.016,.085)*exp(-dot(p-vec2(-.35,.25),p-vec2(-.35,.25))*3.2); c=mix(c,vec3(.0075,.0050,.032),low*.6); gl_FragColor=vec4(c,1.); }` })); back.frustumCulled = false; back.renderOrder = -10; studio.add(back);
  const floor = new Mesh(new PlaneGeometry(60, 14).rotateX(-Math.PI / 2), new ShadowMaterial({ color: "#05021a", opacity: 0.62 })); floor.position.y = 0; floor.receiveShadow = true; floor.renderOrder = -4; studio.add(floor);
  const key = new DirectionalLight("#fff2e6", 2.35), side = new DirectionalLight("#8d78ff", 1.3), fill = new HemisphereLight("#8f86ff", "#1c1040", 0.26); studio.add(key, key.target, side, side.target, fill);
  key.castShadow = true; key.shadow.mapSize.setScalar(1024); Object.assign(key.shadow.camera, { left: -3.8, right: 3.8, top: 2.8, bottom: -2.2, near: 1, far: 18 }); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02; key.shadow.radius = 6;

  // One long line of things to mend, a fixed gap apart.
  const GAP = 3.1, things: { m?: Mended; x: number; t: number; size: number }[] = []; let x = 0;
  highlights.forEach((h, i) => { const size = breadth(h.big); if (i) x += things[i - 1].size / 2 + GAP + size / 2; things.push({ x, t: facts[i], size }); });
  // At the end of the line: herself, as a wall of tiles. It is laid out again when the window turns from wide to tall.
  const T = me[0] + 0.05, DONE = T - 0.34, start = x + things[3].size / 2 + GAP; let mural: Wall | undefined;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches, more = kit.part("more"); let shown = -1; const expose = kit.renderer.toneMappingExposure;
  // The words are carved in a worker while the opening plays, then sent to the graphics card one by one. Should anyone get here first, the rest is carved on the spot.
  const job = (i: number) => [highlights[i].big, BREAKS[i][0], BREAKS[i][1], kit.phone ? 0.021 : 0.0145] as const, /* Same kind of target as the film itself, or the card prepares everything twice. */ spare = new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: devicePixelRatio > 1.3 ? 2 : 4 }); let line: ReturnType<typeof path> | undefined, queue = Promise.resolve(), whole = false;
  const put = (i: number, c: Carved) => {
    if (things[i].m) return; const m = mended(c, BREAKS[i][1], things[i].size, leaf); things[i].m = m; m.root.position.x = things[i].x; m.set(1, 0); if (!i) line = undefined; whole = things.every((o) => o.m); warm(m.root);
  }, warm = (o: Group) => {
    studio.add(o); queue = queue.then(async () => { const r = kit.renderer; r.setRenderTarget(spare); const ready = r.compileAsync(o, kit.cam, studio); r.setRenderTarget(null); await ready; o.visible = true; kit.film(studio, kit.cam, spare); }).catch(() => {});
  }, build = () => { mural?.drop(); mural = wall(kit, leaf, still && kit.size.tall); mural.root.position.x = start + mural.W / 2; mural.set(1, 0); mural.uRun.value = 2; line = undefined; warm(mural.root); };
  const rest = () => { for (let i = 0; i < 4; i++) if (!things[i].m) put(i, carve(...job(i))); if (!mural) build(); };
  try { const w = new Worker(new URL("./porcelain-worker.ts", import.meta.url), { type: "module" }); w.onmessage = ({ data: [i, c] }: MessageEvent<[number, Carved]>) => { put(i, c); if (i === 3) { w.terminate(); setTimeout(() => mural ?? build(), 60); } }; for (let i = 0; i < 4; i++) w.postMessage([i, ...job(i)]); } catch { /* no workers here: carved when needed */ }

  // Laid over the picture when it turns into glaze.
  const wash = new ShaderPass({ name: "glaze", uniforms: { tDiffuse: { value: null }, uA: { value: 0 }, uWarm: { value: 0 } }, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uA,uWarm; varying vec2 vU; void main(){ vec3 c=texture2D(tDiffuse,vU).rgb; vec2 q=vU-vec2(.36,.72); vec3 g=mix(vec3(1.04,.96,.87),vec3(.86,.77,.76),smoothstep(.1,1.25,length(q*vec2(1.,.8)))); g=mix(g,mix(vec3(1.12,.74,.46),vec3(1.0,.55,.36),smoothstep(.0,1.,length(q))),uWarm); gl_FragColor=vec4(mix(c,g,uA),1.); }` }); kit.insert(wash);

  const T0 = 3.85, OUT = me[1] + 0.85, room = curve([...OPEN, [2.55, 0.13, 1.3, 0.5, 0, 1.16, -0.6, 31], [3.2, 0.05, 1.06, 0.02, 0, 0.97, -0.5, 31], [T0, 0.0, 0.965, -0.27, 0, 0.945, -0.49, 31]]);
  // Backwards through the window, over her head: position, yaw, pitch, field of view.
  const home = curve([[OUT, -0.02, 1.82, 2.5, -0.1, 0.03, 40], [OUT + 0.72, 0.0, 1.73, 0.35, -0.11, 0.0, 41], [OUT + 1.2, 0.08, 1.73, -0.75, -0.16, -0.03, 41], [cut.end - 0.42, HOME[0], HOME[1], HOME[2], Math.atan2(-0.54, 2.12), -0.0548, HOME[6]]]);
  /** How far back the camera stands to fit something this wide and tall. */
  const fit = (w: number, h: number) => { const a = kit.size.w / kit.size.h, v = Math.tan((FOV() * Math.PI) / 360); return Math.max(w / (2 * v * a * (kit.size.tall ? 0.86 : 0.74)), h / (2 * v * (kit.size.tall ? 0.3 : 0.4))); }, FOV = () => (kit.size.tall ? 40 : 30);

  // Keys: time, target, distance (as a logarithm, so zooming is even), how far round and how far up the camera stands.
  const path = () => {
    const d = things.map((o) => fit(o.size, 1)), rise = (y: number, D: number) => (0.5 + D * 0.055 + (y - 0.32) * 0.6 - y) / D, keys: number[][] = [];
    // It starts so close to the 5 that there is only glaze to see: white mug, white letter, one cut.
    const p = new Vector3(START[0], START[1], 0.18), n = new Vector3(0, 0, 1), five = things[0].m?.b.uM.value[START[2]]; if (five) { p.applyMatrix4(five); n.transformDirection(five); }
    keys.push([T0, p.x, p.y, p.z, Math.log(0.27), Math.atan2(n.x, n.z), n.y / Math.hypot(n.x, n.z)]);
    things.forEach((o, i) => { const y = kit.size.tall ? 0.25 : 0.32, D = d[i] * (i ? 1.05 : 1.17), E = d[i]; keys.push([o.t - (i ? 0.62 : 1.27), o.x, i ? y : y + 0.09, 0, Math.log(D), i ? 0.2 : 0.17, rise(y, D)], [o.t + 0.55, o.x, y, 0, Math.log(E), -0.1, rise(y, E)]); });
    // The wall: wide windows see all of it, a phone starts at her face and travels down.
    const { W, H, unit } = mural!, { w, h, tall } = kit.size, v = 2 * Math.tan((FOV() * Math.PI) / 360), X = start + W / 2, left = X - W / 2, high = tall ? (still ? W / 0.56 : W / 0.915) / (w / h) : Math.max(W / 0.925 / (w / h), H / 0.735), D = high / v;
    const top = tall ? H + (76 / h) * high - high / 2 : H / 2 - high * 0.022, low = tall ? high * (0.5 - 112 / h) : top;
    keys.push([T - 1.0, X + 0.1 * W, top + 0.02 * high, 0, Math.log(D * 1.13), 0.2, 0.05], [T - 0.1, X, top, 0, Math.log(D * 1.005), 0.075, 0.018]); if (tall) keys.push([T + 0.3, X, mix(top, low, 0.03), 0, Math.log(D), 0.04, 0.018]); if (tall) keys.push([me[1] - 0.9, X, low, 0, Math.log(D), -0.03, 0.012]); keys.push([me[1], X, low, 0, Math.log(D * 0.985), -0.07, 0.012]);
    // And it leaves the same way: into plain white glaze, by her collar.
    keys.push(tall ? [OUT, X + W / 2 - unit * 0.5, unit * 0.55, 0.02, Math.log(0.16), 0.02, 0.05] : [OUT, left + unit * 0.5, H - unit * 4.5, 0.03, Math.log(0.2), 0.02, 0.05]); return curve(keys);
  };
  let aspect = 0;
  const shoot = (t: number, cam: PerspectiveCamera) => {
    if (!whole) rest(); const a = kit.size.w / kit.size.h; if (a !== aspect) { aspect = a; line = undefined; air.uAsp.value = a; if (mural!.tall !== kit.size.tall) build(); } const all = mural!;
    line ??= path(); const [cx, cy, cz, l, yaw, up] = line(t), D = Math.exp(l); kit.aim([cx + Math.sin(yaw) * D, cy + up * D, cz + Math.cos(yaw) * D, cx, cy, cz, FOV()], { near: 0.04, sway: 0.09 * Math.min(1, D / 3), cam });
    things.forEach((o) => {
      const m = o.m!, near = Math.abs(o.x - cx) < D * a * 0.45 + o.size / 2 + 1.2; m.root.visible = near; if (!near) return;
      // The moment that matters: the gaps warm up, everything presses home at once, gold is squeezed out of the seams, then it cools.
      const done = o.t - 0.36, start = o.t - 1.05, c = t - done; m.set(1 - clamp((t - start) / (done - start)), kit.clock);
      m.b.uGold.value = ease(c, 0, 0.06) * mix(2, 1, ease(c, 0.06, 0.4)); m.b.uHeat.value = c < 0 ? 0.3 * ease(c, -0.36, -0.1) : mix(0.3, 1, ease(c, 0, 0.05)) * mix(1, 0.05, ease(c, 0.05, 0.5));
    });
    all.root.visible = start - cx < D * a * 0.5 + 1.2; if (all.root.visible) {
      // Tile by tile they come home; then the gold runs through the joints, and sets.
      all.uCalm.value = ease(t, T - 0.25, T + 0.1) * (1 - ease(t, me[1], me[1] + 0.25)); all.set(1 - clamp((t - DONE) / (all.tall ? 1.3 : 2) + 1), kit.clock); all.uRun.value = clamp((t - DONE + 0.03) / 0.85) * 1.9; all.uHeat.value = 0.35 * ease(t, DONE - 0.05, DONE + 0.05) * (1 - ease(t, DONE + 0.5, DONE + 0.95));
    }
    // On a phone the button waits at the foot of the wall.
    const b = kit.size.tall && !still ? ease(t, me[1] - 1.1, me[1] - 0.88) : 1; if (more && b !== shown) { shown = b; more.style.opacity = String(b); more.style.visibility = b < 0.01 ? "hidden" : ""; }
    const kx = mix(cx, all.root.position.x, ease(t, 12.6, 13.2)), ky = kit.size.tall ? Math.max(0, cy - 0.3) * ease(t, 12.6, 13.2) : 0; key.position.set(kx - 4.4, 6.4 + ky, 4.4); key.target.position.set(kx, 0.4 + ky, 0); side.position.set(cx + 5, 2.2, -3.4); side.target.position.set(cx, 0.4, 0);
  };
  return { scenes: [kit.world, studio], draw(t) {
    const into = ramp(t, T0 - 0.62, T0 - 0.02) * (1 - ramp(t, T0, T0 + 0.1)), out = ease(t, OUT - 0.27, OUT - 0.05) * (1 - ramp(t, OUT, OUT + 0.8)); wash.uniforms.uA.value = Math.max(into, out); wash.uniforms.uWarm.value = ease(t, OUT - 0.1, OUT + 0.35); wash.enabled = wash.uniforms.uA.value > 0.001;
    // A little more light for the wall, so white looks like milk and not like paper in the evening. Back to normal before the wash.
    kit.renderer.toneMappingExposure = expose * (1 + 0.2 * ease(t, DONE - 1.9, DONE - 0.7) * (1 - ease(t, me[1] + 0.1, OUT - 0.3)));
    if (t < T0) { kit.open(t, room(t)); kit.show(kit.world, 0.26); return; }
    if (t < OUT) { shoot(t, kit.cam); kit.show(studio, mix(0.2, 0.045, ease(t, T - 0.1, T + 0.4))); return; }
    const v = home(t), k = ramp(t, OUT + 1.0, cut.end - 0.35); kit.close([v[0], v[1], v[2], v[0] + Math.sin(v[3]) * 2, v[1] + Math.tan(v[4]) * 2, v[2] + Math.cos(v[3]) * 2, v[5]], k); kit.show(kit.world, 0.24);
  } };
}
