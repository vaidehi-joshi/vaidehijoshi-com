import { Group, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry, Scene, type ShaderMaterial, Vector2, Vector3 } from "three";
import { highlights } from "../../data/works";
import { makeEllie } from "../film/ellie";
import { cuts } from "./cuts";
import { canvas, contact, ink, label, living, makeHall, moulding, RIM } from "./frame-hall";
import { makeSalon, type Plan } from "./frame-salon";
import { clamp, curve, ease, HOME, mix, OPEN, ramp, type Kit, type Take } from "./kit";
import { word } from "./letters";

/** The pictures that go with the four numbers, and their proportions. */
const WORKS: [string, number][] = [["walmart", 1.48], ["clothverse", 1360 / 1040], ["intrax", 0.8], ["realfast", 1360 / 1040]], FACE = 0.8;
const FOV = 30, TAN = 2 * Math.tan((FOV * Math.PI) / 360);
/** The living pictures are shot a touch wide, so they can still be moving when their frame leaves the screen. */
const WIDE = 1.06;
/** How far the camera still drifts at a stop, as a share of the view. */
const DRIFT = 0.018;
/** The wall about her: how far the camera steps back to see all of it, and how close it then walks along it. */
const BACK = 1.085, LEAN = 1.25;

/** Her window turns out to be a painting. Walk past four more, and into the last one. */
export default function make(kit: Kit): Take {
  const cut = cuts.frame, hall = makeHall(kit.env, kit.phone), live = kit.target(), small = kit.target(0.64), mirror = kit.target(0.5), paws = kit.target(0.4); hall.mirror.tWall.value = mirror.texture; hall.mirror.tDog.value = paws.texture; live.texture.generateMipmaps = true; live.texture.minFilter = LinearMipmapLinearFilter; small.samples = live.samples; // hanging on the wall, a living picture needs far fewer pixels
  const inside = curve([...OPEN, [2.75, 0.14, 1.4, 0.68, 0, 1.28, -0.7, 32], [4.5, 0.3, 1.43, 2.05, 0.02, 1.32, -0.65, 31.5]]), ME = cut.me[0] + 0.3, /** When the camera walks on from her. */ GO = cut.me[1] - 1.45, outside = curve([[GO + 0.1, ...HOME.slice(0, 6), 43], [GO + 3.0, ...HOME]]), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const hang = (m: ShaderMaterial) => { const root = new Group(), face = new Mesh(new PlaneGeometry(1, 1), m), rim = new Mesh(moulding(1, 1), hall.gilt); face.position.z = 0.022; rim.castShadow = rim.receiveShadow = true; root.add(face, rim); hall.scene.add(root); let was = ""; let across = 1; return { root, material: m, /** Its width. */ wide: () => across, at(x: number, y: number, w: number, h: number, k = 1) { root.position.set(x, y, 0); across = w; const id = `${w.toFixed(3)} ${h.toFixed(3)} ${k}`; if (id === was) return; was = id; face.scale.set(w, h, 1); rim.geometry.dispose(); rim.geometry = moulding(w, h, undefined, k); } }; };
  const first = hang(living(live.texture)), last = hang(living(live.texture)), pics = WORKS.map(([id]) => hang(canvas(kit.picture(kit.art[id])))), face = hang(canvas(kit.picture(kit.art.artist)));
  const salon = makeSalon(kit, hall, face), me = kit.part("me");
  const words = highlights.map((h) => { const w = word(h.big, { depth: 0.085, bevel: 0.01, round: 3, smooth: 16 }), m = new Mesh(w.geometry, ink()); w.geometry.computeBoundingBox(); m.castShadow = true; hall.scene.add(m); return { m, wide: 1, left: w.geometry.boundingBox!.min.x, right: w.geometry.boundingBox!.max.x }; });
  const cards = [label("Girl with a Coffee Cup", "Coffee, still warm"), label("The Same Girl, One Sip Later", "Coffee, going cold")]; cards.forEach((c) => hall.scene.add(c));
  const ellie = makeEllie(kit.phone); { ellie.root.scale.setScalar(1.75); ellie.root.traverse((o) => { o.castShadow = false; o.layers.set(1); const m = (o as Mesh).material; if (m instanceof MeshStandardMaterial) m.color.multiplyScalar(0.6); }); const neck = ellie.root.children.find((o) => o.position.x === -0.1 && o.position.y === 0.069); neck?.rotation.set(kit.phone ? -0.58 : -0.36, kit.phone ? -0.8 : -1.0, 0.05); /* she looks up at the portrait */ const c = contact(0.5, 0.34); c.position.set(0, 0.003, 0.02); c.layers.set(1); ellie.root.add(c); hall.scene.add(ellie.root); kit.cam.layers.enable(1); } // layer 1: the floor doesn't mirror it

  // Where everything hangs. Worked out again whenever the window changes shape.
  let shape = "", P = 1, view = 1, eye = 1, centre = 1, X: (t: number) => number[] = () => [0], S: (t: number) => number[] = () => [1], Y: (t: number) => number[] = () => [1], Z = 1, sunrise = 0, centres: number[] = [], pools: { lamp: number; x: number; near: number; wait: number; on: ShaderMaterial[] }[] = []; const notes = highlights.map(() => new Vector3()), title = new Vector3(), more = new Vector3(), skills = new Vector3(), awards = new Vector3();
  const plan = () => {
    const { w, h, tall } = kit.size, id = `${w}x${h}`; if (id === shape) return; shape = id; const a = w / h, stops: number[] = []; let track: number[][] = [], zoom: number[][] = [];
    if (tall) {
      view = Math.max(5.2, 2.72 / a); eye = view * 0.4; P = view * 0.64; centre = eye + view * 0.02; const seen = view * a, edge = -seen / 2 + (20 / h) * view, step = seen + 0.7, wide = -2 * edge;
      first.at(0, centre, P * a, P); stops.push(0); let x = P * a * 0.5 + seen / 2 + wide / 2 + 0.55; const cap = Math.min(0.62, wide / (words[0].right - words[0].left)), foot = eye + view * 0.045;
      WORKS.forEach(([, asp], i) => { const pw = Math.min(wide - RIM * 2, 2.05 * asp), ph = pw / asp; pics[i].at(x + edge + RIM + pw / 2, foot + RIM + ph / 2, pw, ph); words[i].wide = (words[i].right - words[i].left) * cap; words[i].m.scale.setScalar(cap); words[i].m.position.set(x + edge - words[i].left * cap, foot - 0.26 - cap, 0.04); notes[i].set(x + edge, foot - 0.26 - cap - 0.16, 0); stops.push(x); x += step; });
      // Four stops along the wall: her, where she studied, what she works with, what she won.
      const u = view / h, k = clamp(Math.min(w / 390, (0.9 * h - 99) / 661), 0.78, 1.5), W = 390 * k, rim = (RIM * 1.4) / u, inner = 350 * k - rim * 2, side = (w - W) / 2;
      const at = (stop: number, px: number) => stop * w * 1.04 + side + px * k, low = Math.max(0, (0.9 * h - 24 - 74 - 661 * k) * 0.42), py = (v: number) => 74 + low + (v - 74) * k, p: Plan = calm
        ? { portrait: [20 + rim + clamp(h - 572, 104, 340) * 0.4, 74 + rim + clamp(h - 572, 104, 340) / 2, clamp(h - 572, 104, 340) * FACE, clamp(h - 572, 104, 340)], cummins: [2000, 300, 205, 308], sanjose: [2400, 300, 205, 308], chart: [2800, 300, 276, 430], box: [3200, 300, 300, 200], medals: [[0, 0, 50], [0, 0, 50]], plates: [[0, 0, 100], [0, 0, 100]], rim: 1.4 }
        : { portrait: [at(0, 195), py(176) + rim + inner / FACE / 2, inner, inner / FACE], cummins: [at(1, 130), py(242), 207 * k, 310.5 * k], sanjose: [at(1, 260), py(576), 207 * k, 310.5 * k], chart: [at(2, 195), py(384), 330 * k, 514 * k], box: [at(3, 195), py(376), 322 * k, 412 * k], medals: [-98, 98].map((y) => [-78 * k, y * k, 72 * k]), plates: [-98, 98].map((y) => [78 * k, y * k, 142 * k]), rim: 1.4 };
      const ox = x - (w / 2) * u, oy = eye + view / 2; salon.hang(p, u, ox, oy); title.set(ox + at(0, 20) * u, oy - py(80) * u, 0); more.set(title.x, oy - (py(176) + rim * 2 + inner / FACE + 24 * k) * u, 0); Z = k;
      const under = (to: Vector3, [cx, cy, pw, ph]: number[], edge: number) => to.set(ox + (cx - pw / 2 - edge + 2 * k) * u, oy - (cy + ph / 2 + edge + 15 * k) * u, 0); under(skills, p.chart, salon.ratio.strip / u); under(awards, p.box, salon.ratio.deep / u);
      ellie.root.scale.setScalar((98 * k * u) / 1.09 / 0.287); ellie.root.position.set(ox + (w / 2 + (112 * k) / 1.09) * u, 0, 0.95); ellie.root.rotation.y = 0.3;
      const mids = [0, 1, 2, 3].map((n) => ox + at(n, 195) * u), e = view * a * DRIFT * 0.7; stops.push(mids[0]); pools = [salon.lit.her, salon.lit.schools, salon.lit.chart, salon.lit.medals].map((on, n) => ({ lamp: [5, 11, 12, 13][n], x: mids[n], near: 0.25, wait: -0.2, on })); const high = eye + view * 0.1; mids.forEach((m, n) => hall.lamps[[5, 11, 12, 13][n]].set(m, 1.55, high, 0));
      sunrise = mids[3] + seen / 2 + (P * a) / 2 + 0.75; last.at(sunrise, centre, P * a, P); stops.push(sunrise); track = [[ME - 0.26, mids[0] - e], [ME + 0.12, mids[0] + e], [ME + 0.66, mids[1] - e], [ME + 0.98, mids[1] + e], [ME + 1.52, mids[2] - e], [ME + 1.84, mids[2] + e], [ME + 2.36, mids[3] - e], [GO, mids[3] + e]]; zoom = []; Y = () => [eye];
      cards[0].position.set((-P * a) / 2 - RIM, centre - P / 2 - 0.3, 0.004); cards[1].position.set(sunrise - (P * a) / 2 - RIM, centre - P / 2 - 0.3, 0.004);
    } else {
      view = Math.max(4.7, 8.36 / a); const H = 1.84, gap = 0.5, top = 2.74, block = 2.75, unit = view / h, edge = clamp(0.04 * w, 20, 72) * unit + view * DRIFT; // the page's own margins, so the longest number lines up under the navigation
      const cap = Math.min(0.94, (view * a - 2 * edge - H * WORKS[0][1] - RIM * 2 - gap) / (words[0].right - words[0].left)); eye = 1.6 + (view - 4.7) * 0.16; P = Math.min(2.5, (view * a * 0.55) / a); centre = 1.82; const seen = view * a;
      first.at(0, centre, P * a, P); stops.push(0); let x = (P * a) / 2, clear = seen / 2 + 0.35;
      WORKS.forEach(([, asp], i) => { const pw = H * asp, nw = (words[i].right - words[i].left) * cap, group = pw + RIM * 2 + gap + Math.max(nw, block), from = Math.max(x + clear + 0, stops[i] + seen / 2 + 0.3), mid = Math.max(from + group / 2, x + seen / 2 + 0.2), l = mid - group / 2, n = l + pw + RIM * 2 + gap; pics[i].at(l + RIM + pw / 2, top - H / 2, pw, H); words[i].wide = nw; words[i].m.scale.setScalar(cap); words[i].m.position.set(n - words[i].left * cap, top + RIM - cap, 0.04); notes[i].set(n, top + RIM - cap - 0.24, 0); stops.push(mid); x = l + group; clear = 0; });
      {
        // The salon wall, set out in pixels of a 1440 by 810 window, then measured onto the plaster. Every gap between two frames is G.
        const V = view * BACK, u = V / h, low = 0.88, wide = V * a, k = h < 600 ? (low * h - 55) / 618 : clamp(Math.min(w / 1440, h / 810), 0.84, 3), air = h < 600 ? 47 : 72 * Math.min(1, k), lift = air + (h < 600 ? 0 : Math.max(0, low * h - 638 * k - air) * 0.5), slack = Math.max(0, 1440 * k - w) * 0.5, eyes = low * V - V / 2;
        const G = 30 * k, W = 1272 * k, T = 515 * k, rim = (RIM * 1.45) / u, slim = salon.ratio.slim / u, strip = salon.ratio.strip / u, deep = salon.ratio.deep / u, RW = (T - 2 * rim) * FACE + 2 * rim, CW = 277 * k, CH = ((CW - 2 * strip) / 276) * 430 + 2 * strip, PW = (W - RW - CW - 3 * G) / 2, PH = (PW - 2 * slim) * 1.5 + 2 * slim, BW = 2 * PW + G, BH = T - PH - G;
        const mid = Math.max(x + seen / 2 + 0.25 + slack * u, stops[4] + seen / 2 + 0.3 + wide * 0.47), L = -W / 2, top0 = lift + 74 * k, left = L + BW / 2, her = L + BW + G + RW / 2, eyesX = W / 2 - CW / 2, m = Math.min((BH - 2 * deep) * 0.42, 42 * k), q = (BW - 2 * deep) / 4, half = m + 65 * k, on = (to: Vector3, px: number, py: number) => to.set(mid + px * u, eyes + V / 2 - py * u, 0);
        salon.hang({ cummins: [L + PW / 2, top0 + PH / 2, PW - 2 * slim, PH - 2 * slim], sanjose: [L + PW * 1.5 + G, top0 + PH / 2, PW - 2 * slim, PH - 2 * slim], portrait: [her, top0 + T / 2, RW - 2 * rim, T - 2 * rim], chart: [eyesX, top0 + CH / 2, CW - 2 * strip, CH - 2 * strip], box: [left, top0 + T - BH / 2, BW - 2 * deep, BH - 2 * deep], medals: [-q, q].map((c) => [c - half + m, 0, m]), plates: [-q, q].map((c) => [c + half - 59 * k, 0, 118 * k]), rim: 1.45 }, u, mid, eyes + V / 2);
        on(title, L - 2 * k, lift); on(more, W / 2 - CW, top0 + T - 46 * k); on(skills, W / 2 - CW + 2 * k, top0 + CH + 12 * k); on(awards, L + 2 * k, top0 + T + 12 * k); Z = k; stops.push(mid);
        const d = wide * DRIFT * 0.35, reach = Math.max(0, W / 2 + 36 * k - w / LEAN / 2) * u, at = P / V, line = (v: number) => eyes + V / 2 - (lift + v * k) * u, closer = line(316);
        if (h < 600) { // a phone on its side: first all of it, then near enough to read, top to bottom and left to right
          const near = 1.8, l = mid + left * u, r = mid + ((her + eyesX) / 2) * u; track = [[ME - 0.26, mid - d], [ME + 0.3, mid], [ME + 0.85, l], [ME + 1.55, l + d], [GO - 0.35, r - d], [GO, r + d]];
          zoom = [[ME - 1.25, P / view], [ME - 0.35, at], [ME + 0.3, at], [ME + 0.85, at * near], [GO, at * near]]; Y = curve([[ME - 1.25, eye], [ME - 0.35, eyes], [ME + 0.3, eyes], [ME + 0.85, line(290)], [ME + 1.1, line(300)], [ME + 1.5, line(440)], [GO - 0.35, line(290)], [GO, line(290)], [GO + 1.3, eye]]);
        } else {
          const walk = slack > 20, close = walk ? eyes : closer; track = walk ? [[ME - 0.26, mid - slack * u - d], [GO - 0.3, mid + slack * u + d]] : [[ME - 0.26, mid - d], [ME + 0.55, mid + d], [ME + 1.3, mid - reach], [GO, mid + reach]];
          zoom = [[ME - 1.25, P / view], [ME - 0.35, at], ...(walk ? [[GO - 0.1, at]] : [[ME + 0.55, at], [ME + 1.35, at * LEAN], [GO, at * LEAN * 1.01]])]; Y = curve([[ME - 1.25, eye], [ME - 0.35, eyes], [ME + 0.55, eyes], [ME + 1.35, close], [GO, close], [GO + 1.3, eye]]);
        }
        // A lamp for every frame on the top row, so each has its own pool of light that falls away on the plaster.
        pools = [{ lamp: 11, x: mid, near: 0.3, wait: 0, on: [salon.lit.schools[0], ...salon.lit.medals] }, { lamp: 13, x: mid, near: 0.3, wait: 0.12, on: [salon.lit.schools[1]] }, { lamp: 12, x: mid, near: 0.3, wait: 0.3, on: salon.lit.chart }, { lamp: 5, x: mid, near: 0.3, wait: 0.55, on: salon.lit.her }]; const high = eyes + V / 2 - (top0 + T * 0.44) * u; hall.lamps[5].set(mid + her * u, (RW / 2) * u * 0.86, high + 0.16, 0); [L + PW / 2, L + PW * 1.5 + G].forEach((c, i) => hall.lamps[[11, 13][i]].set(mid + c * u, (PW / 2) * u * 0.84, high + 0.02, 0)); hall.lamps[12].set(mid + eyesX * u, (CW / 2) * u * 0.84, high, 0);
        ellie.root.scale.setScalar(1.75); ellie.root.position.set(mid + 538 * k * u, 0, 0.76); ellie.root.rotation.y = 0.32; sunrise = mid + Math.max(wide / 2, (W / 2 + 26 * k) * u) + (P * a) / 2 + 0.75;
      }
      last.at(sunrise, centre, P * a, P); stops.push(sunrise); const card = (s: number) => [s + (P * a) / 2 + RIM + 0.2, centre - P / 2 + 0.09, 0.004] as const; cards[0].position.set(...card(0)); cards[1].position.set(...card(sunrise));
    }
    // One lamp for each picture, one for the words beside it. The sunrise needs none.
    const high = tall ? eye + view * 0.24 : 1.9; [first, ...pics, face, last].forEach((q, i) => i === 5 || hall.lamps[i].set(q.root.position.x, q.wide() / 2 + (i ? 0.12 : 0), i ? high : centre + 0.1, 0));
    words.forEach((n, i) => { const x = notes[i].x + n.wide / 2; if (tall) hall.lamps[7 + i].set(x, 1.1, high - 1.7, 0); else hall.lamps[7 + i].set(x, Math.max(1.05, n.wide / 2 + 0.05), high, 0); n.m.material.uniforms.uLamp.value.copy(tall ? hall.lamps[1 + i] : hall.lamps[7 + i]).setX(x); if (tall) n.m.material.uniforms.uLamp.value.z = high - 1.25; });
    hall.sun.set(sunrise, (P * a) / 2, centre, 0); hall.tall.value = P / 2; centres = stops;
    // One path along the wall. It slows at every stop but keeps a little way on, so nothing ever jerks to a halt.
    const d = view * (tall ? a : 1) * DRIFT; X = curve([[4.35, 0], ...cut.facts.flatMap((t, i) => [[t - 0.26, stops[i + 1] - d], [t + 0.26, stops[i + 1] + d]]), ...track, [GO + 1.65, sunrise]]);
    S = curve([[2.95, WIDE], [4.75, P / view], ...(zoom.length ? zoom : [[GO + 0.25, P / view]]), [GO + 2.2, WIDE]]);
  };

  const nav = kit.renderer.domElement.closest<HTMLElement>("[data-film]") ?? document.body, p = new Vector3(), res = new Vector2(), pin = (name: string, at: Vector3) => { p.copy(at).project(kit.cam); kit.pin(name, (p.x * kit.size.w) / 2, (-p.y * kit.size.h) / 2); };
  const nothing = new Scene(); let room = "", cold: (typeof live)[] = [];
  const dawn = (t: number) => ramp(t, GO + 1.85, GO + 2.95);
  /** Film one of the two living pictures. */
  const shoot = (t: number, end: boolean, zoom: number) => { kit.cam.zoom = zoom / WIDE; if (end) kit.close(outside(t), dawn(t)); else kit.open(Math.min(t, 2.8), inside(t)); kit.cam.zoom = 1; };
  return {
    scenes: [kit.world, hall.scene],
    draw(t) {
      // The graphics card makes room for a picture the first time it is drawn into, and that can cost a frame. Do it while nobody is looking: one a frame, and again if the window changes.
      const size = `${live.width}x${live.height}`; if (size !== room) { room = size; cold = [live, small, mirror, paws]; } const next = cold.pop(); if (next) kit.film(nothing, kit.cam, next);
      plan(); const { w, h, tall } = kit.size, s = S(t)[0], end = t > cut.me[0], glow = end ? 0.22 : 0.26;
      if (s >= 1) { nav.style.setProperty("--nav", "1"); shoot(t, end, s); kit.show(kit.world, glow); return; }
      const x = X(t)[0], seen = ((view * w) / h), near = clamp((s - P / view) / (1 - P / view)) * (end ? ease(t, GO + 0.1, GO + 1.5) : 1), half = seen / 2 + (P * w) / h / 2 + 0.6;
      if (Math.abs(x - (end ? sunrise : 0)) < half) { const to = s < 0.62 ? small : live; first.material.uniforms.map.value = last.material.uniforms.map.value = to.texture; shoot(t, end, 1); kit.film(kit.world, kit.cam, to); }
      first.material.uniforms.uRim.value = last.material.uniforms.uRim.value = 1 - ease(near, 0.6, 1);
      const dist = P / (s * TAN), y = mix(Y(t)[0], centre, near), z = dist + 0.022; hall.follow(x, tall ? seen : seen * BACK, 7); ellie.tick(kit.clock); ellie.root.visible = !(tall && calm) && Math.abs(ellie.root.position.x - x) < seen / 2 + 0.6;
      kit.aim([x, y, z, x, y, 0, FOV], { near: 0.4, sway: 0.16 * (1 - ease(near, 0, 0.8)) });
      notes.forEach((n, i) => pin(`fact${i}`, n)); pin("title", title); pin("more", more); pin("skills", skills); pin("awards", awards); salon.glint(tall ? ramp(t, ME + 2.0, GO + 0.5) : ramp(t, ME - 0.25, ME + 1.75)); if (end || t > cut.me[0] - 0.6) { const back = tall ? 1 : s / (P / (view * BACK)); me?.style.setProperty("--z", (Z * back).toFixed(4)); me?.style.setProperty("--title", tall ? "1" : (1 - ease(back, 1.04, 1.2)).toFixed(3)); }
      // The lights come up as you reach each picture, and go down again behind you.
      centres.forEach((c, i) => { if (i > 4) return; const on = 1 - ease(Math.abs(c - x), seen * 0.2, seen * 0.8); hall.lamps[i].w = mix(0.1, 1, on); if (!i) return; hall.lamps[6 + i].w = mix(0.05, 0.72, on); pics[i - 1].material.uniforms.uOn.value = mix(0.18, 1, on); words[i - 1].m.material.uniforms.uLamp.value.w = mix(0.12, 1, on); });
      // The wall about her is dark until you get there. Then its lights come up one after another, the little brass one last.
      for (const { lamp, x: c, near: n, wait, on: what } of pools) { const on = (1 - ease(Math.abs(c - x), seen * n, seen * 0.95)) * ease(t, ME - 1.3 + wait, ME - 0.7 + wait); hall.lamps[lamp].w = mix(0.05, lamp === 5 || !tall ? 1.05 : 0.85, on); for (const m of what) m.uniforms.uOn.value = mix(0.16, 1, on); }
      // The last one is different. The gallery has gone dark, and it is the picture that lights the room.
      const dawning = 1 - ease(sunrise - x, 0, seen * 0.75); hall.sun.w = dawning * mix(0.7, 1, near); nav.style.setProperty("--nav", String(1 - Math.max(ease(s, 0.79, 0.85), tall ? 0 : ease(t, GO + 0.12, GO + 0.36)) * (1 - ease(s, 0.975, 1))));
      // First the wall on its own, small, for the floor to mirror; Ellie too if she is here; then everything.
      const { renderer, cam } = kit, m = hall.mirror; m.uRes.value.copy(renderer.getDrawingBufferSize(res)); m.uBase.value = (p.set(x, 0, 0).project(cam).y + 1) / 2; hall.floor.visible = false; cam.layers.disable(1); kit.film(hall.scene, cam, mirror);
      m.uDog.value = +ellie.root.visible; if (ellie.root.visible) { m.uPaws.value = (p.copy(ellie.root.position).setZ(ellie.root.position.z + 0.17).project(cam).y + 1) / 2; const back = hall.scene.background; hall.scene.background = null; renderer.setClearColor(0, 0); cam.layers.set(1); kit.film(hall.scene, cam, paws); hall.scene.background = back; renderer.setClearColor(0, 1); cam.layers.set(0); }
      hall.floor.visible = true; cam.layers.enable(1);
      kit.renderer.shadowMap.autoUpdate = false; kit.show(hall.scene, mix(0.16 * Math.max(dawning, 1 - ease(x, 0, seen * 0.7)), glow, ease(near, 0, 0.75))); kit.renderer.shadowMap.autoUpdate = true;
    },
  };
}
