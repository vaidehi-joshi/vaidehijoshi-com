import { BackSide, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, ShadowMaterial, SphereGeometry, type PerspectiveCamera } from "three";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { highlights } from "../../data/works";
import { cuts } from "./cuts";
import { clamp, curve, ease, HOME, mix, OPEN, ramp, type Kit, type Take } from "./kit";
import { plate } from "./porcelain-plate";
import { mended, type Break, type Mended } from "./porcelain-shards";

/** How each letter breaks. Picked out of a few hundred tries for having no small bits: every piece is a big one. */
const BREAKS: [Break[], number][] = [
  [[[[0.808, 0.298, 0.041], [0.842, 0.762, 0.058], [0.225, 0.248, -0.014]], [[0.302, 0.153, -0.013], [0.562, 0.892, 0.019], [0.806, 0.168, -0.057]], [[0.622, 0.123, 0.044], [0.698, 0.532, 0.058], [0.663, 0.899, 0.054]], [[0.198, 0.682, -0.01], [0.496, 0.824, 0.004], [1.438, 0.452, -0.021], [1.011, 0.473, -0.02]]], 5],
  [[[[0.683, 0.051, -0.023], [0.528, 0.445, -0.025], [0.45, 0.75, 0.014]], [[0.844, 0.625, -0.019], [0.482, 0.067, -0.042], [0.842, 0.301, 0.008], [0.629, 0.976, -0.052]]], 11],
  [[[[0.284, 0.096, 0.004], [0.526, 0.941, -0.02], [0.335, 0.605, -0.034]], [[0.53, 0.1, 0.055], [0.506, 0.902, 0.054], [0.603, 0.483, -0.009]], [[1.038, 0.339, -0.03], [0.226, 0.792, -0.023], [1.377, 0.288, -0.018], [1.013, 0.791, -0.036], [0.568, 0.894, 0.033]]], 23],
  [[[[0.903, 0.507, -0.022], [0.244, 0.02, 0.002], [0.71, 0.806, 0.053], [0.429, 0.615, 0.007], [0.754, 0.268, -0.027]], [[0.215, 0.804, -0.036], [0.264, 0.15, 0.009], [0.181, 0.487, -0.013]]], 8],
];

/** A dark violet studio with a few big soft lights: what the glaze has to reflect. */
function softboxes() {
  const s = new Scene(), box = (c: string, k: number, w: number, h: number, x: number, y: number, z: number) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new Mesh(new SphereGeometry(20, 32, 16), new ShaderMaterial({ side: BackSide, vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec3 vD; void main(){ gl_FragColor=vec4(mix(vec3(.035,.022,.11),vec3(.20,.15,.50),smoothstep(-.4,1.,vD.y)),1.); }` })));
  box("#fff6ee", 7, 9, 4.5, -2, 9, 3); box("#fff1e4", 5, 3.2, 8, -9, 3, 4); box("#9a86ff", 6, 1.6, 9, 9, 2, -2.5); box("#8f7dff", 3, 1.4, 8, -7, 2, -7); box("#ffd9b8", 1.1, 6, 1.2, 5, -1, 8); return s;
}

export default function make(kit: Kit): Take {
  const cut = cuts.porcelain, { facts, me } = cut, studio = new Scene(), pm = new PMREMGenerator(kit.renderer); studio.environment = pm.fromScene(softboxes(), 0.01).texture; pm.dispose(); studio.environmentIntensity = 0.42;
  // Seamless backdrop: one soft pool of violet light that travels with the camera. The floor only shows as shadow and reflection.
  const air = { uX: { value: 0 }, uAsp: { value: 1 } };
  const back = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: air, depthTest: false, depthWrite: false, vertexShader: `varying vec2 vU; void main(){ vU=position.xy; gl_Position=vec4(position.xy,1.,1.); }`,
    fragmentShader: `uniform float uAsp; varying vec2 vU; void main(){ vec2 p=vec2(vU.x*max(1.,uAsp*.62),vU.y); float g=exp(-dot(p*vec2(.62,1.),p*vec2(.62,1.))*1.25), low=smoothstep(-.18,-1.,vU.y); vec3 c=mix(vec3(.0045,.0034,.020),vec3(.030,.021,.125),g); c+=vec3(.030,.016,.085)*exp(-dot(p-vec2(-.35,.25),p-vec2(-.35,.25))*3.2); c=mix(c,vec3(.0075,.0050,.032),low*.6); gl_FragColor=vec4(c,1.); }` })); back.frustumCulled = false; back.renderOrder = -10; studio.add(back);
  const floor = new Mesh(new PlaneGeometry(60, 14).rotateX(-Math.PI / 2), new ShadowMaterial({ color: "#05021a", opacity: 0.62 })); floor.position.y = 0; floor.receiveShadow = true; floor.renderOrder = -4; studio.add(floor);
  const key = new DirectionalLight("#fff2e6", 2.35), side = new DirectionalLight("#8d78ff", 1.3), fill = new HemisphereLight("#8f86ff", "#1c1040", 0.26); studio.add(key, key.target, side, side.target, fill);
  key.castShadow = true; key.shadow.mapSize.setScalar(1024); Object.assign(key.shadow.camera, { left: -3.8, right: 3.8, top: 2.8, bottom: -2.2, near: 1, far: 18 }); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02; key.shadow.radius = 6;

  // One long line of things to mend, a fixed gap apart.
  const GAP = 3.1, things: { m: Mended; x: number; t: number; size: number }[] = []; let x = 0;
  highlights.forEach((h, i) => { const m = mended(h.big, ...BREAKS[i], kit.phone ? 0.021 : 0.0145); if (i) x += things[i - 1].m.width / 2 + GAP + m.width / 2; things.push({ m, x, t: facts[i], size: m.width }); });
  const dish = plate(kit); x += things[3].m.width / 2 + GAP + 1.3; things.push({ m: dish, x, t: me[0] + 0.15, size: dish.width }); for (const o of things) { o.m.root.position.x = o.x; studio.add(o.m.root); }

  // Laid over the picture when it turns into glaze.
  const wash = new ShaderPass({ name: "glaze", uniforms: { tDiffuse: { value: null }, uA: { value: 0 }, uWarm: { value: 0 } }, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uA,uWarm; varying vec2 vU; void main(){ vec3 c=texture2D(tDiffuse,vU).rgb; vec2 q=vU-vec2(.36,.72); vec3 g=mix(vec3(.93,.86,.80),vec3(.50,.44,.66),smoothstep(.1,1.15,length(q*vec2(1.,.8)))); g=mix(g,mix(vec3(1.12,.74,.46),vec3(1.0,.55,.36),smoothstep(.0,1.,length(q))),uWarm); gl_FragColor=vec4(mix(c,g,uA),1.); }` }); kit.insert(wash);

  const T0 = 3.95, OUT = me[1] + 0.75, room = curve([...OPEN, [2.55, 0.13, 1.3, 0.5, 0, 1.16, -0.6, 31], [3.2, 0.05, 1.06, 0.02, 0, 0.97, -0.5, 31], [T0, 0.0, 0.965, -0.27, 0, 0.945, -0.49, 31]]);
  // Backwards through the window, over her head: position, yaw, pitch, field of view.
  const home = curve([[OUT, -0.02, 1.82, 2.5, -0.1, 0.03, 40], [OUT + 0.72, 0.0, 1.73, 0.35, -0.11, 0.0, 41], [OUT + 1.2, 0.08, 1.73, -0.75, -0.16, -0.03, 41], [cut.end - 0.42, HOME[0], HOME[1], HOME[2], Math.atan2(-0.54, 2.12), -0.0548, HOME[6]]]);
  /** How far back the camera stands to fit something this wide and tall. */
  const fit = (w: number, h: number) => { const a = kit.size.w / kit.size.h, v = Math.tan((FOV() * Math.PI) / 360); return Math.max(w / (2 * v * a * (kit.size.tall ? 0.86 : 0.74)), h / (2 * v * (kit.size.tall ? 0.3 : 0.4))); }, FOV = () => (kit.size.tall ? 40 : 30);

  const path = () => {
    const d = things.map((o, i) => i === 4 ? (kit.size.tall ? fit(2.5, 0.9) : fit(2.4, 1.36)) : fit(o.size, 1)), keys: number[][] = [[T0, 0.42, 0.5, Math.log(1.0), 0.2]];
    things.forEach((o, i) => { const last = i === 4, off = last && !kit.size.tall ? 0.235 * d[i] : 0, y = last ? (kit.size.tall ? -0.32 : 1.05) : kit.size.tall ? 0.25 : 0.32; keys.push([o.t - (i ? 0.62 : 0.72), o.x + off, y, Math.log(d[i] * (i ? 1.05 : 1.07)), i ? 0.2 : 0.17], [(last ? me[1] : o.t + 0.55), o.x + off, y, Math.log(d[i]), last ? 0.06 : -0.1]); });
    const p = things[4]; keys.push([OUT, p.x + 0.98, 1.3, Math.log(1.15), 0.02]); return curve(keys);
  };
  let line = path(), aspect = 0;
  const shoot = (t: number, cam: PerspectiveCamera) => {
    const a = kit.size.w / kit.size.h; if (a !== aspect) { aspect = a; line = path(); air.uAsp.value = a; }
    const [cx, cy, l, yaw] = line(t), D = Math.exp(l), high = 0.5 + D * 0.055; kit.aim([cx + Math.sin(yaw) * D, high + (cy - 0.32) * 0.6, Math.cos(yaw) * D, cx, cy, 0, FOV()], { near: 0.1, sway: 0.09, cam });
    things.forEach((o, i) => {
      const near = Math.abs(o.x - cx) < D * a * 0.45 + o.size / 2 + 1.2; o.m.root.visible = near; if (!near) return; const start = o.t - (i ? 1.0 : 1.12), done = o.t - 0.24;
      o.m.set(1 - clamp((t - start) / (done - start)), clamp((t - (done - 0.3)) / 0.42), kit.clock); o.m.b.uGlow.value = 1 - 0.9 * ease(t, o.t, o.t + 0.5); const dish = i === 4, s = dish ? clamp((t - (o.t - 0.75)) / 0.75) : clamp((t - (o.t - 0.35)) / 1.25); o.m.b.uSweep.value.set(mix(-0.75, 0.75, s), ease(s, 0, 0.12) * (1 - ease(s, 0.88, 1)) * (dish ? 0.3 : 1));
    });
    key.position.set(cx - 4.4, 6.4, 4.4); key.target.position.set(cx, 0.4, 0); side.position.set(cx + 5, 2.2, -3.4); side.target.position.set(cx, 0.4, 0);
  };
  return { scenes: [kit.world, studio], draw(t) {
    const into = ramp(t, T0 - 0.62, T0 - 0.02) * (1 - ramp(t, T0, T0 + 0.75)), out = ease(t, OUT - 0.68, OUT - 0.12) * (1 - ramp(t, OUT, OUT + 0.8)); wash.uniforms.uA.value = Math.max(into, out); wash.uniforms.uWarm.value = ease(t, OUT - 0.25, OUT + 0.35); wash.enabled = wash.uniforms.uA.value > 0.001;
    if (t < T0) { kit.open(t, room(t)); kit.show(kit.world, 0.26); return; }
    if (t < OUT) { shoot(t, kit.cam); kit.show(studio, 0.2); return; }
    const v = home(t), k = ramp(t, OUT + 1.0, cut.end - 0.35); kit.close([v[0], v[1], v[2], v[0] + Math.sin(v[3]) * 2, v[1] + Math.tan(v[4]) * 2, v[2] + Math.cos(v[3]) * 2, v[5]], k); kit.show(kit.world, 0.24);
  } };
}
