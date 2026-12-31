import { Group, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry, type ShaderMaterial, Vector2, Vector3 } from "three";
import { highlights } from "../../data/works";
import { makeEllie } from "../film/ellie";
import { cuts } from "./cuts";
import { canvas, contact, ink, label, living, makeHall, moulding, RIM } from "./frame-hall";
import { clamp, curve, ease, HOME, mix, OPEN, ramp, type Kit, type Take } from "./kit";
import { word } from "./letters";

/** The pictures that go with the four numbers, and their proportions. */
const WORKS: [string, number][] = [["walmart", 1.48], ["clothverse", 1360 / 1040], ["intrax", 0.8], ["realfast", 1360 / 1040]], FACE = 0.8;
const FOV = 30, TAN = 2 * Math.tan((FOV * Math.PI) / 360);
/** The living pictures are shot a touch wide, so they can still be moving when their frame leaves the screen. */
const WIDE = 1.06;
/** How far the camera still drifts at a stop, as a share of the view. */
const DRIFT = 0.018;

/** Her window turns out to be a painting. Walk past four more, and into the last one. */
export default function make(kit: Kit): Take {
  const cut = cuts.frame, hall = makeHall(kit.env, kit.phone), live = kit.target(), small = kit.target(0.64), mirror = kit.target(0.5), paws = kit.target(0.4); hall.mirror.tWall.value = mirror.texture; hall.mirror.tDog.value = paws.texture; live.texture.generateMipmaps = true; live.texture.minFilter = LinearMipmapLinearFilter; small.samples = live.samples; // hanging on the wall, a living picture needs far fewer pixels
  const inside = curve([...OPEN, [2.75, 0.14, 1.4, 0.68, 0, 1.28, -0.7, 32], [4.5, 0.3, 1.43, 2.05, 0.02, 1.32, -0.65, 31.5]]), ME = cut.me[0] + 0.3, outside = curve([[ME + 0.6, ...HOME.slice(0, 6), 43], [ME + 3.5, ...HOME]]);

  const hang = (m: ShaderMaterial) => { const root = new Group(), face = new Mesh(new PlaneGeometry(1, 1), m), rim = new Mesh(moulding(1, 1), hall.gilt); face.position.z = 0.022; rim.castShadow = rim.receiveShadow = true; root.add(face, rim); hall.scene.add(root); let was = ""; let across = 1; return { root, material: m, /** Its width. */ wide: () => across, at(x: number, y: number, w: number, h: number) { root.position.set(x, y, 0); across = w; const id = `${w.toFixed(3)} ${h.toFixed(3)}`; if (id === was) return; was = id; face.scale.set(w, h, 1); rim.geometry.dispose(); rim.geometry = moulding(w, h); } }; };
  const first = hang(living(live.texture)), last = hang(living(live.texture)), pics = WORKS.map(([id]) => hang(canvas(kit.picture(kit.art[id])))), face = hang(canvas(kit.picture(kit.art.artist)));
  const words = highlights.map((h) => { const w = word(h.big, { depth: 0.085, bevel: 0.01, round: 3, smooth: 16 }), m = new Mesh(w.geometry, ink()); w.geometry.computeBoundingBox(); m.castShadow = true; hall.scene.add(m); return { m, wide: 1, left: w.geometry.boundingBox!.min.x, right: w.geometry.boundingBox!.max.x }; });
  const cards = [label("Girl with a Coffee Cup", "Coffee, still warm"), label("The Same Girl, One Sip Later", "Coffee, going cold")]; cards.forEach((c) => hall.scene.add(c));
  const ellie = kit.phone ? null : makeEllie(false); if (ellie) { ellie.root.scale.setScalar(1.75); ellie.root.traverse((o) => { o.castShadow = false; o.layers.set(1); const m = (o as Mesh).material; if (m instanceof MeshStandardMaterial) m.color.multiplyScalar(0.6); }); const c = contact(0.5, 0.34); c.position.set(0, 0.003, 0.02); c.layers.set(1); ellie.root.add(c); hall.scene.add(ellie.root); kit.cam.layers.enable(1); } // layer 1: the floor doesn't mirror it

  // Where everything hangs. Worked out again whenever the window changes shape.
  let shape = "", P = 1, view = 1, eye = 1, centre = 1, X: (t: number) => number[] = () => [0], S: (t: number) => number[] = () => [1], sunrise = 0, centres: number[] = []; const notes = highlights.map(() => new Vector3()), about = new Vector3();
  const plan = () => {
    const { w, h, tall } = kit.size, id = `${w}x${h}`; if (id === shape) return; shape = id; const a = w / h, stops: number[] = [];
    if (tall) {
      view = Math.max(5.2, 2.72 / a); eye = view * 0.4; P = view * 0.64; centre = eye + view * 0.02; const seen = view * a, edge = -seen / 2 + (20 / h) * view, step = seen + 0.7, wide = -2 * edge;
      first.at(0, centre, P * a, P); stops.push(0); let x = P * a * 0.5 + seen / 2 + wide / 2 + 0.55; const cap = Math.min(0.62, wide / (words[0].right - words[0].left)), foot = eye + view * 0.045;
      WORKS.forEach(([, asp], i) => { const pw = Math.min(wide - RIM * 2, 2.05 * asp), ph = pw / asp; pics[i].at(x + edge + RIM + pw / 2, foot + RIM + ph / 2, pw, ph); words[i].wide = (words[i].right - words[i].left) * cap; words[i].m.scale.setScalar(cap); words[i].m.position.set(x + edge - words[i].left * cap, foot - 0.26 - cap, 0.04); notes[i].set(x + edge, foot - 0.26 - cap - 0.16, 0); stops.push(x); x += step; });
      const unit = view / h, fh = clamp((h - 516) * unit, 0.7, 1.75), fw = fh * FACE, top = eye + view / 2 - 74 * unit; // leaves the text the room it needs, even on a short phone
      face.at(x + edge + RIM + fw / 2, top - fh / 2, fw, fh); about.set(x + edge, top - fh - RIM - 0.2, 0); stops.push(x); sunrise = x + seen / 2 + (P * a) / 2 + 0.75; last.at(sunrise, centre, P * a, P); stops.push(sunrise);
      cards[0].position.set((-P * a) / 2 - RIM, centre - P / 2 - 0.3, 0.004); cards[1].position.set(sunrise - (P * a) / 2 - RIM, centre - P / 2 - 0.3, 0.004);
    } else {
      view = Math.max(4.7, 8.36 / a); const H = 1.84, gap = 0.5, top = 2.74, block = 2.75, unit = view / h, edge = clamp(0.04 * w, 20, 72) * unit + view * DRIFT; // the page's own margins, so the longest number lines up under the navigation
      const cap = Math.min(0.94, (view * a - 2 * edge - H * WORKS[0][1] - RIM * 2 - gap) / (words[0].right - words[0].left)); eye = 1.6 + (view - 4.7) * 0.16; P = Math.min(2.5, (view * a * 0.55) / a); centre = 1.82; const seen = view * a;
      first.at(0, centre, P * a, P); stops.push(0); let x = (P * a) / 2, clear = seen / 2 + 0.35;
      WORKS.forEach(([, asp], i) => { const pw = H * asp, nw = (words[i].right - words[i].left) * cap, group = pw + RIM * 2 + gap + Math.max(nw, block), from = Math.max(x + clear + 0, stops[i] + seen / 2 + 0.3), mid = Math.max(from + group / 2, x + seen / 2 + 0.2), l = mid - group / 2, n = l + pw + RIM * 2 + gap; pics[i].at(l + RIM + pw / 2, top - H / 2, pw, H); words[i].wide = nw; words[i].m.scale.setScalar(cap); words[i].m.position.set(n - words[i].left * cap, top + RIM - cap, 0.04); notes[i].set(n, top + RIM - cap - 0.24, 0); stops.push(mid); x = l + group; clear = 0; });
      { const fh = 2.2, fw = fh * FACE, tw = Math.min(496, 0.36 * w) * (view / h), group = fw + 0.62 + tw, mid = Math.max(x + seen / 2 + 0.2, stops[4] + seen / 2 + 0.3 + group / 2), l = mid - group / 2; face.at(l + fw / 2, centre, fw, fh); about.set(l + fw + 0.62, centre, 0); stops.push(mid); ellie?.root.position.set(l + fw * 0.52, 0, 0.72); if (ellie) ellie.root.rotation.y = 0.32; sunrise = Math.max(mid + group / 2 + seen / 2 + 0.2, mid + seen / 2 + 0.3 + (P * a) / 2); }
      last.at(sunrise, centre, P * a, P); stops.push(sunrise); const card = (s: number) => [s + (P * a) / 2 + RIM + 0.2, centre - P / 2 + 0.09, 0.004] as const; cards[0].position.set(...card(0)); cards[1].position.set(...card(sunrise));
    }
    // One lamp for each picture, one for the words beside it. The sunrise needs none.
    const high = tall ? eye + view * 0.24 : 1.9; [first, ...pics, face, last].forEach((q, i) => hall.lamps[i].set(q.root.position.x, q.wide() / 2 + (i ? 0.12 : 0), i ? high : centre + 0.1, 0));
    words.forEach((n, i) => { const x = notes[i].x + n.wide / 2; if (tall) hall.lamps[7 + i].set(x, 1.1, high - 1.7, 0); else hall.lamps[7 + i].set(x, Math.max(1.05, n.wide / 2 + 0.05), high, 0); n.m.material.uniforms.uLamp.value.copy(tall ? hall.lamps[1 + i] : hall.lamps[7 + i]).setX(x); if (tall) n.m.material.uniforms.uLamp.value.z = high - 1.25; });
    hall.lamps[11].set(about.x + 1.25, 1.35, tall ? high - 1.9 : high, 0); hall.sun.set(sunrise, (P * a) / 2, centre, 0); hall.tall.value = P / 2; centres = stops;
    // One path along the wall. It slows at every stop but keeps a little way on, so nothing ever jerks to a halt.
    const d = view * (tall ? a : 1) * DRIFT; X = curve([[4.35, 0], ...cut.facts.flatMap((t, i) => [[t - 0.26, stops[i + 1] - d], [t + 0.26, stops[i + 1] + d]]), [ME - 0.26, stops[5] - d], [ME + 0.5, stops[5] + d], [ME + 2.15, sunrise]]);
    S = curve([[2.95, WIDE], [4.75, P / view], [ME + 0.75, P / view], [ME + 2.7, WIDE]]);
  };

  const nav = kit.renderer.domElement.closest<HTMLElement>("[data-film]") ?? document.body, p = new Vector3(), res = new Vector2(), pin = (name: string, at: Vector3) => { p.copy(at).project(kit.cam); kit.pin(name, (p.x * kit.size.w) / 2, (-p.y * kit.size.h) / 2); };
  const dawn = (t: number) => ramp(t, ME + 2.35, ME + 3.45);
  /** Film one of the two living pictures. */
  const shoot = (t: number, end: boolean, zoom: number) => { kit.cam.zoom = zoom / WIDE; if (end) kit.close(outside(t), dawn(t)); else kit.open(Math.min(t, 2.8), inside(t)); kit.cam.zoom = 1; };
  return {
    scenes: [kit.world, hall.scene],
    draw(t) {
      plan(); const { w, h, tall } = kit.size, s = S(t)[0], end = t > cut.me[0], glow = end ? 0.22 : 0.26;
      if (s >= 1) { nav.style.setProperty("--nav", "1"); shoot(t, end, s); kit.show(kit.world, glow); return; }
      const x = X(t)[0], seen = (view * w) / h, near = clamp((s - P / view) / (1 - P / view)), half = seen / 2 + (P * w) / h / 2 + 0.6;
      if (Math.abs(x - (end ? sunrise : 0)) < half) { const to = s < 0.62 ? small : live; first.material.uniforms.map.value = last.material.uniforms.map.value = to.texture; shoot(t, end, 1); kit.film(kit.world, kit.cam, to); }
      first.material.uniforms.uRim.value = last.material.uniforms.uRim.value = 1 - ease(near, 0.6, 1);
      const dist = P / (s * TAN), y = mix(eye, centre, near), z = dist + 0.022; hall.follow(x, seen, 7); ellie?.tick(kit.clock); if (ellie) ellie.root.visible = !tall && Math.abs(ellie.root.position.x - x) < seen / 2 + 0.6;
      kit.aim([x, y, z, x, y, 0, FOV], { near: 0.4, sway: 0.16 * (1 - ease(near, 0, 0.8)) });
      notes.forEach((n, i) => pin(`fact${i}`, n)); pin("me", about);
      // The lights come up as you reach each picture, and go down again behind you.
      centres.forEach((c, i) => { if (i === 6) return; const on = 1 - ease(Math.abs(c - x), seen * 0.2, seen * 0.8); hall.lamps[i].w = mix(0.1, 1, on); if (!i) return; hall.lamps[6 + i].w = mix(0.05, i === 5 ? 0.5 : 0.72, on); (i === 5 ? face : pics[i - 1]).material.uniforms.uOn.value = mix(0.18, 1, on); if (i < 5) words[i - 1].m.material.uniforms.uLamp.value.w = mix(0.12, 1, on); });
      // The last one is different. The gallery has gone dark, and it is the picture that lights the room.
      const dawning = 1 - ease(sunrise - x, 0, seen * 0.75); hall.sun.w = dawning * mix(0.7, 1, near); nav.style.setProperty("--nav", String(1 - ease(s, 0.79, 0.85) * (1 - ease(s, 0.975, 1))));
      // First the wall on its own, small, for the floor to mirror; Ellie too if she is here; then everything.
      const { renderer, cam } = kit, m = hall.mirror; m.uRes.value.copy(renderer.getDrawingBufferSize(res)); m.uBase.value = (p.set(x, 0, 0).project(cam).y + 1) / 2; hall.floor.visible = false; cam.layers.disable(1); kit.film(hall.scene, cam, mirror);
      m.uDog.value = +!!ellie?.root.visible; if (ellie?.root.visible) { m.uPaws.value = (p.copy(ellie.root.position).setZ(ellie.root.position.z + 0.17).project(cam).y + 1) / 2; const back = hall.scene.background; hall.scene.background = null; renderer.setClearColor(0, 0); cam.layers.set(1); kit.film(hall.scene, cam, paws); hall.scene.background = back; renderer.setClearColor(0, 1); cam.layers.set(0); }
      hall.floor.visible = true; cam.layers.enable(1);
      kit.renderer.shadowMap.autoUpdate = false; kit.show(hall.scene, mix(0.16 * Math.max(dawning, 1 - ease(x, 0, seen * 0.7)), glow, ease(near, 0, 0.75))); kit.renderer.shadowMap.autoUpdate = true;
    },
  };
}
