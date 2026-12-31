import { ACESFilmicToneMapping, AdditiveBlending, BackSide, Color, DirectionalLight, HalfFloatType, HemisphereLight, Matrix3, Matrix4, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, PointsMaterial, Quaternion, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { disc, HEAD, makeGirl, OPEN } from "./girl";
import { BRAIN_Z, makeMind, SWIRL, TEXT_Z } from "./mind";
import { dust, glowTexture, makeRoom } from "./room";
import { bakeNebula, coffeeMaterial, dome, portalMaterial, steamMaterial, uSky } from "./sky";
import type { V3 } from "./sdf";

/** The film is measured in screens of scrolling. ENTER = into her head, WAKE = back out of the mug. */
export const LENGTH = 13.4, ENTER = 4.2, WAKE = 11.4;
/** With reduced motion the film becomes a handful of stills. */
const STILLS = [0, 2.45, 3.7, 5.7, 7.5, 8.6, 9.7, LENGTH];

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

export interface Film { seek(t: number): void; destroy(): void }
export function makeFilm(host: HTMLElement, opt: { still: boolean; onFrame(t: number): void }): Film {
  const phone = innerWidth < 760, renderer = new WebGLRenderer({ antialias: phone, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true"); host.append(renderer.domElement);
  const cam = new PerspectiveCamera(30, 1, 0.006, 120), world = new Scene(); world.add(dome("world"));
  const pm = new PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); world.environment = env; const nebula = bakeNebula(renderer, phone ? 384 : 640);

  const room = makeRoom(), girl = makeGirl(); world.add(room.root, girl.root);
  const portal = new Mesh(new SphereGeometry(0.126, 40, 28), portalMaterial()); portal.position.set(0, 0.035, -0.03); girl.head.add(portal);
  // Closes the inside of the skull, so the hole never shows the room behind her.
  const lining = new Mesh(new SphereGeometry(0.139, 40, 28), new MeshBasicMaterial({ color: "#1b0a4a", side: BackSide })); lining.position.set(0, 0.03, -0.012); girl.head.add(lining);
  const coffee = new Mesh(disc(0.0408), coffeeMaterial(0.0408, 2.2)); coffee.position.y = 0.034; girl.mug.add(coffee);
  const steam = new Mesh(new PlaneGeometry(0.15, 0.3, 1, 1), steamMaterial()); world.add(steam);
  const motes = new Points(dust(90, [1.9, 1.3, 1.9], [0, 1.4, -1.1]), new PointsMaterial({ size: 0.013, map: glowTexture(), color: "#ffc58a", transparent: true, opacity: 0.6, depthWrite: false, blending: AdditiveBlending })); world.add(motes);
  const fill = new HemisphereLight("#8d7cff", "#3a1d3f", 0.55), front = new DirectionalLight("#a79cff", 1.5), rim = new DirectionalLight("#9a86ff", 2.4); front.position.set(1.6, 3.2, 4.2); front.target.position.set(0, 1.2, -0.8); rim.position.set(-3.2, 3.2, -6); world.add(fill, front, front.target, rim);
  front.castShadow = true; front.shadow.mapSize.setScalar(phone ? 1024 : 2048); Object.assign(front.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 0.5, far: 11 }); front.shadow.bias = -0.0006; front.shadow.normalBias = 0.012; front.shadow.radius = 4;

  const mind = makeMind(phone, ["$65M", "93%", "13"]); mind.scene.environment = env; mind.scene.environmentIntensity = 0.3;

  // Camera: position, target, field of view
  const mid: V3 = [HEAD[0], HEAD[1] + 0.035, HEAD[2] - 0.03], gate = OPEN.clone().multiplyScalar(0.132).add(new Vector3(...mid));
  const above = OPEN.clone().multiplyScalar(0.5).add(new Vector3(...mid));
  const inside = curve([
    [0, 0.95, 1.5, 4.0, 0, 1.4, -0.6, 30], [1.0, 0.6, 1.46, 2.7, 0, 1.36, -0.65, 30], [1.9, 0.16, 1.4, 0.72, 0, 1.25, -0.7, 31], [2.6, 0.72, 1.42, 0.02, 0, 1.3, -0.68, 32],
    [3.2, 0.82, 1.72, -0.68, 0, 1.38, -0.74, 34], [3.75, above.x, above.y, above.z, ...mid, 42], [ENTER, gate.x, gate.y, gate.z, ...mid, 50],
  ]);
  const wake = curve([
    [WAKE, 0, 1.0, -0.485, 0, 0.9, -0.485, 50, 0], [11.85, 0, 1.28, -0.44, 0, 0.93, -0.45, 46, 0.05], [12.35, 0.12, 1.84, -0.62, 0, 1.05, -0.3, 44, 0.4], [LENGTH, 0.5, 1.5, -2.12, -0.04, 1.38, 0, 38, 1],
  ]);
  const dream = curve([
    [0, 0, 0, 0, 0, 0, -1], [0.9, 0.6, 0.3, -2.2, 0, 0.2, BRAIN_Z], [1.75, 0, 0.7, -8.2, 0, 0.4, BRAIN_Z - 1], [2.25, 0, 0.9, BRAIN_Z + 0.5, 0, 0.5, TEXT_Z], [2.9, 0.9, 0.2, -26, 0, 0, TEXT_Z], [3.8, -1.2, -0.3, -27, 0, 0, TEXT_Z], [4.8, 1.2, 0.3, -27.6, 0, 0, TEXT_Z], [5.7, 0, 1.2, -28.5, 0, -0.6, TEXT_Z],
    [6.35, 0, 5.5, -36, SWIRL.x, SWIRL.y - 1, SWIRL.z + 1], [6.85, 0, -1.5, -46.8, SWIRL.x, SWIRL.y - 6, SWIRL.z], [7.2, 0, -14.5, -49.8, SWIRL.x, SWIRL.y - 12, SWIRL.z],
  ]);
  { const m = new Matrix4().lookAt(gate, new Vector3(...mid), new Vector3(0, 1, 0)); uSky.uIn.value = new Matrix3().setFromMatrix4(m).transpose(); }

  const composer = phone ? null : new EffectComposer(renderer, new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: devicePixelRatio > 1.3 ? 2 : 4 })), pass = new RenderPass(world, cam), bloom = new UnrealBloomPass(new Vector2(4, 4), 0.42, 0.5, 0.95);
  composer?.addPass(pass); composer?.addPass(bloom); composer?.addPass(new OutputPass());

  let W = 1, H = 1, want = 0, now = 0, clock = 0, mx = 0, my = 0, px = 0, py = 0, raf = 0, last = 0;
  const pos = new Vector3(), look = new Vector3(), up = new Vector3(), side = new Vector3(), night = { front: new Color("#a79cff"), fill: new Color("#8d7cff"), puff: new Color("#5a45a8") }, day = { front: new Color("#ffa25e"), fill: new Color("#ffb7a0"), puff: new Color("#ffb08e") }, q = new Quaternion();
  const draw = () => {
    const t = now, tall = W / H < 0.9, wide = Math.min(1, W / H / 1.6); uSky.uT.value = clock; let fov = 50, ox = 0, oy = 0, scene = world, sway = 0.05;
    if (t < ENTER || t >= WAKE) {
      const end = t >= WAKE, v = (end ? wake : inside)(t); pos.set(v[0], v[1], v[2]); look.set(v[3], v[4], v[5]); fov = v[6]; up.set(0, 1, 0);
      if (end) { up.set(0, v[7], 1 - v[7]).normalize(); const k = ramp(t, 12.4, LENGTH); if (tall) { fov = mix(fov, 50, k); oy = 0.13 * k; } else ox = -0.17 * k * wide; sway = 0.06 * k; }
      else { const k = 1 - ramp(t, 0.5, 1.7); if (tall) { fov = mix(mix(fov, 41, 1 - ramp(t, 2.7, 3.5)), 47, 1 - ramp(t, 0.6, 1.9)); oy = 0.15 * k; } else ox = 0.225 * k * wide; sway = 0.12 * (1 - ramp(t, 2.8, 3.8)) * mix(1, 0.4, ramp(t, 0.5, 1.8)); }
      uSky.uDawn.value = end ? 1 : 0; const c = end ? day : night; front.color.copy(c.front); front.intensity = end ? 3.2 : 1.5; front.position.set(end ? -0.6 : 1.6, end ? 1.9 : 3.2, 4.4); fill.color.copy(c.fill); fill.intensity = end ? 0.7 : 0.55; rim.intensity = end ? 0.8 : 2.4; world.environmentIntensity = end ? 0.34 : 0.2;
      room.lamps.forEach((l, i) => (l.intensity = [1.25, 1.5, 0.12][i] * (end ? (i ? 0.35 : 0.05) : 1))); room.lampShade.emissiveIntensity = end ? 0.12 : 1.15; room.sprites[0].visible = !end; room.puffs.forEach((p, i) => { if (i % 3) p.material.color.copy(c.puff); });
      const sip = end ? 0 : ramp(t, 1.75, 2.4), crack = end ? 0 : clamp((t - 2.75) / 1.25);
      girl.pose({ sip, shut: end ? 0 : ramp(t, 2.15, 2.4), crack, gold: end ? 1 : 0, t: clock, turn: end ? -0.12 : 0.16 }); portal.visible = lining.visible = crack > 0.001; portal.scale.setScalar(0.9 + 0.1 * crack);
      room.tail.rotation.z = Math.sin(clock * 1.3) * 0.06; motes.position.y = Math.sin(clock * 0.2) * 0.05; motes.rotation.y = Math.sin(clock * 0.07) * 0.08;
      girl.mug.getWorldPosition(steam.position); steam.position.y += 0.19; q.copy(cam.quaternion); steam.rotation.y = Math.atan2(pos.x - steam.position.x, pos.z - steam.position.z); (steam.material.uniforms.uA.value as number) = (1 - sip) * (end ? ramp(t, 12.4, 13) : 1); steam.visible = (1 - sip) > 0.02;
      coffee.material.uniforms.uT.value = clock;
    } else {
      const m = t - ENTER, v = dream(m); pos.set(v[0], v[1], v[2]); look.set(v[3], v[4], v[5]); up.set(0, 1, 0); scene = mind.scene; sway = 0.5 * ramp(m, 0.2, 1) * (1 - ramp(m, 5.9, 6.6));
      const stage = ramp(m, 0, 0.95) + ramp(m, 1.95, 2.95) + ramp(m, 3.65, 4.15) + ramp(m, 4.75, 5.25) + ramp(m, 5.8, 6.7); uSky.uBrew.value = ramp(m, 5.7, 6.7) * 0.85;
      if (tall) fov = 58; mind.u.uFit.value = Math.min(1, (W / H) * (tall ? 1.16 : 0.98)) * 0.8; mind.u.uLift.value = tall ? 1.4 : 1.5;
      up.set(Math.sin(ramp(m, 6.2, 7.2) * 1.5), 1, 0).normalize(); if (m > 6.2) up.lerp(side.set(0.3, 0, -1), ramp(m, 6.2, 6.8)).normalize();
      mind.set({ stage, turn: mix(1.25, 0, ramp(m, 0.7, 1.75)), threads: ramp(m, 0.1, 0.8) * (1 - ramp(m, 5.4, 6.2)), whirl: ramp(m, 5.5, 6.2), t: clock });
    }
    cam.up.copy(up); cam.position.copy(pos); cam.lookAt(look); side.set(1, 0, 0).applyQuaternion(cam.quaternion); cam.position.addScaledVector(side, px * sway); side.set(0, 1, 0).applyQuaternion(cam.quaternion); cam.position.addScaledVector(side, py * sway * 0.6); if (sway > 0.001) cam.lookAt(look);
    cam.fov = fov; cam.aspect = W / H; if (ox || oy) cam.setViewOffset(W, H, -ox * W, oy * H, W, H); else cam.clearViewOffset(); cam.updateProjectionMatrix();
    bloom.strength = t < ENTER ? 0.26 : t < WAKE ? 0.4 - 0.2 * ramp(t, 9.9, 10.4) : 0.22;
    if (composer) { pass.scene = scene; composer.render(); } else renderer.render(scene, cam);
    opt.onFrame(t);
  };
  const fit = () => { W = host.clientWidth || 1; H = host.clientHeight || 1; renderer.setSize(W, H, false); composer?.setPixelRatio(renderer.getPixelRatio()); composer?.setSize(W, H); { const r = renderer.getPixelRatio() * 0.5; bloom.setSize(W * r, H * r); } if (opt.still) draw(); };
  // If frames run long, trade a little sharpness for smoothness.
  let slow = 0, seen = 0; const watch = (ms: number) => { if (ms > 100) return; seen++; if (ms > 21) slow++; if (seen < 45) return; const r = renderer.getPixelRatio(); if (slow > 14 && r > 0.8) { renderer.setPixelRatio(Math.max(0.8, r * 0.84)); fit(); } seen = slow = 0; };
  const move = (e: PointerEvent) => { mx = (e.clientX / innerWidth) * 2 - 1; my = 1 - (e.clientY / innerHeight) * 2; };
  const loop = (n: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (n - last) / 1000 || 0); if (last) watch(n - last); last = n; clock += dt; const e = 1 - Math.exp(-dt * 6.5); now += (want - now) * e; if (Math.abs(want - now) < 0.0005) now = want; px += (mx - px) * dt * 3; py += (my - py) * dt * 3; draw(); };
  const ro = new ResizeObserver(fit); ro.observe(host); fit();
  if (!opt.still) { addEventListener("pointermove", move, { passive: true }); raf = requestAnimationFrame(loop); }
  return {
    seek(t) { want = t; if (opt.still) { const s = STILLS.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)); if (s !== now || !clock) { now = s; clock = 2; draw(); } } },
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("pointermove", move); composer?.dispose(); nebula.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
