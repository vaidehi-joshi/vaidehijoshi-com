import { Matrix4, PerspectiveCamera, Scene, Vector3, Vector4 } from "three";
import herUrl from "../../assets/me/depends-her.webp?url";
import { cuts } from "./cuts";
import { makeHall, makeSolid, makeUniforms } from "./depends-solid";
import { BUST, measure, spans, wide } from "./depends-words";
import { clamp, curve, ease, HOME, mix, OPEN, ramp, type Kit, type Take } from "./kit";

const RAD = Math.PI / 180, cut = cuts.depends;
/** Her room turns out to be a picture on the front of something, and at the end the other way round. */
const IN = 3.1, OUT = cut.end - 0.9;
/** The places to stand, a quarter turn apart: her room, four words, her, her room again. In each the sculpture says something else. */
const AT = [IN, ...cut.facts, cut.me[0] + 0.5, OUT], FAR = [12, 15, 15, 15, 15, 12, 12], KIND = [2, 0, 0, 0, 0, 1, 2], turn = (s: number) => (1 - s) * 90;
/** We slow down in each from `FROM` to `TILL`, longest with her. A word falls into place at `ON`, just before its caption; then we drift on, very slowly, and it gets its body back: a little of its sides, and the next word already carved into them. */
const STAY = 0.34, SLOW = 0.42, word = (i: number) => KIND[i] === 0, FROM = AT.map((t, i) => t - (word(i) ? SLOW : STAY)), TILL = AT.map((t, i) => t + (i === 5 ? 1.15 : word(i) ? SLOW : STAY)), ON = AT.map((t, i) => (word(i) ? t - 0.28 : t));
/** The light moves as the night goes: moon from the upper right, the blue hour, the first warmth, and dawn coming in low from the left, where her window is. For each place: the colour on the wall, the colour on the stone, where that lamp stands (right, up, in front), how its shadow slides and how long it is drawn, and the glow along the floor (from which side, how much). */
const LIGHT = [
  { wall: [0, 0, 0], stone: [0, 0, 0], from: [3, 2, 6], throw: [0, 0.03, 1], dawn: [-5, 0] },
  { wall: [0.70, 0.62, 0.76], stone: [0.80, 0.90, 1.24], from: [5.0, 2.9, 4.8], throw: [-0.10, 0.05, 1], dawn: [-6, 0] },
  { wall: [0.47, 0.43, 0.62], stone: [0.66, 0.72, 1.06], from: [5.2, 2.2, 4.8], throw: [-0.14, 0.03, 1.08], dawn: [-6, 0.05] },
  { wall: [0.78, 0.52, 0.74], stone: [1.06, 0.82, 0.78], from: [-5.8, 2.6, 3.6], throw: [0.14, 0.02, 1.18], dawn: [-6, 0.28] },
  { wall: [0.84, 0.50, 0.62], stone: [1.42, 0.90, 0.56], from: [-7.0, 1.7, 2.0], throw: [0.26, 0, 1.4], dawn: [-5.8, 0.6] },
  { wall: [0.96, 0.68, 0.72], stone: [1.2, 0.82, 0.60], from: [-5.6, 1.6, 4.6], throw: [0.03, 0.03, 1.02], dawn: [-6.5, 0.5] },
  { wall: [0, 0, 0], stone: [0, 0, 0], from: [-3, 2, 6], throw: [0, 0.03, 1], dawn: [-5, 0] },
];

/** It depends: one sculpture, and what it says depends on where you stand. */
export default function make(kit: Kit): Take {
  // The stone costs the same for every pixel and smooths its own edges, so on sharp screens a few pixels less are not seen but leave room to spare.
  if (!kit.phone) kit.renderer.setPixelRatio(Math.min(kit.renderer.getPixelRatio(), 1.3));
  const field = measure(kit.renderer, kit.phone), u = makeUniforms(field.words, field.bust, kit.picture(herUrl)), scene = new Scene(), cam = new PerspectiveCamera(20, 1, 0.05, 200), picture = kit.target(); u.uPic.value = picture.texture;
  const solid = makeSolid(u); scene.add(makeHall(u), solid);

  const watch = curve([...OPEN, [2.6, 0.2, 1.41, 0.85, 0, 1.27, -0.7, 31], [IN, 0.2, 1.41, 0.85, 0, 1.27, -0.7, 31]]);
  const round = curve([[IN, 90], ...cut.facts.flatMap((t, i) => [[t - SLOW, turn(i + 1) + 1.5], [ON[i + 1], turn(i + 1)], [t, turn(i + 1) - (i === 3 ? 8 : 3.6)], [t + SLOW, turn(i + 1) - (i === 3 ? 15 : 8)]]), [FROM[5], turn(5) + 0.3], [TILL[5], turn(5) - 1.3], [OUT, -450]]);
  // How high above the sculpture we float: highest between two places, nearly level as a word falls into place.
  const mid = (i: number) => (TILL[i] + FROM[i + 1]) / 2; let rise = (_t: number) => [0];
  let shape = "", tallness = (_t: number) => [1], lift = (_t: number) => [0], aside = (_t: number) => [0]; const half = { x: 1, y: 0.4925 };
  /** The picture is cut into upright blocks, the middle one twice as wide so that nobody is cut in half. For her room each block is one end of a letter; for the last one each starts somewhere else in her outline. */
  const blocks = (s: number) => {
    const { tall } = kit.size, n = tall ? 4 : 8, w = half.x / (half.y * 2), one = w / n, m = n / 2; u.uCells.value.set(n, w);
    for (let c = 0; c < n; c++) {
      const i = c < m ? c : c - 1, middle = c === m || c === m - 1, x = middle ? 0 : -w + (2 * c + 1) * one, b = u.uBlock.value[c], put = (from: number, to: number) => b.set(x, middle ? one * 2 : one, (from + to) / 2, (to - from) / 2);
      if (s === 0) { const [a, z] = (tall ? [[1, 2], [3, 3], [0, 0]] : [[0, 0], [2, 2], [1, 1], [3, 3], [0, 0], [2, 2], [1, 1]])[i]; put(spans[0][a][0] - (a === 0 ? 0.3 : 0.07), spans[0][z][1] + (z === 3 ? 0.3 : 0.07)); } else put(-0.6, (tall ? [0.5, 0.2, 0.36] : [0.16, 0.5, 0.3, 0.12, 0.38, 0.22, 0.5])[i]);
    }
  };
  const around = kit.part("around"), sides = [...(around?.children ?? [])].filter((x) => x.tagName === "DIV") as HTMLElement[];
  const plan = () => {
    const { w, h, tall } = kit.size, top = sides[0]?.offsetTop ?? h * 0.48, id = `${w}x${h}x${tall ? top : 0}`; if (id === shape) return; shape = id; const aspect = w / h; half.x = half.y * aspect; u.uPicS.value.set(half.x, half.y, 1, 1);
    // How many capitals fit in the height of the picture, so that each word has its place. On phones she stands between the menu and the words.
    const fit = (i: number) => Math.max((wide[i] * 2) / ((tall ? 0.86 : 0.62) * aspect), tall ? 4.4 : 2.9), all = [0, 1, 2, 3].map(fit), room = Math.min(top - 76, w * 1.05), her = tall ? h / room : 1.5, high = tall ? 0.1 : 0.075, up = tall ? 0.5 - (top - 16 - room / 2) / h : -0.02;
    const heights = [2.6, 5.6, 3.6, 4.6, 2.3].map((v) => v * (tall ? 1.5 : 1)); rise = curve([[IN, 0], [mid(0), heights[0]], ...cut.facts.flatMap((t, i) => [[ON[i + 1], i === 3 ? 0.15 : 0.35], [t, i === 3 ? 1.8 : 1.1], [TILL[i + 1], i === 3 ? 2.4 : 2], [mid(i + 1), heights[i + 1]]]), [FROM[5], 0], [TILL[5], 0], [mid(5), 1.6], [OUT, 0]]);
    // Seen at an angle the sculpture is wider, and its near side hangs over. Look where its corners fall at time t, standing on place i or between i and i + 1, to keep it in the middle and as large as the picture allows.
    const deep = [half.x, ...wide, BUST / 2], corners = (t: number, i: number) => {
      const a = round(t)[0] * RAD, y = rise(t)[0], d = FAR[i + 1], f = Math.sqrt(d * d - y * y), s = turn(i) * RAD, xs = [-1, 1].flatMap((x) => [-1, 1].map((z) => { const A = deep[i] * x, B = deep[i + 1] * z, px = A * Math.cos(s) + B * Math.sin(s), pz = B * Math.cos(s) - A * Math.sin(s); return (px * Math.cos(a) - pz * Math.sin(a)) / (1 - ((px * Math.sin(a) + pz * Math.cos(a)) * f) / d / d); }));
      return [Math.min(...xs), Math.max(...xs)];
    }, need = (t: number, i: number, part: number) => { const [lo, hi] = corners(t, i); return (hi - lo) / (part * aspect); }, off = (t: number, i: number, see: number) => { const [lo, hi] = corners(t, i); return -(hi + lo) / 2 / (see * aspect); };
    const held = all.map((v, i) => (tall ? Math.max(v, need(cut.facts[i], i + 1, 0.94)) : v)), between = [0, 1, 2, 3].map((i) => (i || tall ? Math.max(need(mid(i), i, tall ? 0.98 : 0.68), tall ? 3.4 : 2.5) : all[0] * (aspect > 1.85 ? 0.74 : 0.62)));
    tallness = curve([[IN, 0.985], [mid(0), between[0]], ...held.flatMap((v, i) => [[FROM[i + 1], v], [TILL[i + 1], v * 0.985], [mid(i + 1), i < 3 ? between[i + 1] : mix(v, her, 0.4) * 1.1]]), [FROM[5], her], [TILL[5], her * 0.985], [OUT, 0.985]]);
    lift = curve([[IN, 0], [FROM[1], high], [TILL[4], high], [FROM[5], up], [TILL[5], up], [OUT, 0]]);
    aside = curve([[IN, 0], [mid(0), tall ? off(mid(0), 0, between[0]) : 0], ...held.flatMap((v, i) => [[ON[i + 1], 0], [cut.facts[i], off(cut.facts[i], i + 1, v)], [TILL[i + 1], off(TILL[i + 1], i + 1, v)], ...(i < 3 ? [[mid(i + 1), off(mid(i + 1), i + 1, between[i + 1])]] : [])]), [FROM[5], 0], [OUT, 0]]);
  };
  const warm = new Vector3(1.0, 0.70, 0.42), fair = new Vector3(1.0, 0.82, 0.62), cool = new Vector3(0.52, 0.46, 0.72), left = new Vector3(0.60, 0.48, 0.86), lamp = new Vector3(1.10, 0.76, 0.48), day = curve([[IN, 0], [AT[2], 0.08], [AT[3], 0.4], [AT[4], 0.85], [AT[5], 1], [OUT, 0.8]]), home = (_t: number) => kit.close(HOME, 1);

  const studio = (t: number) => {
    plan(); let n = 0; ON.forEach((a, i) => { if (Math.abs(t - a) < Math.abs(t - ON[n])) n = i; }); const a = round(t)[0], away = (s: number) => Math.abs(a - turn(s)) / 90, slot = (s: number) => (s % 2) * 2 + ((s >> 1) & 1);
    // While we stand in one place, the cut we can't see from here is swapped for the next: first the new one grows inside, then the old one goes.
    const quick = n === 4 ? 0.1 : word(n) ? 0.13 : STAY * 0.8, k = clamp((t - ON[n] + quick) / (quick * 2)), old = ease(k, 0.5, 1) * 0.5, young = (1 - ease(k, 0, 0.5)) * 0.5, now: [number, number][] = [[n, 0]]; u.uGone.value.fill(9);
    if (n > 0 && k < 1) now.push([n - 1, old]); if (n < 6 && k > 0) now.push([n + 1, young]);
    for (const [s, gone] of now) {
      const i = slot(s), slack = 1 + [0.5, 0.27, 0.27, 0.27, 0.27, 0.12, 0.2][s] * ease(away(s), 0.05, 0.85); u.uV.value[i].set(Math.sin(turn(s) * RAD), Math.cos(turn(s) * RAD), FAR[s], 1 / slack); u.uKind.value[i] = KIND[s]; u.uGone.value[i] = gone; if (KIND[s] === 0) u.uM.value[i].set(+(s === 1), +(s === 2), +(s === 3), +(s === 4)); if (KIND[s] === 2) blocks(s);
    }
    // One lamp on each place. It comes up while we are still on our way and cools down once we have left.
    u.uDay.value = day(t)[0]; const other = clamp(t < ON[n] ? n - 1 : n + 1, 0, 6); for (const s of [n, other]) {
      const e = s % 2, d = (turn(s) - a) / 90, L = LIGHT[s], on = d < 0 ? 1 - ease(-d, 0.5, 0.97) : 1 - ease(d, 0.25, 0.85), past = ease(d, 0.12, 0.6), v = u.uV.value[slot(s)]; u.uSpot.value[e] = slot(s);
      u.uLamp.value[e].fromArray(L.wall).multiplyScalar(on); u.uKeyC.value[e].fromArray(L.stone).lerp(lamp, ease(-d, 0.12, 0.45) * 0.85).lerp(left, past * 0.85).multiplyScalar(on * (s === 5 ? 1 - 0.85 * ease(d, 0.02, 0.3) : 1 - 0.4 * past) * mix(1, 0.82, ease(-d, 0.11, 0.42))); if (s === 0 || s === 6) u.uKeyC.value[e].setScalar(0);
      /* In a turn it stands in the spot itself, so that it lights its own word and nothing of the other; as we arrive it slides to the side and rakes. */ const [x, y, z] = L.from.map((v, i) => mix(v, [0, 0.9, 11][i], ease(Math.abs(d), 0.11, 0.42))); u.uKey.value[e].set(v.x * z + v.y * x, y, v.y * z - v.x * x); u.uThrow.value[e].fromArray(L.throw); u.uAll.value[e] = mix(0.75, 0.08, ease(Math.abs(d), 0.1, 0.35)); u.uDawn.value[e].set(L.dawn[0], L.dawn[1] * on * (1 - 0.55 * ease(Math.abs(d), 0.15, 0.5)));
      if (s === 5) u.uFace.value.copy(fair).lerp(d < 0 ? warm : cool, d < 0 ? ease(-d, 0, 0.5) : ease(d, 0.06, 0.55)).multiplyScalar(on * 0.95 * (1 + 0.12 * (1 - ease(Math.abs(d), 0, 0.12)))); u.uPaint.value[e] = s === 0 ? 1 - ease(away(0), 0.8, 0.95) : s === 5 ? ease(away(4), 0.1, 0.2) : s === 6 ? ease(away(5), 0.02, 0.1) : 0; u.uExact.value[e] = 1 - ease(Math.abs(d), 0.005, 0.03); u.uPool.value[e] = s === 5 ? 1.6 : 1;
    }
    const still = 1 - ease(Math.min(...AT.map((_, s) => away(s))), 0.01, 0.16); u.uCalm.value = still;  const room = n > 3 ? away(6) : away(0); u.uWrap.value = mix(0.0001, 0.3, ease(room, 0.02, 0.3)); u.uRound.value = mix(0.001, 0.022, ease(room, 0.0, 0.25)); u.uPicLit.value = ease(room, 0, 0.5);
    const size = (s: number) => (KIND[s] === 0 ? wide[s - 1] : KIND[s] === 1 ? BUST / 2 : half.x), foot = mix(size(Math.max(0, n - 1)), size(Math.min(6, n + 1)), ease(k, 0, 1)); if (n % 2) u.uFoot.value.set(size(n), foot); else u.uFoot.value.set(foot, size(n));
    const reach = (e: number) => Math.max(...now.filter(([s]) => s % 2 === e).map(([s]) => size(s))); u.uBox.value.set(reach(1) * 1.19 + 0.1, 0.82, reach(0) * 1.19 + 0.1);

    const i = clamp(Math.floor(AT.findIndex((x) => x > t) < 0 ? 5 : AT.findIndex((x) => x > t) - 1), 0, 5), g = ramp(t, TILL[i], FROM[i + 1]), far = mix(FAR[i], FAR[i + 1], g), y = rise(t)[0], flat = Math.sqrt(far * far - y * y), see = tallness(t)[0];
    kit.aim([Math.sin(a * RAD) * flat, y, Math.cos(a * RAD) * flat, 0, 0, 0, (2 * Math.atan(see / 2 / far)) / RAD], { cam, near: 0.05, ox: aside(t)[0], oy: lift(t)[0], sway: 0.1 * ease(room, 0, 0.3) });
    u.uPx.value = (2 * Math.tan((cam.fov / 2) * RAD)) / kit.size.px.y; kit.show(scene, 0.26, cam);
  };

  // Her words hang in the room too, each block at its own depth, drawn so that from her spot they line up as one page.
  const hung = [...(around?.querySelectorAll<HTMLElement>("[data-far]") ?? [])].map((el) => ({ el, far: Number(el.dataset.far), x: 0, y: 0 })), all = new Matrix4(), spot = [new Vector4(), new Vector4(), new Vector4()]; let laid = "", held = "", beat = 0;
  const words = (t: number) => {
    if (!around || t < cut.me[0] - 0.6 || t > cut.me[1] + 0.1) return; const { w, h } = kit.size, see = tallness(AT[5])[0], m = see / h, id = `${w}x${h}x${hung[0].el.offsetHeight}`;
    if (id !== laid) { laid = id; around.style.setProperty("--her", `${((BUST / see) * h).toFixed(0)}px`); for (const b of hung) { let x = b.el.offsetWidth / 2, y = b.el.offsetHeight / 2; for (let e: HTMLElement | null = b.el; e && e !== around; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; } b.x = x - w / 2; b.y = y - h / 2; } }
    const a = turn(5) * RAD, sin = Math.sin(a), cos = Math.cos(a), D = FAR[5], low = kit.size.tall ? Math.abs(round(t)[0] - turn(5)) * 4.2 : 0; /* on phones they wait a little lower, clear of her, until we are there */ all.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    for (const b of hung) {
      const far = kit.size.tall ? mix(1, b.far, 0.06) : b.far, d = D * far, k = m * far, /* closer together on phones, where they stand one below the other */ back = D - d, X = b.x * k, Y = -(b.y + low + lift(AT[5])[0] * h) * k; spot[0].set(cos * k, 0, -sin * k, 0); spot[1].set(0, -k, 0, 0); spot[2].set(sin * back + cos * X, Y, cos * back - sin * X, 1);
      const c = spot.map((v) => { v.applyMatrix4(all); return [v.x * w * 0.5 - b.x * v.w, -v.y * h * 0.5 - b.y * v.w, v.w]; }), n = 1 / c[2][2], f = (i: number, j: number) => (c[i][j] * n).toFixed(7);
      b.el.style.transform = `matrix3d(${f(0, 0)},${f(0, 1)},0,${f(0, 2)},${f(1, 0)},${f(1, 1)},0,${f(1, 2)},0,0,1,0,${f(2, 0)},${f(2, 1)},0,1)`;
    }
  };

  return {
    scenes: [kit.world, scene],
    draw(t) {
      if (t < IN) { kit.open(t, watch(t)); return kit.show(kit.world, 0.26); }
      if (t >= OUT) { home(t); return kit.show(kit.world, 0.26); }
      // Her room, alive, as the picture on the blocks. The smaller it looks, the fewer pixels it needs, and fewer across when we see it at a slant.
      // Past half a turn only slivers of the first room are left and nothing in it moves, so the last picture of it will do.
      const first = t < AT[3], off = Math.abs(round(t)[0] - turn(first ? 0 : 6)), id = `${kit.size.px.x}x${kit.size.px.y}`; if (off < 88 && !(first && off > 45 && held === id)) { plan(); held = first ? id : ""; const k = clamp(1.25 / tallness(t)[0], 0.3, 1), kx = k * clamp(Math.cos(off * RAD) * 1.2, 0.35, 1), { x, y } = kit.size.px; for (const r of [picture.viewport, picture.scissor]) r.set(0, 0, Math.round(x * kx), Math.round(y * k)); picture.scissorTest = true; u.uPicS.value.z = kx; u.uPicS.value.w = k; if (first) kit.open(t, watch(t)); else home(t); const sun = kit.renderer.shadowMap; sun.autoUpdate = false; sun.needsUpdate = beat++ % 3 === 0; /* shadows in there can lag a little */ kit.film(kit.world, kit.cam, picture); sun.autoUpdate = true; }
      studio(t); words(t);
    },
  };
}
