import { CatmullRomCurve3, Color, Mesh, type MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, type Texture, Vector2, Vector3 } from "three";
import photo from "../../assets/me/cut.webp?url";
import { highlights } from "../../data/works";
import { cuts } from "./cuts";
import { clamp, curve, ease, HOME, mix, OPEN, ramp, type Kit, type Take } from "./kit";
import { Air, writing } from "./steam-air";
import { DROPS, Glass, type Sweep } from "./steam-glass";
import { ink, type Note, wide } from "./steam-hand";
import { Lens, LIGHTS } from "./steam-soft";

const cut = cuts.steam, [ME, OUT] = cut.me, FACTS = cut.facts;
/** The whole film is one held shot and a focus ring. Times in screens of scrolling. */
const SOFT = 0.062, BLUR = [2.8, 3.7];
/** Then the last steam settles on the window: fog, the girl becomes the woman behind it, two sweeps of a hand, the writing. And out again. */
const FOG = [FACTS[3] + 0.6, FACTS[3] + 1.6], SWAP = FACTS[3] + 1.66, HAND = [[ME - 1.5, ME - 0.85], [ME - 1.0, ME - 0.35], [ME - 0.5, ME - 0.15]], WRITE = [ME - 0.42, ME + 0.72], HOLD = ME + 1.2;
const SUN = [OUT - 0.3, OUT + 0.62], OVER = [OUT - 0.1, OUT + 0.5], TURN = OUT + 0.62, DRY = [OUT + 0.55, OUT + 1.65], BACK = [OUT + 0.75, OUT + 1.7];

export default function make(kit: Kit): Take {
  const words = highlights.map((h) => writing(h.big)), air = new Air(), lens = new Lens(air, kit.phone);
  const other = new PerspectiveCamera(30, 1, 0.006, 400), blank = new Scene(), shot = kit.target(0.5), base = kit.target(0.5), spare = kit.target(0.1), still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Her, behind the glass.
  const me = kit.picture(photo) as Texture; me.premultiplyAlpha = true; const glass = new Glass(), G = glass.u; G.tMe.value = me; kit.insert(glass); kit.insert(lens);
  const part = (n: string) => kit.part(n), panel = part("me"), labels = ["hi", "word0", "word1", "word2", "word3"].map(part), rows = ["row0", "row1", "row2", "row3", "row4"].map(part);

  // The hold: a slow breath backwards from her face, never more than a drift.
  const held = curve([...OPEN, [2.75, 0.13, 1.41, 0.66, 0, 1.3, -0.7, 31.5], [4.2, 0.11, 1.43, 0.8, 0, 1.35, -0.7, 32.5], [SWAP, 0.05, 1.455, 1.18, 0, 1.385, -0.7, 33.3], [TURN + 0.5, 0.0, 1.46, 1.34, 0, 1.39, -0.7, 33.8]]);
  const home = curve([[TURN - 0.4, 0.44, 1.52, -2.2, -0.04, 1.4, 0, 39.5], [cut.length, ...HOME]]);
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
  let poster: MeshStandardMaterial | undefined;
  kit.room.root.traverse((o) => { if (o instanceof Mesh && o.geometry instanceof PlaneGeometry && Math.abs(o.geometry.parameters.width - 0.42) < 1e-6) poster = o.material as MeshStandardMaterial; });

  let primed = 0, last = -1, bx = 0, by = 0, bt = 0; const mug = new Vector3(), at = new Vector2(), size = new Vector2();
  addEventListener("pointermove", (e) => { glass.touch(e.clientX / kit.size.w, 1 - e.clientY / kit.size.h); const n = performance.now(), dt = Math.max(8, n - bt) / 1000; if (n - bt < 200) air.blow(e.clientX / kit.size.w, 1 - e.clientY / kit.size.h, (e.clientX - bx) / kit.size.h / dt, (by - e.clientY) / kit.size.h / dt); bx = e.clientX; by = e.clientY; bt = n; }, { passive: true });

  /** How well the steam holds each word: gathers slowly, rests, lets go. */
  const form = (i: number, t: number) => ease(t, FACTS[i] - 1.2, FACTS[i] - 0.38) * (1 - ease(t, FACTS[i] + 0.42, FACTS[i] + 1.16));
  const front = (t: number, alone = false) => {
    kit.open(t, held(t)); const rest = ease(t, 2.72, 3.1); if (rest > 0) { kit.girl.pose({ sip: ramp(t, 1.5, 2.05) * (1 - ramp(t, 2.25, 2.8)), shut: rest, dive: 0, t: kit.clock, turn: 0.16 }); kit.girl.head.rotation.x += 0.13 * rest; } // she looks down into the mug, eyes closed
    kit.light(ease(t, FACTS[0] + 0.3, FACTS[3] + 0.3) * 0.82); kit.girl.root.visible = !alone;
  };
  const end = (t: number) => { kit.girl.root.visible = true; kit.close(home(t), ramp(t, cut.end - 1.2, cut.end)); };

  // Where she sits, how the hand moves, and what the finger writes: all laid out against the page, so words and glass agree at any size.
  let arcs: Sweep[] = [], drops: { x: number; y: number; r: number; rest: number; wait: number }[] = []; const times = [[0, 0.36], [0.4, 0.56], [0.54, 0.7], [0.69, 0.83], [0.82, 0.97]];
  const plan = () => {
    const { w, h, tall } = kit.size, a = w / h, top = panel?.offsetParent?.getBoundingClientRect(), box = (e: HTMLElement | null) => { const r = e!.getBoundingClientRect(); return { x: r.left - (top?.left ?? 0), y: r.top - (top?.top ?? 0), w: r.width, h: r.height }; }; if (!panel || labels.some((l) => !l)) return;
    // On a phone she and the wiped patch fill whatever room the words leave above them, so a short screen never puts writing on her face.
    const bar = 46 / h, room = tall ? clamp((box(labels[0]).y / h - bar) / 0.3975, 0.4, 1.25) : 1, drop = (y: number) => 1 - bar - (0.9455 - y) * room, wide0 = tall ? a / 0.462 / room : 1, H = tall ? 0.57 * room : 1.13, W = H * 0.75, cx = tall ? a * 0.5 : Math.min(a * 0.285, 0.5), low = tall ? drop(0.474) : -0.07; G.uMe.value.set(cx - W * 0.527, low, W, H); G.uFace.value.set(cx, low + H * 0.6, W * 0.24, H * 0.24);
    arcs = tall ? [{ x: cx + 0.02, y: -0.288, r: 1.14, half: 0.118, a: 1.75, b: 1.43 }, { x: cx - 0.01, y: -0.288, r: 0.975, half: 0.112, a: 1.4, b: 1.77 }, { x: cx + 0.01, y: -0.288, r: 0.9, half: 0.055, a: 1.73, b: 1.44 }].map((s) => ({ x: s.x, y: drop(s.y), r: s.r * room, half: s.half * room, a: Math.PI / 2 + (s.a - Math.PI / 2) * wide0, b: Math.PI / 2 + (s.b - Math.PI / 2) * wide0 }))
      : [{ x: cx + 0.13, y: -0.66, r: 1.36, half: 0.232, a: 1.955, b: 1.515 }, { x: cx + 0.04, y: -0.66, r: 0.96, half: 0.27, a: 1.5, b: 2.02 }, { x: cx, y: -0.66, r: 0.72, half: 0.13, a: 1.95, b: 1.42 }];
    arcs.forEach((s, i) => G.uArc.value[i].set(s.x, s.y, s.r, s.half));
    const notes: Note[] = labels.map((l, i) => { const b = box(l), text = l!.textContent!.trim(), digits = /\d/.test(text), high = i ? (digits ? 1.5 : 1.95) : 1.95, size = Math.min((b.h * (digits ? 0.66 : 0.8)) / high, b.w / wide(text)); return { text, x: b.x, y: b.y + b.h * (i ? 0.72 : 0.84), size, r: i ? Math.max(tall ? 1.3 : 2, size * 0.082) : size * 0.088, from: times[i][0], to: times[i][1], drips: i ? undefined : [0, 0, 0, 0, 0, 0, size * 0.55, 0, 0] }; });
    G.tInk.value?.dispose(); G.tInk.value = ink(notes, w, h, tall ? 2 : Math.min(1.5, Math.max(1, 1500 / w))); kit.renderer.initTexture(G.tInk.value);
    // Drops keep well clear of her face and of the words.
    drops = (tall ? [[a - 0.009, 0.58, 0.007]] : [[0.045, 0.93, 0.0105], [a * 0.52, 0.99, 0.0105], [a * 0.978, 0.93, 0.0095]]).map(([x, y, r], i) => ({ x, y, r, rest: 0.25 + 0.13 * i, wait: i * 3.7 }));
  };
  void document.fonts.ready.then(() => size.set(0, 0));
  const pane = (t: number) => {
    const s = still && t > FACTS[3] + 0.5 && t < OUT ? HOLD : t, on = s > FOG[0] - 0.05 && s < DRY[1] + 0.05; glass.enabled = on; if (!on) return;
    G.uT.value = kit.clock; G.uDay.value = uDay(s); G.uFog.value = ramp(s, FOG[0], FOG[1]); G.uDry.value = ramp(s, DRY[0], DRY[1]) * 1.25; G.uOn.value = ease(s, SWAP - 0.28, SWAP + 0.28) * (1 - ease(s, TURN - 0.2, TURN + 0.1)); G.uBack.value = ramp(s, OVER[0], OVER[1]); G.uSun.value = ramp(s, SUN[0], SUN[1]);
    arcs.forEach((q, i) => { const k = ramp(s, HAND[i][0], HAND[i][1]); G.uGo.value[i].set(q.a, q.b, k > 0 ? Math.max(0.0001, k) : 0, 3.7 * (i + 1)); });
    const wrote = clamp((s - WRITE[0]) / (WRITE[1] - WRITE[0])) * 1.3; G.uInk.value = wrote || -1;
    rows.forEach((r, i) => { if (!r) return; const a = i < 4 ? times[i + 1][0] + 0.05 : 0.98, k = ease(wrote, a, a + 0.18); r.style.setProperty("--in", k.toFixed(3)); });
    for (let i = 0; i < DROPS; i++) { const d = drops[i], o = G.uDrop.value[i]; if (!d) { o.w = 0; continue; } const T = 17, c = (kit.clock + d.wait) % T, fall = c < 2 ? 0 : (c - 2) * 0.035 + 0.06 * Math.floor((c - 2) / 1.9) * ease(((c - 2) % 1.9) / 1.9, 0, 0.3) + 0.035 * Math.floor((c - 2) / 1.9); G.uTop.value[i] = d.y; o.set(d.x, d.y - fall, d.r * ease(c, 0, 1.6), ease(s, FOG[1] - 0.1, FOG[1] + 0.3) * (1 - ease(c, T - 2, T)) * (1 - G.uBack.value)); }
  };

  return { scenes: [kit.world], draw(t) {
    const { w, h, tall } = kit.size; if (size.x !== w || size.y !== h) { size.set(w, h); air.size(w, h); plan(); } pane(t);
    const soft = ramp(t, BLUR[0], BLUR[1]) * (1 - 0.14 * ramp(t, SWAP, ME)) * (1 - ramp(t, BACK[0], BACK[1])); lens.radius = soft * soft * SOFT * (tall ? 0.8 : 1);
    poster?.color.setScalar(mix(1, 0.16, soft));
    // Which picture, and which one it is turning into. The glass is white with fog, or with sunrise, whenever they meet.
    const one = ease(t, SWAP - 0.28, SWAP + 0.28), two = ease(t, TURN - 0.25, TURN + 0.2); lens.next = null; lens.fade = 0;
    if (t < TURN + 0.2) { const k = one > 0 && one < 1 ? one : two; if (k > 0) { if (two > 0) end(t); else front(t, true); through(other); kit.film(kit.world, other, shot); lens.next = shot.texture; lens.fade = k; } front(t, one === 1); } else end(t);
    // Once nothing is in focus there is no point drawing it finely: a half-size picture goes through the lens instead.
    const far = lens.radius * h > 9; if (far) { kit.film(kit.world, kit.cam, base); lens.from = base.texture; } else lens.from = null;

    // The steam.
    const amount = ease(t, 2.55, 3.4) * (1 - ease(t, FACTS[3] + 0.9, FACTS[3] + 1.36)), on = amount > 0.002; lens.enabled = soft > 0.001 || on || !!lens.next; lens.shade = soft * Math.max(amount, 0.8 * (1 - ease(t, SUN[0], SUN[1])) * ease(t, FACTS[3], FACTS[3] + 0.6)); lens.day = uDay(t);
    if (!on) { last = -1; air.uniforms.uAmt.value = 0; } else {
      let b = 0; while (b < 3 && t > FACTS[b] + 0.66) b++; const a = b ? b - 1 : 0, f = b ? form(a, t) : 0;
      kit.girl.mug.getWorldPosition(mug); mug.y += 0.05; mug.project(kit.cam); at.set(clamp(mug.x / 2 + 0.5, 0.2, 0.8), clamp(mug.y / 2 + 0.5, -0.015, 0.4));
      const ask = { a, b, fa: f, fb: form(b, t), y: tall ? 0.6 : 0.565, cap: (x: (typeof words)[number]) => Math.min(tall ? 0.15 : 0.275, ((tall ? 0.88 : 0.64) * w) / h / x.width), mug: at, puff: ease(t, 2.6, 3.4) * (1 - 0.62 * ease(t, 3.6, 4.4)) * (1 - ease(t, FACTS[3] + 0.5, FACTS[3] + 1)), dawn: uDay(t), clock: kit.clock, amount };
      if (still) air.tick(kit.renderer, words, { ...ask, clock: 40 + t }, 1 / 30, 150); else air.tick(kit.renderer, words, ask, last < 0 ? 1 / 60 : Math.min(1 / 30, Math.max(0.001, kit.clock - last))); last = kit.clock;
    }
    glow(kit.cam, uDay(t), 1 - two, soft);
    if (primed < 2 && ++primed === 2) { air.uniforms.tM0.value = air.uniforms.tM1.value = words[0].map; kit.film(kit.world, kit.cam, shot); air.tick(kit.renderer, words, { a: 0, b: 0, fa: 0, fb: 0, y: 0.5, cap: () => 0.2, mug: at, puff: 0, dawn: 0, clock: 0, amount: 0 }, 0.001); lens.prime(kit.renderer, shot, spare); glass.prime(kit.renderer, shot, spare); }
    kit.show(far ? blank : kit.world, mix(0.26, 0.2, soft));
  } };
}
const uDay = (t: number) => ease(t, FACTS[0] + 0.3, FACTS[3] + 0.3) * 0.9;
