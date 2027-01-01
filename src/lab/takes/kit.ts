import { ACESFilmicToneMapping, type BufferGeometry, Color, DirectionalLight, HalfFloatType, HemisphereLight, Light, type Material, Mesh, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, SRGBColorSpace, TextureLoader, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type Object3D, type Texture } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { disc, makeGirl } from "../film/girl";
import { makeRoom } from "../film/room";
import { coffeeMaterial, dome, steamMaterial, uSky } from "../film/sky";

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Slow in, slow out. */
export const ease = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** The same, gentler at both ends. */
export const ramp = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
/** One smooth line through [time, ...values]. It never overshoots a key, so a hold is really a hold. */
export function curve(keys: number[][]) {
  const n = keys[0].length, tan = keys.map((k, i) => { const a = keys[Math.max(0, i - 1)], b = keys[Math.min(keys.length - 1, i + 1)]; return k.map((_, j) => { if (!i || i === keys.length - 1) return 0; const l = (k[j] - a[j]) / (k[0] - a[0]), r = (b[j] - k[j]) / (b[0] - k[0]); return l * r <= 0 ? 0 : (2 * l * r) / (l + r); }); });
  return (t: number) => {
    let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], d = b[0] - a[0], u = clamp((t - a[0]) / d), u2 = u * u, u3 = u2 * u, out: number[] = [];
    for (let j = 1; j < n; j++) out.push((2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * d * tan[i][j] + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * d * tan[i + 1][j]);
    return out;
  };
}

/** The opening everyone shares, as camera keys: [time, position, target, field of view]. Each film adds its own keys after the sip. */
export const OPEN = [[0, 0.95, 1.5, 4.0, 0, 1.4, -0.6, 30], [1.0, 0.56, 1.46, 2.45, 0, 1.35, -0.65, 30], [1.95, 0.2, 1.41, 0.85, 0, 1.27, -0.7, 31]];
/** Where every film ends: behind her, looking out at the sunrise. */
export const HOME = [0.5, 1.5, -2.12, -0.04, 1.38, 0, 38];

export interface Look { ox?: number; oy?: number; sway?: number; near?: number; up?: Vector3; cam?: PerspectiveCamera }
export interface Kit {
  renderer: WebGLRenderer; world: Scene; cam: PerspectiveCamera; env: Texture; phone: boolean; room: ReturnType<typeof makeRoom>; girl: ReturnType<typeof makeGirl>; coffee: Mesh<BufferGeometry, Material>; art: Record<string, string>;
  readonly size: { w: number; h: number; /** Taller than it is wide. */ tall: boolean; /** Pixels in the drawing. */ px: Vector2 };
  readonly clock: number;
  /** Load a picture. */ picture(url: string): Texture;
  /** Point a camera: position, target, field of view. */ aim(v: number[], o?: Look): PerspectiveCamera;
  /** Pose the room for the opening and point the camera; the headline sits beside the window. */ open(t: number, v: number[]): void;
  /** The room at the end of the night. k: how far the closing layout has come in. */ close(v: number[], k: number, up?: Vector3): void;
  /** 0 is night, 1 is sunrise. */ light(dawn: number): void;
  /** Draw a scene to the screen. */ show(scene: Scene, glow: number, cam?: PerspectiveCamera): void;
  /** Draw a scene into a texture. */ film(scene: Scene, cam: PerspectiveCamera, to: WebGLRenderTarget): void;
  /** A texture as big as the screen, kept that way. */ target(scale?: number): WebGLRenderTarget;
  /** Extra step between drawing and glow. */ insert(p: Pass): void;
  /** Pin a caption to a point on screen, in pixels from the middle. */ pin(name: string, x: number, y: number): void;
  /** The element marked data-part="name" in this film's page, to move or style from the scene. Look it up once, not every frame. */ part(name: string): HTMLElement | null;
}
export interface Take { draw(t: number): void; /** Scenes to get ready before anyone scrolls. */ scenes?: Scene[] }
export interface Player { seek(t: number): void; leap(): void; destroy(): void }
export interface Options { length: number; stills: number[]; still: boolean; art: Record<string, string>; onFrame(t: number, cut: number): void; pin(name: string, x: number, y: number): void; part(name: string): HTMLElement | null }

export function play(host: HTMLElement, make: (kit: Kit) => Take, opt: Options): Player {
  const phone = innerWidth < 760, renderer = new WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true"); host.append(renderer.domElement);
  const cam = new PerspectiveCamera(30, 1, 0.006, 400), world = new Scene(); world.add(dome());
  const pm = new PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); world.environment = env;
  const room = makeRoom(phone), girl = makeGirl(); world.add(room.root, girl.root);
  const coffee = new Mesh<BufferGeometry, Material>(disc(0.0408), coffeeMaterial(0.0408, 2.2)); coffee.position.y = 0.034; girl.mug.add(coffee); const steam = new Mesh(new PlaneGeometry(0.15, 0.3), steamMaterial()); world.add(steam);
  const fill = new HemisphereLight("#8d7cff", "#3a1d3f", 0.55), front = new DirectionalLight("#a79cff", 1.5), rim = new DirectionalLight("#9a86ff", 2.4); front.target.position.set(0, 1.2, -0.8); rim.position.set(-3.2, 3.2, -6); world.add(fill, front, front.target, rim);
  front.castShadow = true; front.shadow.mapSize.setScalar(phone ? 1024 : 2048); Object.assign(front.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 0.5, far: 11 }); front.shadow.bias = -0.0006; front.shadow.normalBias = 0.012; front.shadow.radius = 4;

  // Draw in high range, add a little glow, then grade. The last step also dithers, so dark gradients never band.
  const samples = devicePixelRatio > 1.3 ? 2 : 4, composer = new EffectComposer(renderer, new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples })), pass = new RenderPass(world, cam), bloom = new UnrealBloomPass(new Vector2(4, 4), 0.3, 0.6, 0.95); bloom.enabled = !phone;
  const finish = new ShaderPass({ name: "finish", uniforms: { tDiffuse: { value: null } }, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vU; void main(){ vec3 c=max(texture2D(tDiffuse,vU).rgb,0.); vec2 q=vU-.5; c*=1.-dot(q,q)*.32; gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); gl_FragColor.rgb+=(n-.5)/200.; }` });
  composer.addPass(pass); composer.addPass(bloom); composer.addPass(finish);

  const size = { w: 1, h: 1, tall: false, px: new Vector2(1, 1) }, targets: { t: WebGLRenderTarget; k: number }[] = [], loader = new TextureLoader(), side = new Vector3(), look = new Vector3(), UP = new Vector3(0, 1, 0);
  const c = { nf: new Color("#a79cff"), df: new Color("#ffa25e"), nh: new Color("#8d7cff"), dh: new Color("#ffb7a0"), np: new Color("#5a45a8"), dp: new Color("#ffb08e") }, bright = room.puffs.map((p) => p.material.color.clone());
  let want = 0, now = 0, clock = 0, mx = 0, my = 0, px = 0, py = 0, raf = 0, last = 0, vel = 0, cut = 0, hop = 0, warm = false, gone = false, dawn = -1;

  const kit: Kit = {
    renderer, world, cam, env, phone, room, girl, coffee, art: opt.art, size, get clock() { return clock; },
    picture(url) { const t = loader.load(url, async (p) => { /* Unpack it now, out of sight, not in the frame where it first appears. */ await (p.image as HTMLImageElement).decode?.().catch(() => {}); if (gone) return; renderer.initTexture(p); if (opt.still) draw(); }); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; },
    aim(v, o = {}) {
      const k = o.cam ?? cam, s = o.sway ?? 0.05; k.up.copy(o.up ?? UP); k.near = o.near ?? 0.006; k.position.set(v[0], v[1], v[2]); look.set(v[3], v[4], v[5]); k.lookAt(look);
      if (s) { side.set(1, 0, 0).applyQuaternion(k.quaternion); k.position.addScaledVector(side, px * s); side.set(0, 1, 0).applyQuaternion(k.quaternion); k.position.addScaledVector(side, py * s * 0.6); k.lookAt(look); }
      k.fov = v[6]; k.aspect = size.w / size.h; if (o.ox || o.oy) k.setViewOffset(size.w, size.h, -(o.ox ?? 0) * size.w, (o.oy ?? 0) * size.h, size.w, size.h); else k.clearViewOffset(); k.updateProjectionMatrix(); k.updateMatrixWorld(); return k;
    },
    light(d) {
      if (d === dawn) return; dawn = d; uSky.uDawn.value = d; front.color.lerpColors(c.nf, c.df, d); front.intensity = mix(1.5, 3.2, d); front.position.set(mix(1.6, -0.6, d), mix(3.2, 1.9, d), 4.3); fill.color.lerpColors(c.nh, c.dh, d); fill.intensity = mix(0.55, 0.7, d); rim.intensity = mix(2.4, 0.8, d); world.environmentIntensity = mix(0.2, 0.34, d);
      room.lamps.forEach((l, i) => (l.intensity = [1.25, 1.5, 0.12][i] * mix(1, i ? 0.35 : 0.05, d))); room.lampShade.emissiveIntensity = mix(1.15, 0.12, d); room.sprites[0].material.opacity = 0.33 * (1 - d); room.puffs.forEach((p, i) => p.material.color.copy(bright[i]).lerp(c.dp, i % 3 ? d : 0));
    },
    open(t, v) {
      kit.light(0); const sip = ramp(t, 1.5, 2.05) * (1 - ramp(t, 2.25, 2.8)), k = 1 - ramp(t, 0.4, 1.7), tall = size.tall; room.ellie.tick(clock); girl.pose({ sip, shut: ramp(t, 1.8, 2.05) * (1 - ramp(t, 2.25, 2.55)), dive: 0, t: clock, turn: 0.16 });
      const w = [...v]; if (tall) w[6] = mix(41, 47, 1 - ramp(t, 0.4, 1.9)) + Math.max(0, v[6] - 31); kit.aim(w, tall ? { oy: 0.15 * k, sway: 0.1 * mix(0.4, 1, k) } : { ox: 0.225 * k * Math.min(1, size.w / size.h / 1.6), sway: 0.1 * mix(0.4, 1, k) }); plume((1 - sip) * (1 - ramp(t, 2.8, 3.2)));
    },
    close(v, k, up) {
      kit.light(1); room.ellie.tick(clock); girl.pose({ sip: 0, shut: 0, dive: 0, t: clock, turn: -0.12 }); const w = [...v]; if (size.tall) w[6] = mix(v[6], 50, k); kit.aim(w, { up, sway: 0.06 * k, ...(size.tall ? { oy: 0.13 * k } : { ox: -0.17 * k * Math.min(1, size.w / size.h / 1.6) }) }); plume(k);
    },
    show(scene, glow, k = cam) { pass.scene = scene; pass.camera = k; bloom.strength = glow; composer.render(); },
    film(scene, k, to) { renderer.setRenderTarget(to); renderer.clear(); renderer.render(scene, k); renderer.setRenderTarget(null); },
    target(k = 1) { const t = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: k === 1 ? samples : 0 }); targets.push({ t, k }); return t; },
    insert(p) { composer.insertPass(p, 1); }, pin: opt.pin, part: opt.part,
  };
  /** The little curl of steam above the mug. */
  const plume = (a: number) => { steam.visible = a > 0.02; if (!steam.visible) return; girl.mug.getWorldPosition(steam.position); steam.position.y += 0.19; steam.rotation.y = Math.atan2(cam.position.x - steam.position.x, cam.position.z - steam.position.z); steam.material.uniforms.uA.value = a; };
  const take = make(kit), draw = () => { uSky.uT.value = clock; take.draw(now); opt.onFrame(now, cut); };

  const fit = () => {
    size.w = host.clientWidth || 1; size.h = host.clientHeight || 1; size.tall = size.w / size.h < 0.9; const r = renderer.getPixelRatio(); renderer.setSize(size.w, size.h, false); composer.setPixelRatio(r); composer.setSize(size.w, size.h); size.px.set(Math.round(size.w * r), Math.round(size.h * r)); bloom.setSize(size.px.x / 2, size.px.y / 2); for (const { t, k } of targets) t.setSize(Math.round(size.px.x * k), Math.round(size.px.y * k)); if (opt.still) draw();
  };
  // If frames run long, trade a little sharpness for smoothness. If that changes nothing, the browser is capping the
  // frame rate (battery saver does), so take the sharpness back and leave it alone.
  let sum = 0, seen = 0, before = 0, tries = 0, capped = false; const full = renderer.getPixelRatio();
  const watch = (ms: number) => {
    if (ms > 100 || capped || !warm) return; sum += ms; if (++seen < 45) return; const mean = sum / seen, r = renderer.getPixelRatio(); sum = seen = 0; if (mean < 20) { tries = 0; return; }
    if (tries && mean > before * 0.9) { if (tries > 1) { capped = true; renderer.setPixelRatio(full); fit(); return; } } else { tries = 0; before = mean; }
    if (r > 0.8) { tries++; renderer.setPixelRatio(Math.max(0.8, r * 0.84)); fit(); }
  };
  // The camera has weight: it eases into motion and out of it, and has a top speed, so a hard flick can't skip the good part.
  const SMOOTH = 0.85, pace = () => 0.72 * Math.min(1.5, 1 + 0.12 * Math.max(0, Math.abs(want - now) - 4));
  const glide = (dt: number) => { const w = 2 / SMOOTH, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), far = pace() * SMOOTH, d = clamp(now - want, -far, far), aim = now - d, m = (vel + w * d) * dt; vel = (vel - w * m) * e; now = aim + (d + m) * e; if (Math.abs(want - now) < 0.0004 && Math.abs(vel) < 0.002) { now = want; vel = 0; } };
  const loop = (n: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (n - last) / 1000 || 0); if (last) watch(n - last); last = n; clock += dt; hop = Math.max(0, hop - dt); const far = Math.abs(want - now) > 2.5 && (hop > 0 || cut > 0); cut = clamp(cut + (far ? dt : -dt) / 0.35); if (far && cut === 1) { now = want; vel = 0; } else if (!far) glide(dt); px += (mx - px) * dt * 2.5; py += (my - py) * dt * 2.5; draw(); };
  /** Compile everything and put it on the graphics card first, so nothing hitches on first sight. That includes what is still hidden. */
  const heat = async () => {
    for (const s of take.scenes ?? []) {
      // Compiled for a texture, because that is what every scene is drawn into: aimed at the screen, three.js would build different shaders.
      renderer.setRenderTarget(spare); const ready = renderer.compileAsync(s, cam); renderer.setRenderTarget(null); try { await ready; } catch { /* compiled on first use instead */ } if (gone) return;
      const culled: Object3D[] = [], unseen: Object3D[] = []; s.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } if (!o.visible) { let lamp = false; o.traverse((x) => { lamp ||= x instanceof Light; }); if (!lamp) { o.visible = true; unseen.push(o); } } });
      kit.film(s, cam, spare); culled.forEach((o) => (o.frustumCulled = true)); unseen.forEach((o) => (o.visible = false)); await new Promise((r) => requestAnimationFrame(r));
    } warm = true;
  };
  const spare = new WebGLRenderTarget(64, 64, { type: HalfFloatType, samples });
  const move = (e: PointerEvent) => { mx = (e.clientX / innerWidth) * 2 - 1; my = 1 - (e.clientY / innerHeight) * 2; }, ro = new ResizeObserver(fit); ro.observe(host); fit();
  if (!opt.still) { addEventListener("pointermove", move, { passive: true }); raf = requestAnimationFrame(loop); void heat(); }
  return {
    seek(t) { if (Math.abs(t - want) > 6) hop = 0.7; want = t; if (opt.still) { const s = opt.stills.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)); if (s !== now || !clock) { now = s; clock = 2; draw(); } } },
    leap() { hop = 0.7; },
    destroy() { gone = true; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("pointermove", move); composer.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
