import { ACESFilmicToneMapping, AdditiveBlending, Color, DirectionalLight, HalfFloatType, HemisphereLight, Mesh, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, PointsMaterial, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { angleOf, EYE, H as ROOF, makeGallery, R, slotOf, slots } from "./gallery";
import { disc, makeGirl } from "./girl";
import { dust, glowTexture, makeRoom } from "./room";
import { bakeNebula, coffeeMaterial, dome, steamMaterial, uSky } from "./sky";
import { makeSplash } from "./splash";
import { makeWhirl } from "./whirl";

/** The film is measured in screens of scrolling. DIVE = into the mug, LAND = into the gallery, WAKE = back out of the mug. */
export const DIVE = 4.2, LAND = 5.7, WALK = 6.8, STEP = 0.85, LAST = WALK + (slots.length - 1) * STEP, RISE = LAST + 0.35, WAKE = RISE + 1.05, LENGTH = WAKE + 2;
export const timeOf = (work: number) => WALK + slotOf(work) * STEP;
/** With reduced motion the film becomes a handful of stills. */
const STILLS = [0, 2.05, 3.5, ...slots.map((_, i) => WALK + i * STEP), LENGTH];

const clamp = (x: number) => Math.min(1, Math.max(0, x)), ramp = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Smooth curve through [time, ...values]. */
function curve(keys: number[][]) {
  const n = keys[0].length, tan = keys.map((k, i) => { const a = keys[Math.max(0, i - 1)], b = keys[Math.min(keys.length - 1, i + 1)]; return k.map((_, j) => (i === 0 || i === keys.length - 1 ? 0 : (b[j] - a[j]) / (b[0] - a[0]))); });
  return (t: number) => {
    let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], d = b[0] - a[0], u = clamp((t - a[0]) / d), u2 = u * u, u3 = u2 * u, out: number[] = [];
    for (let j = 1; j < n; j++) out.push((2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * d * tan[i][j] + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * d * tan[i + 1][j]);
    return out;
  };
}

export interface Film { seek(t: number): void; /** Walk up to a painting, or step back with null. */ focus(work: number | null, uv?: Vector2): void; /** Which painting is under this point? */ pick(x: number, y: number): { work: number; uv: Vector2 } | null; hover(work: number): void; destroy(): void }
export function makeFilm(host: HTMLElement, opt: { still: boolean; paintings: Record<string, string>; onFrame(t: number, slot: number): void }): Film {
  const phone = innerWidth < 760, renderer = new WebGLRenderer({ antialias: phone, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true"); host.append(renderer.domElement);
  const cam = new PerspectiveCamera(30, 1, 0.006, 120), world = new Scene(); world.add(dome("world"));
  const pm = new PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); world.environment = env; const nebula = bakeNebula(renderer, phone ? 384 : 640);

  const room = makeRoom(), girl = makeGirl(); world.add(room.root, girl.root);
  const coffee = new Mesh(disc(0.0408), coffeeMaterial(0.0408, 2.2)); coffee.position.y = 0.034; girl.mug.add(coffee);
  const steam = new Mesh(new PlaneGeometry(0.15, 0.3, 1, 1), steamMaterial()); world.add(steam);
  const motes = new Points(dust(90, [1.9, 1.3, 1.9], [0, 1.4, -1.1]), new PointsMaterial({ size: 0.013, map: glowTexture(), color: "#ffc58a", transparent: true, opacity: 0.6, depthWrite: false, blending: AdditiveBlending })); world.add(motes);
  const fill = new HemisphereLight("#8d7cff", "#3a1d3f", 0.55), front = new DirectionalLight("#a79cff", 1.5), rim = new DirectionalLight("#9a86ff", 2.4); front.position.set(1.6, 3.2, 4.2); front.target.position.set(0, 1.2, -0.8); rim.position.set(-3.2, 3.2, -6); world.add(fill, front, front.target, rim);
  front.castShadow = true; front.shadow.mapSize.setScalar(phone ? 1024 : 2048); Object.assign(front.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 0.5, far: 11 }); front.shadow.bias = -0.0006; front.shadow.normalBias = 0.012; front.shadow.radius = 4;

  const splash = makeSplash(); girl.mug.add(splash.root);
  const whirl = makeWhirl(phone), gallery = makeGallery(opt.paintings, phone); gallery.scene.environment = env; gallery.scene.environmentIntensity = 0.35;

  // Camera: position, target, field of view
  const inside = curve([
    [0, 0.95, 1.5, 4.0, 0, 1.4, -0.6, 30], [1.0, 0.6, 1.46, 2.7, 0, 1.36, -0.65, 30], [1.85, 0.16, 1.4, 0.72, 0, 1.25, -0.7, 31], [2.55, 0.5, 1.42, 0.18, 0, 1.22, -0.64, 33],
    [3.15, 0.4, 1.36, 0.36, 0, 1.17, -0.6, 36], [3.75, 0.1, 1.5, -0.24, 0, 0.98, -0.49, 42], [DIVE, 0, 0.99, -0.484, 0, 0.9, -0.485, 50],
  ]);
  const W0 = WAKE, wake = curve([
    [W0, 0, 1.0, -0.485, 0, 0.9, -0.485, 50, 0], [W0 + 0.45, 0, 1.28, -0.44, 0, 0.93, -0.45, 46, 0.05], [W0 + 0.95, 0.12, 1.84, -0.62, 0, 1.05, -0.3, 44, 0.4], [LENGTH, 0.5, 1.5, -2.12, -0.04, 1.38, 0, 38, 1],
  ]);
  const down = curve([[0, 0, 13, 1.2, 0, 0, 0], [0.75, 0, 3.6, 0.7, 0, -4, 0], [1.5, 0, -10.6, 0.1, 0, -16, 0]]);

  const composer = phone ? null : new EffectComposer(renderer, new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: devicePixelRatio > 1.3 ? 2 : 4 })), pass = new RenderPass(world, cam), bloom = new UnrealBloomPass(new Vector2(4, 4), 0.42, 0.5, 0.95);
  composer?.addPass(pass); composer?.addPass(bloom); composer?.addPass(new OutputPass());

  let W = 1, H = 1, want = 0, now = 0, clock = 0, mx = 0, my = 0, px = 0, py = 0, raf = 0, last = 0, step = 0, near = 0, goal = 0, target = 0, aim = 0, over = -1, slot = 0;
  const pos = new Vector3(), look = new Vector3(), up = new Vector3(), side = new Vector3(), a = new Vector3(), b = new Vector3(), night = { front: new Color("#a79cff"), fill: new Color("#8d7cff"), puff: new Color("#5a45a8") }, day = { front: new Color("#ffa25e"), fill: new Color("#ffb7a0"), puff: new Color("#ffb08e") };
  /** Point in the gallery at angle g, distance r from the middle. */
  const at = (v: Vector3, g: number, r: number, y: number) => v.set(Math.sin(g) * r, y, -Math.cos(g) * r);
  /** Slot position while walking: lingers in front of each picture. */
  const stroll = (t: number) => { const x = Math.min(slots.length - 1, Math.max(0, (t - WALK) / STEP)), i = Math.floor(x), f = x - i; return i + mix(f, ramp(f, 0.22, 0.78), 0.86); };
  const draw = () => {
    const t = now, tall = W / H < 0.9, wide = Math.min(1, W / H / 1.6); uSky.uT.value = clock; let fov = 50, ox = 0, oy = 0, scene = world, sway = 0.05; cam.near = 0.006;
    if (t > 1) gallery.load(opt.still ? draw : undefined);
    if (t < DIVE || t >= WAKE) {
      const end = t >= WAKE, v = (end ? wake : inside)(t); pos.set(v[0], v[1], v[2]); look.set(v[3], v[4], v[5]); fov = v[6]; up.set(0, 1, 0);
      if (end) { up.set(0, v[7], 1 - v[7]).normalize(); const k = ramp(t, WAKE + 1, LENGTH); if (tall) { fov = mix(fov, 50, k); oy = 0.13 * k; } else ox = -0.17 * k * wide; sway = 0.06 * k; }
      else { const k = 1 - ramp(t, 0.5, 1.7), g = ramp(t, 3.3, 4.0); up.set(0, 1 - g, -g).normalize(); if (tall) { fov = mix(mix(fov, 41, 1 - ramp(t, 3.4, 4.1)), 47, 1 - ramp(t, 0.6, 1.9)); oy = 0.15 * k; } else ox = 0.225 * k * wide; sway = 0.12 * (1 - ramp(t, 3, 3.8)) * mix(1, 0.4, ramp(t, 0.5, 1.8)); }
      uSky.uDawn.value = end ? 1 : 0; const c = end ? day : night; front.color.copy(c.front); front.intensity = end ? 3.2 : 1.5; front.position.set(end ? -0.6 : 1.6, end ? 1.9 : 3.2, 4.4); fill.color.copy(c.fill); fill.intensity = end ? 0.7 : 0.55; rim.intensity = end ? 0.8 : 2.4; world.environmentIntensity = end ? 0.34 : 0.2;
      room.lamps.forEach((l, i) => (l.intensity = [1.25, 1.5, 0.12][i] * (end ? (i ? 0.35 : 0.05) : 1))); room.lampShade.emissiveIntensity = end ? 0.12 : 1.15; room.sprites[0].visible = !end; room.puffs.forEach((p, i) => { if (i % 3) p.material.color.copy(c.puff); });
      const sip = end ? 0 : ramp(t, 1.6, 2.1) * (1 - ramp(t, 2.4, 2.85)), burst = end ? 0 : clamp((t - 2.85) / 1.15);
      girl.pose({ sip, shut: end ? 0 : ramp(t, 1.9, 2.1) * (1 - ramp(t, 2.42, 2.6)), down: end ? 0 : ramp(t, 2.6, 2.95), wow: end ? 0 : ramp(t, 2.9, 3.1), crack: burst, gold: end ? 1 : 0, t: clock, turn: end ? -0.12 : 0.16 }); splash.set(burst, clock);
      room.tail.rotation.z = Math.sin(clock * 1.3) * 0.06; motes.position.y = Math.sin(clock * 0.2) * 0.05; motes.rotation.y = Math.sin(clock * 0.07) * 0.08;
      const haze = (1 - sip) * (end ? ramp(t, WAKE + 1, WAKE + 1.6) : 1 - ramp(t, 2.85, 3.05)); girl.mug.getWorldPosition(steam.position); steam.position.y += 0.19; steam.rotation.y = Math.atan2(pos.x - steam.position.x, pos.z - steam.position.z); steam.material.uniforms.uA.value = haze; steam.visible = haze > 0.02;
      coffee.material.uniforms.uT.value = clock; bloom.strength = end ? 0.22 : 0.26;
    } else if (t < LAND) {
      const m = t - DIVE, v = down(m); pos.set(v[0], v[1], v[2]); look.set(v[3], v[4], v[5]); const g = m * 0.9; up.set(Math.sin(g), 0, -Math.cos(g)); scene = whirl; uSky.uBrew.value = 0.85; fov = tall ? 62 : 54; sway = 0.4 * (1 - ramp(m, 0.6, 1.3)); bloom.strength = 0.18; cam.near = 0.05;
    } else {
      scene = gallery.scene; cam.near = 0.05; bloom.strength = 0.3; const s = stroll(t), f = Math.abs(s - Math.round(s)) * 2, g = angleOf(s), lean = mix(0.13, 0.4, ramp(f, 0, 1)); slot = Math.round(s);
      fov = tall ? 60 : mix(46, 51, ramp(f, 0, 1)); at(pos, g - lean, tall ? 3.6 : 4.9, 1.72); at(look, g + (tall ? 0 : 0.055), R, tall ? 1.6 : 1.56); up.set(0, 1, 0); sway = 0.22;
      // Drop in through the ceiling; leave the same way.
      const fall = 1 - ramp(t, LAND, WALK - 0.05), rise = ramp(t, RISE, WAKE); if (fall > 0) { a.set(0.6, ROOF + 1.7, 3.4); pos.lerp(a, fall); a.set(0, 0.9, 0); look.lerp(a, ramp(fall, 0.1, 0.85)); at(a, g, 1, 0); up.lerp(a, ramp(fall, 0.25, 0.95)).normalize(); fov = mix(fov, 62, fall); }
      if (rise > 0) { a.set(0, ROOF + 2.3, 0); pos.lerp(a, ramp(rise, 0.15, 1)); a.set(0, ROOF + 6, 0); look.lerp(a, ramp(rise, 0, 0.55)); at(a, g, -1, 0); up.lerp(a, ramp(rise, 0.05, 0.6)).normalize(); fov = mix(fov, 60, rise); }
      const n = near * near * (3 - 2 * near); if (n > 0.0005) {
        bloom.strength = 0.3 * (1 - n * 0.9); const p = gallery.pics[target], ff = 38, half = Math.tan((ff * Math.PI) / 360), d = tall ? Math.max(p.h / (2 * half * 0.4), p.w / (2 * half * (W / H) * 0.82)) : Math.max(p.h / (2 * half * 0.74), p.w / (2 * half * (W / H) * 0.47));
        at(a, aim, R - Math.min(d, 11), EYE + 0.12); at(b, aim, R, EYE + 0.12); pos.lerp(a, n); look.lerp(b, n); fov = mix(fov, ff, n); if (tall) oy = 0.27 * n; else ox = -0.205 * n; sway = mix(sway, 0.1, n);
      }
      gallery.tick(clock, step, goal ? target : -1, over);
    }
    cam.up.copy(up); cam.position.copy(pos); cam.lookAt(look); side.set(1, 0, 0).applyQuaternion(cam.quaternion); cam.position.addScaledVector(side, px * sway); side.set(0, 1, 0).applyQuaternion(cam.quaternion); cam.position.addScaledVector(side, py * sway * 0.6); if (sway > 0.001) cam.lookAt(look);
    cam.fov = fov; cam.aspect = W / H; if (ox || oy) cam.setViewOffset(W, H, -ox * W, oy * H, W, H); else cam.clearViewOffset(); cam.updateProjectionMatrix();
    if (composer) { pass.scene = scene; composer.render(); } else renderer.render(scene, cam);
    opt.onFrame(t, slot);
  };
  const fit = () => { W = host.clientWidth || 1; H = host.clientHeight || 1; renderer.setSize(W, H, false); composer?.setPixelRatio(renderer.getPixelRatio()); composer?.setSize(W, H); { const r = renderer.getPixelRatio() * 0.5; bloom.setSize(W * r, H * r); } if (opt.still) draw(); };
  // If frames run long, trade a little sharpness for smoothness.
  let slow = 0, seen = 0; const watch = (ms: number) => { if (ms > 100) return; seen++; if (ms > 21) slow++; if (seen < 45) return; const r = renderer.getPixelRatio(); if (slow > 14 && r > 0.8) { renderer.setPixelRatio(Math.max(0.8, r * 0.84)); fit(); } seen = slow = 0; };
  const move = (e: PointerEvent) => { mx = (e.clientX / innerWidth) * 2 - 1; my = 1 - (e.clientY / innerHeight) * 2; };
  const loop = (n: number) => { raf = requestAnimationFrame(loop); const dt = (step = Math.min(0.05, (n - last) / 1000 || 0)); near = Math.min(1, Math.max(0, near + (goal ? dt : -dt) / 1.05)); aim += (angleOf(slotOf(target)) - aim) * (1 - Math.exp(-dt * 4.5)); if (last) watch(n - last); last = n; clock += dt; const e = 1 - Math.exp(-dt * 6.5); if (Math.abs(want - now) > 4) now = want; now += (want - now) * e; if (Math.abs(want - now) < 0.0005) now = want; px += (mx - px) * dt * 3; py += (my - py) * dt * 3; draw(); };
  const ro = new ResizeObserver(fit); ro.observe(host); fit();
  if (!opt.still) { addEventListener("pointermove", move, { passive: true }); raf = requestAnimationFrame(loop); }
  const ray = new Raycaster();
  return {
    seek(t) { want = t; if (opt.still) { const s = STILLS.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)); if (s !== now || !clock) { now = s; clock = 2; draw(); } } },
    focus(work, uv) { if (work === null) goal = 0; else { if (near < 0.05) aim = angleOf(slotOf(work)); target = work; goal = 1; const u = gallery.pics[work].u; u.uHit.value.copy(uv ?? new Vector2(0.5, 0.5)); u.uAge.value = opt.still ? 9 : 0; } if (opt.still) { near = goal; aim = angleOf(slotOf(target)); draw(); } },
    pick(x, y) { if (now < WALK - 0.3 || now > RISE + 0.2) return null; const q = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new Vector2(((x - q.left) / q.width) * 2 - 1, 1 - ((y - q.top) / q.height) * 2), cam); const hit = ray.intersectObjects(gallery.pics.map((p) => p.mesh))[0]; return hit ? { work: hit.object.userData.work, uv: hit.uv!.clone() } : null; },
    hover(work) { over = work; },
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("pointermove", move); composer?.dispose(); nebula.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
