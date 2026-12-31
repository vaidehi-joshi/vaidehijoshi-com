import { ACESFilmicToneMapping, AdditiveBlending, Color, DirectionalLight, HalfFloatType, HemisphereLight, Mesh, type Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, PointsMaterial, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type Texture } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { highlights } from "../../data/works";
import { angleOf, EYE, H as ROOF, makeGallery, R, slotOf, slots } from "./gallery";
import { disc, makeGirl } from "./girl";
import { dust, glowTexture, makeRoom } from "./room";
import { coffeeMaterial, dissolve, dome, steamMaterial, uSky } from "./sky";
import { ARTIST, DIVE, HOP, LAND, LAST, LENGTH, MELT, RISE, SHOW, WAKE } from "./timing";
import { makeWhirl } from "./whirl";

/** With reduced motion the film becomes a handful of stills. */
const STILLS = [0, 2.05, 3.8, ...highlights.map((_, i) => SHOW + i * HOP), ARTIST, LENGTH];

const clamp = (x: number) => Math.min(1, Math.max(0, x)), ramp = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); }, /** A plain slow-in, slow-out. */ even = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Smooth curve through [time, ...values]. `steady` never overshoots a key, so holds really hold. */
function curve(keys: number[][], steady = false) {
  const n = keys[0].length, tan = keys.map((k, i) => { const a = keys[Math.max(0, i - 1)], b = keys[Math.min(keys.length - 1, i + 1)]; return k.map((_, j) => (i === 0 || i === keys.length - 1 ? 0 : steady && (b[j] - k[j]) * (k[j] - a[j]) <= 0 ? 0 : (b[j] - a[j]) / (b[0] - a[0]))); });
  return (t: number) => {
    let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], d = b[0] - a[0], u = clamp((t - a[0]) / d), u2 = u * u, u3 = u2 * u, out: number[] = [];
    for (let j = 1; j < n; j++) out.push((2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * d * tan[i][j] + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * d * tan[i + 1][j]);
    return out;
  };
}

export interface Film { seek(t: number): void; /** The next long seek is a jump: fade across it instead of playing the film. */ leap(): void; /** Walk up to a painting, or step back with null. */ focus(work: number | null, uv?: Vector2): void; /** Which painting is under this point? */ pick(x: number, y: number): { work: number; uv: Vector2 } | null; hover(work: number): void; /** Stroll past the paintings at an even pace; false goes back to the film. */ walk(on: boolean): void; pause(on: boolean): void; /** Move along the wall by this many paintings. */ nudge(by: number): void; destroy(): void }
export function makeFilm(host: HTMLElement, opt: { still: boolean; paintings: Record<string, string>; onFrame(t: number, /** The stop in view, or -1. */ slot: number, /** 0..1 while jumping far, to cover the jump. */ cut: number): void; /** The walk reached the last picture. */ onArrive(): void }): Film {
  const phone = innerWidth < 760, renderer = new WebGLRenderer({ antialias: phone, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true"); host.append(renderer.domElement);
  const cam = new PerspectiveCamera(30, 1, 0.006, 120), world = new Scene(); world.add(dome());
  const pm = new PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); world.environment = env;

  const room = makeRoom(phone), girl = makeGirl(); world.add(room.root, girl.root);
  const coffee = new Mesh(disc(0.0408), coffeeMaterial(0.0408, 2.2)); coffee.position.y = 0.034; girl.mug.add(coffee);
  const steam = new Mesh(new PlaneGeometry(0.15, 0.3, 1, 1), steamMaterial()); world.add(steam);
  const motes = new Points(dust(90, [1.9, 1.3, 1.9], [0, 1.4, -1.1]), new PointsMaterial({ size: 0.013, map: glowTexture(), color: "#ffc58a", transparent: true, opacity: 0.6, depthWrite: false, blending: AdditiveBlending })); world.add(motes);
  const fill = new HemisphereLight("#8d7cff", "#3a1d3f", 0.55), front = new DirectionalLight("#a79cff", 1.5), rim = new DirectionalLight("#9a86ff", 2.4); front.position.set(1.6, 3.2, 4.2); front.target.position.set(0, 1.2, -0.8); rim.position.set(-3.2, 3.2, -6); world.add(fill, front, front.target, rim);
  front.castShadow = true; front.shadow.mapSize.setScalar(phone ? 1024 : 2048); Object.assign(front.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 0.5, far: 11 }); front.shadow.bias = -0.0006; front.shadow.normalBias = 0.012; front.shadow.radius = 4;

  const whirl = makeWhirl(phone), gallery = makeGallery(opt.paintings, phone); gallery.scene.environment = env; gallery.scene.environmentIntensity = 0.35;

  const melt = [dissolve(), dissolve()], next = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 }); whirl.add(melt[0].mesh); gallery.scene.add(melt[1].mesh); for (const u of [melt[0].u, melt[1].u, girl.look]) u.uNext.value = next.texture;

  // Camera: position, target, field of view
  const inside = curve([[0, 0.95, 1.5, 4.0, 0, 1.4, -0.6, 30], [1.0, 0.56, 1.46, 2.45, 0, 1.35, -0.65, 30], [1.9, 0.2, 1.41, 0.8, 0, 1.27, -0.7, 31], [3, 0.12, 1.4, 0.55, 0, 1.3, -0.7, 32]]);
  const ZOOM = 2.2, W0 = WAKE - MELT, wake = curve([
    [W0, 0, 1.0, -0.485, 0, 0.9, -0.485, 50, 0], [WAKE + 0.6, 0, 1.28, -0.44, 0, 0.93, -0.45, 46, 0.05], [WAKE + 1.4, 0.12, 1.84, -0.62, 0, 1.05, -0.3, 44, 0.4], [LENGTH, 0.5, 1.5, -2.12, -0.04, 1.38, 0, 38, 1],
  ]);
  const down = curve([[-1.8, 0, 17, 1.5, 0, 0, 0], [0, 0, 11.5, 1.1, 0, -0.6, 0], [0.78, 0, 1.5, 0.5, 0, -6, 0], [1.5, 0, -8.6, 0.1, 0, -16, 0]]);

  const composer = phone ? null : new EffectComposer(renderer, new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: devicePixelRatio > 1.3 ? 2 : 4 })), pass = new RenderPass(world, cam), bloom = new UnrealBloomPass(new Vector2(4, 4), 0.42, 0.5, 0.95);
  composer?.addPass(pass); composer?.addPass(bloom); composer?.addPass(new OutputPass());

  let W = 1, H = 1, want = 0, now = 0, clock = 0, mx = 0, my = 0, px = 0, py = 0, raf = 0, last = 0, vel = 0, cut = 0, step = 0, near = 0, goal = 0, target = 0, aim = 0, over = -1, slot = 0, high = EYE + 0.12, hop = 0, walking = false, paused = false, tour = 0, spot = 0, tread = 0, along = 0;
  const pos = new Vector3(), look = new Vector3(), up = new Vector3(), side = new Vector3(), a = new Vector3(), b = new Vector3(), eye = new Vector3(), out = new Vector3(), night = { front: new Color("#a79cff"), fill: new Color("#8d7cff"), puff: new Color("#5a45a8") }, day = { front: new Color("#ffa25e"), fill: new Color("#ffb7a0"), puff: new Color("#ffb08e") };
  /** Point in the gallery at angle g, distance r from the middle. */
  const at = (v: Vector3, g: number, r: number, y: number) => v.set(Math.sin(g) * r, y, -Math.cos(g) * r);
  const END = slots.length - 1, HOME = angleOf(END);
  /** Through the gallery, seen from the artist's wall: [time, right, forward, up, yaw, pitch, field of view]. */
  const hallway = (tall: boolean) => { const r = tall ? 3.6 : 4.9, x = -r * Math.sin(0.13), z = r * Math.cos(0.13), y = tall ? 0.073 : 0.227, p = tall ? -0.019 : -0.03, f = tall ? 60 : 46; return curve([
    [LAND - MELT, 0.4, -1.2, 7.6, -0.25, -1.45, 62], [LAND + 0.1, 0.8, -2.6, 6.2, -0.2, -1.15, 62], [LAND + 1.7, 1.1, -5.6, 3.6, -0.17, -0.38, 56], [SHOW - 0.2, 0.95, -7, 2.15, -0.135, 0, tall ? 60 : 50],
    [LAST + 0.3, -0.95, -6.9, 2.1, 0.135, 0, tall ? 60 : 50], [ARTIST, x, z, 1.72, y, p, f], [RISE, x, z, 1.72, y, p, f], [WAKE, 0, 0, ROOF + 2, 0, 1.55, 60],
  ], true); };
  const ways = [hallway(false), hallway(true)], passage = (t: number, tall: boolean) => ways[+tall](t);
  type Shot = "room" | "whirl" | "hall" | "wake";
  /** Sets up one scene and points a camera at it. */
  const shoot = (shot: Shot, t: number, cam: PerspectiveCamera): Scene => {
    const tall = W / H < 0.9, wide = Math.min(1, W / H / 1.6); let fov = 50, ox = 0, oy = 0, scene = world, sway = 0.05; cam.near = 0.006; up.set(0, 1, 0);
    if (shot === "room" || shot === "wake") {
      const end = shot === "wake", v = (end ? wake : inside)(t), u = clamp((t - ZOOM) / (DIVE - ZOOM)), z = end ? 0 : mix(u * u * (3 - 2 * u), 1 - (1 - u) ** 2.2, 0.35 * u); pos.set(v[0], v[1], v[2]); look.set(v[3], v[4], v[5]); fov = v[6];
      const sip = end ? 0 : ramp(t, 1.45, 2.0) * (1 - ramp(t, 2.2, 2.75));
      girl.pose({ sip, shut: end ? 0 : ramp(t, 1.75, 2.0) * (1 - ramp(t, 2.2, 2.5)), dive: z, t: clock, turn: end ? -0.12 : 0.16 });
      if (end) { up.set(0, v[7], 1 - v[7]).normalize(); const k = ramp(t, WAKE + 1.2, LENGTH); if (tall) { fov = mix(fov, 50, k); oy = 0.13 * k; } else ox = -0.17 * k * wide; sway = 0.06 * k; }
      else {
        const k = 1 - ramp(t, 0.4, 1.7); if (tall) { fov = mix(41, 47, 1 - ramp(t, 0.4, 1.9)); oy = 0.15 * k; } else ox = 0.225 * k * wide; sway = 0.12 * (1 - ramp(t, 2.1, 3)) * mix(1, 0.4, ramp(t, 0.4, 1.8));
        // Into her eye. Distance shrinks by the same share per bit of scroll, which is what makes a zoom feel even.
        if (z > 0) { girl.eye(eye, out); a.copy(pos).sub(eye); const d0 = a.length(), d = d0 * (0.0075 / d0) ** z; a.divideScalar(d0).lerp(out, ramp(z, 0, 0.75)).normalize(); pos.copy(eye).addScaledVector(a, d); look.lerp(eye, ramp(z, 0, 0.42)); cam.near = Math.min(0.006, d * 0.2); }
      }
      uSky.uDawn.value = end ? 1 : 0; const c = end ? day : night; front.color.copy(c.front); front.intensity = end ? 3.2 : 1.5; front.position.set(end ? -0.6 : 1.6, end ? 1.9 : 3.2, 4.4); fill.color.copy(c.fill); fill.intensity = end ? 0.7 : 0.55; rim.intensity = end ? 0.8 : 2.4; world.environmentIntensity = end ? 0.34 : 0.2;
      room.lamps.forEach((l, i) => (l.intensity = [1.25, 1.5, 0.12][i] * (end ? (i ? 0.35 : 0.05) : 1))); room.lampShade.emissiveIntensity = end ? 0.12 : 1.15; room.sprites[0].visible = !end; room.puffs.forEach((p, i) => { if (i % 3) p.material.color.copy(c.puff); });
      room.ellie.tick(clock); motes.position.y = Math.sin(clock * 0.2) * 0.05; motes.rotation.y = Math.sin(clock * 0.07) * 0.08; motes.visible = z < 0.5;
      const haze = (1 - sip) * (end ? ramp(t, WAKE + 1.4, WAKE + 2.2) : 1 - ramp(t, 2.1, 2.5)); girl.mug.getWorldPosition(steam.position); steam.position.y += 0.19; steam.rotation.y = Math.atan2(pos.x - steam.position.x, pos.z - steam.position.z); steam.material.uniforms.uA.value = haze; steam.visible = haze > 0.02;
      coffee.material.uniforms.uT.value = clock;
    } else if (shot === "whirl") {
      const m = (t - DIVE) * (1.5 / (LAND - DIVE)), v = down(m), g = m * 0.8; pos.set(v[0], v[1], v[2]); look.set(v[3], v[4], v[5]); up.set(Math.sin(g), 0, -Math.cos(g)); scene = whirl; fov = tall ? 62 : 54; sway = 0.4 * ramp(m, 0, 0.4) * (1 - ramp(m, 0.6, 1.3)); cam.near = 0.05;
    } else {
      scene = gallery.scene; cam.near = 0.05; sway = 0.22;
      // One unbroken path: down from the ceiling, a slow drift past the numbers, through them to the portrait, up and out.
      const stand = (g: number, lean: number) => { at(a, g - lean, tall ? 3.6 : 4.9, 1.72); at(b, g + (tall ? 0 : 0.055), R, tall ? 1.6 : 1.56); };
      const v = passage(t, tall), yaw = HOME + v[3], pitch = v[4]; at(pos, HOME, v[1], v[2]); pos.x += Math.cos(HOME) * v[0]; pos.z += Math.sin(HOME) * v[0]; fov = v[5];
      at(look, yaw, Math.cos(pitch), Math.sin(pitch)).add(pos); at(up, yaw, -Math.sin(pitch), Math.cos(pitch));
      // The side trip: one even glide along the wall, no stops.
      const e = along * along * along * (along * (along * 6 - 15) + 10); if (e > 0) { stand(angleOf(tour), 0.2); pos.lerp(a, e); look.lerp(b, e); a.set(0, 1, 0); up.lerp(a, e).normalize(); fov = mix(fov, tall ? 60 : 50, e); }
      slot = along > 0.6 ? Math.round(tour) : t > ARTIST - 0.35 && t < RISE + 0.15 ? END : -1;
      let stage = even(t, LAND + 0.5, SHOW - 0.1) + even(t, LAST + 0.55, ARTIST - 0.3); for (let i = 1; i < highlights.length; i++) stage += even(t, SHOW + (i - 1) * HOP + 0.45, SHOW + i * HOP - 0.1);
      gallery.spell(stage, (1 - even(t, LAST + 0.9, ARTIST - 0.2)) * (1 - e) * (1 - near));
      const n = near * near * (3 - 2 * near); if (n > 0.0005) {
        const p = gallery.pics[target], ff = 38, half = Math.tan((ff * Math.PI) / 360), d = tall ? Math.max(p.h / (2 * half * 0.4), p.w / (2 * half * (W / H) * 0.82)) : Math.max(p.h / (2 * half * 0.74), p.w / (2 * half * (W / H) * 0.47));
        high += (p.y - high) * Math.min(1, step * 4.5 || 1); at(a, aim, R - Math.min(d, 11), high); at(b, aim, R, high); pos.lerp(a, n); look.lerp(b, n); fov = mix(fov, ff, n); if (tall) oy = 0.27 * n; else ox = -0.205 * n; sway = mix(sway, 0.1, n);
      }
      gallery.tick(clock, step, goal ? target : -1, over);
    }
    cam.up.copy(up); cam.position.copy(pos); cam.lookAt(look); side.set(1, 0, 0).applyQuaternion(cam.quaternion); cam.position.addScaledVector(side, px * sway); side.set(0, 1, 0).applyQuaternion(cam.quaternion); cam.position.addScaledVector(side, py * sway * 0.6); if (sway > 0.001) cam.lookAt(look);
    cam.fov = fov; cam.aspect = W / H; if (ox || oy) cam.setViewOffset(W, H, -ox * W, oy * H, W, H); else cam.clearViewOffset(); cam.updateProjectionMatrix(); return scene;
  };
  const GLOW: Record<Shot, number> = { room: 0.26, whirl: 0.18, hall: 0.34, wake: 0.22 };
  const draw = () => {
    const t = now; slot = -1; uSky.uT.value = clock; if (t > 0.3 && warm) gallery.load((p) => queue.push(p), opt.still ? draw : undefined);
    const shot: Shot = t < DIVE ? "room" : t < LAND ? "whirl" : t < WAKE ? "hall" : "wake";
    // While one scene hands over to the next, the next one is already being filmed.
    const after: Shot | null = shot === "room" && t > ZOOM ? "whirl" : shot === "whirl" && t > LAND - MELT ? "hall" : shot === "hall" && t > WAKE - MELT ? "wake" : null;
    const k = after === "hall" ? (t - LAND + MELT) / MELT : after === "wake" ? (t - WAKE + MELT) / MELT : 0; melt[0].mesh.visible = melt[1].mesh.visible = false;
    if (after) { const s = shoot(after, t, ahead); renderer.setRenderTarget(next); renderer.render(s, ahead); renderer.setRenderTarget(null); }
    if (after === "hall") { melt[0].mesh.visible = true; melt[0].u.uK.value = k; } if (after === "wake") { melt[1].mesh.visible = true; melt[1].u.uK.value = k; }
    const scene = shoot(shot, t, cam); bloom.strength = after ? mix(GLOW[shot], GLOW[after], shot === "room" ? ramp(t, DIVE - 0.9, DIVE) : k) : GLOW[shot]; if (shot === "hall") bloom.strength *= 1 - near * 0.9;
    if (composer) { pass.scene = scene; composer.render(); } else renderer.render(scene, cam);
    opt.onFrame(t, slot, cut);
  };
  /** Get every scene compiled and onto the graphics card before anyone scrolls, so nothing hitches on first sight. */
  let warm = false; const queue: Texture[] = []; const ahead = new PerspectiveCamera(50, 1, 0.05, 120);
  const heat = async () => { gallery.spell(1, 0.5); try { await Promise.all([renderer.compileAsync(whirl, cam), renderer.compileAsync(gallery.scene, cam)]); } catch { /* compiled on first use instead */ } for (const s of [whirl, gallery.scene]) { const hidden: Object3D[] = []; s.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; hidden.push(o); } }); renderer.setRenderTarget(next); renderer.render(s, ahead); renderer.setRenderTarget(null); if (composer) { pass.scene = s; composer.render(); } draw(); hidden.forEach((o) => (o.frustumCulled = true)); await new Promise((r) => requestAnimationFrame(r)); } warm = true; };
  const fit = () => { W = host.clientWidth || 1; H = host.clientHeight || 1; renderer.setSize(W, H, false); composer?.setPixelRatio(renderer.getPixelRatio()); composer?.setSize(W, H); { const r = renderer.getPixelRatio() * 0.5; bloom.setSize(W * r, H * r); const x = Math.round(W * r * 2), y = Math.round(H * r * 2); next.setSize(x, y); for (const u of [melt[0].u, melt[1].u, girl.look]) u.uRes.value.set(x, y); } if (opt.still) draw(); };
  // If frames run long, trade a little sharpness for smoothness. If that changes nothing, the browser is capping the
  // frame rate (battery saver does), so take the sharpness back and leave it alone.
  let sum = 0, seen = 0, before = 0, tries = 0, capped = false; const full = renderer.getPixelRatio();
  const watch = (ms: number) => {
    if (ms > 100 || capped || !warm) return; sum += ms; if (++seen < 45) return; const mean = sum / seen, r = renderer.getPixelRatio(); sum = seen = 0; if (mean < 20) { tries = 0; return; }
    if (tries && mean > before * 0.9) { if (tries > 1) { capped = true; renderer.setPixelRatio(full); fit(); return; } } else { tries = 0; before = mean; }
    if (r > 0.8) { tries++; renderer.setPixelRatio(Math.max(0.8, r * 0.84)); fit(); }
  };
  const move = (e: PointerEvent) => { mx = (e.clientX / innerWidth) * 2 - 1; my = 1 - (e.clientY / innerHeight) * 2; };
  // The film has weight: it eases into motion and out of it, so wheel notches blur into one move.
  // It also has a top speed, lower once we're through the window, so a hard flick can't skip the good part.
  const SMOOTH = 0.8, pace = () => mix(1.1, 0.62, even(now, 1.6, 2.6)) * Math.min(1.35, 1 + 0.1 * Math.max(0, Math.abs(want - now) - 5));
  const glide = (dt: number) => { const w = 2 / SMOOTH, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), far = pace() * SMOOTH, d = Math.min(far, Math.max(-far, now - want)), aim = now - d, m = (vel + w * d) * dt; vel = (vel - w * m) * e; now = aim + (d + m) * e; if (Math.abs(want - now) < 0.0004 && Math.abs(vel) < 0.002) { now = want; vel = 0; } };
  /** The walk: a steady pace you can push along, hold back or stop. */
  const STRIDE = 0.34, stride = (dt: number) => {
    const inside = now > LAND && now < RISE + 0.3 && cut < 1; along = Math.min(1, Math.max(0, along + (walking && inside ? dt : -dt) / 2.2)); if (!along) return;
    const go = walking && !paused && !goal && along > 0.55 ? STRIDE : 0; tread += (go - tread) * (1 - Math.exp(-dt * 1.8)); spot = Math.min(END, Math.max(0, spot + tread * dt)); tour += (spot - tour) * (1 - Math.exp(-dt * 5));
    if (walking && along === 1 && !goal && !paused && spot === END && END - tour < 0.004) { walking = false; opt.onArrive(); }
  };
  const loop = (n: number) => { raf = requestAnimationFrame(loop); const dt = (step = Math.min(0.05, (n - last) / 1000 || 0)); near = Math.min(1, Math.max(0, near + (goal ? dt : -dt) / 1.05)); aim += (gallery.pics[target].a - aim) * (1 - Math.exp(-dt * 4.5)); if (last) watch(n - last); last = n; clock += dt; hop = Math.max(0, hop - dt); const gap = Math.abs(want - now), far = gap > 3.5 && (hop > 0 || cut > 0); cut = Math.min(1, Math.max(0, cut + (far ? dt : -dt) / 0.3)); if (far && cut === 1) { now = want; vel = 0; if (walking) along = 1; } else if (along === 1) { now = want; vel = 0; } else if (!far) glide(dt); stride(dt); { const p = queue.shift(); if (p) renderer.initTexture(p); } px += (mx - px) * dt * 3; py += (my - py) * dt * 3; draw(); };
  const ro = new ResizeObserver(fit); ro.observe(host); fit();
  if (!opt.still) { addEventListener("pointermove", move, { passive: true }); raf = requestAnimationFrame(loop); void heat(); } else warm = true;
  const ray = new Raycaster();
  return {
    seek(t) { /* The scrollbar or the End key, not a flick */ if (Math.abs(t - want) > 6) hop = 0.7; want = t; if (opt.still) { const s = STILLS.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)); if (s !== now || !clock) { now = s; clock = 2; draw(); } } },
    leap() { hop = 0.7; },
    focus(work, uv) { if (work === null) goal = 0; else { if (near < 0.05) { aim = gallery.pics[work].a; high = gallery.pics[work].y; } target = work; goal = 1; if (walking) spot = slotOf(work); const u = gallery.pics[work].u; u.uHit.value.copy(uv ?? new Vector2(0.5, 0.5)); u.uAge.value = opt.still ? 9 : 0; } if (opt.still) { near = goal; aim = gallery.pics[target].a; high = gallery.pics[target].y; draw(); } },
    pick(x, y) { if (now < SHOW - 0.4 || now > RISE + 0.2) return null; const q = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new Vector2(((x - q.left) / q.width) * 2 - 1, 1 - ((y - q.top) / q.height) * 2), cam); const hit = ray.intersectObjects(gallery.pics.map((p) => p.mesh))[0]; return hit ? { work: hit.object.userData.work, uv: hit.uv!.clone() } : null; },
    hover(work) { over = work; },
    walk(on) { if (on && !walking) { spot = tour = tread = 0; } walking = on; paused = false; },
    pause(on) { paused = on; },
    nudge(by) { spot = Math.min(END, Math.max(0, spot + by)); },
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("pointermove", move); composer?.dispose(); next.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
