import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, AdditiveBlending, Vector2, Vector3 } from "three";
import { highlights } from "../../data/works";
import { cuts } from "./cuts";
import { clamp, curve, ease, HOME, mix, OPEN, ramp, type Kit, type Take } from "./kit";
import { Air, writing } from "./steam-air";
import { Lens, LIGHTS } from "./steam-soft";

const cut = cuts.steam, [ME, OUT] = cut.me, FACTS = cut.facts;
/** The whole film is one held shot and a focus ring. Times in screens of scrolling. */
const SOFT = 0.062, BLUR = [2.8, 3.7], SHOWN = [ME - 1.05, ME - 0.2], SWAP = ME - 1.25, AWAY = [OUT + 0.05, OUT + 0.7], TURN = OUT + 0.85, BACK = [OUT + 0.95, cut.end - 0.5];

/** A slim picture frame, mitred at the corners: [distance out from the picture, height off the wall]. */
function moulding(w: number, h: number) {
  const line = [[-0.002, 0.006], [-0.002, 0.012], [0.003, 0.0145], [0.0055, 0.0125], [0.0075, 0.0125], [0.0125, 0.022], [0.0155, 0.0245], [0.0185, 0.0235], [0.0215, 0.019], [0.0215, 0]], pos: number[] = [], nor: number[] = [];
  const side = (k: number, [o, z]: number[]) => { const x = w / 2 + o, y = h / 2 + o; return [[-x, y, z], [x, y, z], [x, -y, z], [-x, -y, z]][k % 4]; }, out = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  for (let k = 0; k < 4; k++) for (let i = 0; i < line.length - 1; i++) { const p = line[i], q = line[i + 1], a = side(k, p), b = side(k + 1, p), c = side(k + 1, q), d = side(k, q), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, lift = (q[0] - p[0]) / l, lean = -(q[1] - p[1]) / l, n = [out[k][0] * lean, out[k][1] * lean, lift]; for (const v of [a, b, d, b, c, d]) { pos.push(...v); nor.push(...n); } }
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); return g;
}

export default function make(kit: Kit): Take {
  const words = highlights.map((h) => writing(h.big)), air = new Air(), lens = new Lens(air, kit.phone); kit.insert(lens);
  const other = new PerspectiveCamera(30, 1, 0.006, 400), blank = new Scene(), shot = kit.target(0.5), base = kit.target(0.5), spare = kit.target(0.1), still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Her portrait, on the wall beside the lamp.
  const W = 0.38, H = 0.475, hung = new Group(); hung.position.set(-1.112, 1.46, -1.25); hung.rotation.y = Math.PI / 2; hung.visible = false; kit.room.root.add(hung);
  const face = new Mesh(new PlaneGeometry(W, H), new MeshBasicMaterial({ map: kit.picture(kit.art.artist), color: new Color(0.98, 0.93, 0.89) })); face.position.z = 0.006; hung.add(face);
  const gilt = new MeshStandardMaterial({ color: "#e0a04a", metalness: 1, roughness: 0.34, envMap: kit.env, envMapIntensity: 0.46, emissive: "#4a2408", emissiveIntensity: 0.4 }), frame = new Mesh(moulding(W, H), gilt); hung.add(frame);
  const pool = new Mesh(new PlaneGeometry(3.2, 2.2), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec2 vU; void main(){ vec2 p=(vU-.5)*vec2(3.2,2.2); float d=length(p*vec2(.9,1.)-vec2(0.,.22)); vec2 b=max(abs(p-vec2(.0,-.035))-vec2(${(W / 2).toFixed(3)},${(H / 2).toFixed(3)}),0.); float sh=exp(-dot(b,b)*330.); gl_FragColor=vec4(vec3(1.,.55,.26)*(.17*exp(-d*d*4.2)+.035*exp(-d*d*.9))*(1.-.85*sh),1.); }` })); pool.position.z = 0.002; hung.add(pool);

  // The hold: a slow breath backwards from her face, never more than a drift.
  const held = curve([...OPEN, [2.75, 0.13, 1.41, 0.66, 0, 1.3, -0.7, 31.5], [4.2, 0.11, 1.43, 0.8, 0, 1.35, -0.7, 32.5], [SWAP + 0.4, 0.04, 1.46, 1.25, 0, 1.39, -0.7, 33.5]]);
  const gallery = curve([[SWAP - 0.4, 0.05, 1.46, -1.25, -1.1, 1.46, -1.25, 38], [TURN + 0.4, -0.05, 1.46, -1.25, -1.1, 1.46, -1.25, 38]]), home = curve([[TURN - 0.4, 0.44, 1.52, -2.2, -0.04, 1.4, 0, 39.5], [cut.length, ...HOME]]);
  const wall = (t: number, cam?: PerspectiveCamera) => { const v = gallery(t), tall = kit.size.tall; if (tall) v[6] = 66; kit.aim(v, tall ? { oy: 0.225, sway: 0.03, cam } : { ox: -0.21, sway: 0.03, cam }); };
  /** The kit poses the room through its own camera; borrow it for the other one. */
  const through = (cam: PerspectiveCamera) => { cam.copy(kit.cam, false); cam.updateMatrixWorld(); };

  // Lamps for the lens: every other fairy light in the room, and a few of its own further out, warm and violet.
  const wire = new CatmullRomCurve3([[-1.1, 2.02, -2.42], [-0.55, 1.93, -2.42], [0, 2.04, -2.42], [0.55, 1.93, -2.42], [1.1, 2.02, -2.42]].map(([x, y, z]) => new Vector3(x, y, z)));
  const bulbs = Math.round(wire.getLength() / 0.13); // the same spacing as in the room, so each disc opens around its own bulb
  const lamps: { p: Vector3; size: number; power: number; edge: number; night: Color; day: Color }[] = [0, 2, 4, 6, 7, 9, 10, 12, 14, 16, 17].map((k, i) => ({ p: wire.getPointAt(k / bulbs).add(new Vector3(0, -0.018, 0)), size: [0.8, 0.62, 1, 0.7, 0.55, 0.95, 0.66, 0.6, 1.02, 0.7, 0.86][i], power: [0.5, 0.26, 0.62, 0.4, 0.2, 0.55, 0.3, 0.5, 0.34, 0.6, 0.42][i], edge: 0.06, night: new Color("#ff9a3e"), day: new Color("#ffc48a") }));
  for (const [x, y, z, size, power] of [[-0.78, 1.62, -0.9, 1.25, 0.26], [0.86, 1.72, -0.6, 1.6, 0.24], [0.92, 1.42, -1.2, 1.1, 0.3]]) lamps.push({ p: new Vector3(x, y, z), size, power, edge: 0.045 + 0.03 * size, night: new Color("#6a4dff"), day: new Color("#ff8a8a") });
  const spot = new Vector3(), tone = new Color();
  const glow = (cam: PerspectiveCamera, day: number, k: number, open: number) => lamps.slice(0, LIGHTS).forEach((l, i) => { spot.copy(l.p).project(cam); lens.lights[i].set(spot.x / 2 + 0.5, spot.y / 2 + 0.5, mix(1, l.size, open), l.power * k); tone.lerpColors(l.night, l.day, day); lens.tints[i].set(tone.r, tone.g, tone.b, l.edge); });

  // The poster is the palest thing in the room and hangs right behind the words, so it dims as the room goes soft.
  let poster: MeshStandardMaterial | undefined, sun: DirectionalLight | undefined;
  kit.room.root.traverse((o) => { if (o instanceof Mesh && o.geometry instanceof PlaneGeometry && Math.abs(o.geometry.parameters.width - 0.42) < 1e-6) poster = o.material as MeshStandardMaterial; }); kit.world.traverse((o) => { if (o instanceof DirectionalLight && o.castShadow) sun = o; });

  let primed = 0, last = -1, bx = 0, by = 0, bt = 0; const mug = new Vector3(), at = new Vector2(), size = new Vector2();
  addEventListener("pointermove", (e) => { const n = performance.now(), dt = Math.max(8, n - bt) / 1000; if (n - bt < 200) air.blow(e.clientX / kit.size.w, 1 - e.clientY / kit.size.h, (e.clientX - bx) / kit.size.h / dt, (by - e.clientY) / kit.size.h / dt); bx = e.clientX; by = e.clientY; bt = n; }, { passive: true });

  /** How well the steam holds each word: gathers slowly, rests, lets go. */
  const form = (i: number, t: number) => ease(t, FACTS[i] - 1.2, FACTS[i] - 0.38) * (1 - ease(t, FACTS[i] + 0.42, FACTS[i] + 1.16));
  const front = (t: number) => {
    kit.open(t, held(t)); const rest = ease(t, 2.72, 3.1); if (rest > 0) { kit.girl.pose({ sip: ramp(t, 1.5, 2.05) * (1 - ramp(t, 2.25, 2.8)), shut: rest, dive: 0, t: kit.clock, turn: 0.16 }); kit.girl.head.rotation.x += 0.13 * rest; } // she looks down into the mug, eyes closed
    kit.light(ease(t, FACTS[0] + 0.3, FACTS[3] + 0.3) * 0.82); hung.visible = false;
  };
  const inside = (t: number, cam?: PerspectiveCamera) => { kit.light(0.12); kit.room.lamps[0].intensity = 0.42; kit.room.lamps[1].intensity = 0.12; if (sun) sun.intensity = 0; hung.visible = true; wall(t, cam); };
  const end = (t: number) => { hung.visible = false; kit.close(home(t), ramp(t, cut.end - 1.2, cut.end)); };

  return { scenes: [kit.world], draw(t) {
    const { w, h, tall } = kit.size; if (size.x !== w || size.y !== h) { size.set(w, h); air.size(w, h); }
    const soft = Math.max(ramp(t, BLUR[0], BLUR[1]) * (1 - ramp(t, SHOWN[0], SHOWN[1])), ramp(t, AWAY[0], AWAY[1]) * (1 - ramp(t, BACK[0], BACK[1]))); lens.radius = soft * soft * SOFT * (tall ? 0.8 : 1);
    poster?.color.setScalar(mix(1, 0.16, soft));
    // Which picture, and which one it is turning into. Both are out of focus whenever they meet.
    const one = ease(t, SWAP - 0.3, SWAP + 0.3), two = ease(t, TURN - 0.25, TURN + 0.25); lens.next = null; lens.fade = 0;
    if (t < SWAP + 0.3) { if (one > 0) { inside(t, other); kit.film(kit.world, other, shot); lens.next = shot.texture; lens.fade = one; } front(t); }
    else if (t < TURN + 0.25) { if (two > 0) { end(t); through(other); kit.film(kit.world, other, shot); lens.next = shot.texture; lens.fade = two; } inside(t); }
    else end(t);
    // Once nothing is in focus there is no point drawing it finely: a half-size picture goes through the lens instead.
    const far = lens.radius * h > 9; if (far) { kit.film(kit.world, kit.cam, base); lens.from = base.texture; } else lens.from = null;

    // The steam.
    const amount = ease(t, 2.55, 3.4) * (1 - ease(t, FACTS[3] + 0.9, SHOWN[0] + 0.45)), on = amount > 0.002; lens.enabled = soft > 0.001 || on || !!lens.next; lens.shade = soft * amount; lens.day = uDay(t);
    if (!on) { last = -1; air.uniforms.uAmt.value = 0; } else {
      let b = 0; while (b < 3 && t > FACTS[b] + 0.66) b++; const a = b ? b - 1 : 0, f = b ? form(a, t) : 0;
      kit.girl.mug.getWorldPosition(mug); mug.y += 0.05; mug.project(kit.cam); at.set(clamp(mug.x / 2 + 0.5, 0.2, 0.8), clamp(mug.y / 2 + 0.5, -0.015, 0.4));
      const ask = { a, b, fa: f, fb: form(b, t), y: tall ? 0.6 : 0.565, cap: (x: (typeof words)[number]) => Math.min(tall ? 0.15 : 0.275, ((tall ? 0.88 : 0.64) * w) / h / x.width), mug: at, puff: ease(t, 2.6, 3.4) * (1 - 0.62 * ease(t, 3.6, 4.4)) * (1 - ease(t, FACTS[3] + 0.5, FACTS[3] + 1)), dawn: uDay(t), clock: kit.clock, amount };
      if (still) air.tick(kit.renderer, words, { ...ask, clock: 40 + t }, 1 / 30, 150); else air.tick(kit.renderer, words, ask, last < 0 ? 1 / 60 : Math.min(1 / 30, Math.max(0.001, kit.clock - last))); last = kit.clock;
    }
    glow(kit.cam, uDay(t), t < SWAP + 0.3 ? 1 - one : 0, soft);
    if (primed < 2 && ++primed === 2) { air.uniforms.tM0.value = air.uniforms.tM1.value = words[0].map; hung.visible = true; kit.film(kit.world, kit.cam, shot); hung.visible = false; air.tick(kit.renderer, words, { a: 0, b: 0, fa: 0, fb: 0, y: 0.5, cap: () => 0.2, mug: at, puff: 0, dawn: 0, clock: 0, amount: 0 }, 0.001); lens.prime(kit.renderer, shot, spare); }
    kit.show(far ? blank : kit.world, mix(0.26, 0.2, soft));
  } };
}
const uDay = (t: number) => ease(t, FACTS[0] + 0.3, FACTS[3] + 0.3) * 0.9;
