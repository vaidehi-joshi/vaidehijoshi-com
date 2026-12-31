import { CircleGeometry, ExtrudeGeometry, Group, Matrix4, Mesh, type MeshPhysicalMaterial, Path, PlaneGeometry, Scene, ShaderMaterial, Shape, Vector2, Vector3, type BufferGeometry, type Texture } from "three";
import { highlights } from "../../data/works";
import { cuts } from "./cuts";
import { clamp, curve, ease, HOME, mix, OPEN, ramp, type Kit, type Take } from "./kit";
import { word } from "./letters";
import { COFFEE_FRAG, COFFEE_VERT, dawnOnLake, DISC, GILT_FRAG, lake, LAKE_FRAG, LAKE_VERT, PICTURE_FRAG, WORD_FRAG, WORD_VERT } from "./water-shaders";

/** The moon is in her coffee, the coffee is a lake, and by the time we look up from it again the moon is the sun. */
export default function make(kit: Kit): Take {
  const cut = cuts.water, F = cut.facts, RAD = Math.PI / 180;
  /** UP: level with the horizon, where the moon and its reflection meet in one disc.
   *  IN: the coffee fills the frame and becomes the lake. OUT: the lake becomes the coffee again. LOW: how far above the coffee we are then. */
  const IN = 4.3, UP = 5.65, DOWN = 14.45, OUT = 15.65, LOW = 0.03, HIGH = 4, REST = new Vector3(0, 0.974, -0.485);

  // The locks in front of her shoulders slide back behind them while the mug fills the picture, so only mug, hands and sleeves are left.
  const back = { value: 0 };
  kit.world.traverse((o) => {
    const m = (o as Mesh).material as MeshPhysicalMaterial | undefined; if (!m?.isMeshPhysicalMaterial || m.sheenColor.getHexString() !== "7a5cff") return;
    m.onBeforeCompile = (s) => { s.uniforms.uBack = back; s.vertexShader = "uniform float uBack;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.z -= uBack * .24 * smoothstep(-.09, -.27, position.y) * smoothstep(-.03, .04, position.z);"); };
    m.needsUpdate = true;
  });

  // The mug: a small round piece of the same water.
  const coffeeU = { ...lake, uMid0: { value: new Vector3() }, uSpan: { value: HIGH / LOW }, uTurn: { value: 1 }, uR: { value: DISC }, uBrew: { value: 0 }, uEdge: { value: 0.0412 } };
  kit.coffee.geometry = new CircleGeometry(0.0414, 160).rotateX(-Math.PI / 2); kit.coffee.material = new ShaderMaterial({ uniforms: coffeeU, vertexShader: COFFEE_VERT, fragmentShader: COFFEE_FRAG });

  // The lake: sky and water in one sheet behind everything, and a second scene with everything upside down.
  const scene = new Scene(), below = new Scene(), under = kit.target(), view = { uInv: { value: new Matrix4() }, uCam: { value: new Matrix4() }, uEye: { value: new Vector3() }, uRes: { value: kit.size.px }, uZoom: { value: new Vector2() }, uThings: { value: under.texture as Texture | null }, uFar: { value: 30 }, /** Quiets the water under text on narrow screens. */ uHush: { value: 0 }, /** Softens the reflection of the portrait. */ uVeil: { value: 0 }, uDim: { value: 0.9 } };
  const sheet = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { ...lake, ...view }, vertexShader: LAKE_VERT, fragmentShader: LAKE_FRAG, depthTest: false, depthWrite: false })); sheet.frustumCulled = false; sheet.renderOrder = -1; scene.add(sheet);
  const FAR = 30, TALL = 5, up = new Vector3(), dir = new Vector3();
  /** Something standing in the lake, and its reflection. */
  const stand = (parts: { geometry: BufferGeometry; frag: string; more?: Record<string, { value: unknown }> }[]) => {
    const both = [1, -1].map((s) => { const g = new Group(); for (const p of parts) g.add(new Mesh(p.geometry, new ShaderMaterial({ uniforms: { ...lake, uS: { value: s }, ...p.more }, vertexShader: WORD_VERT, fragmentShader: p.frag }))); (s > 0 ? scene : below).add(g); return g; });
    return (x: number, y: number, k: number, on: boolean) => both.forEach((g, i) => { g.visible = on; g.position.set(x, i ? -y : y, -FAR); g.scale.set(k, i ? -k : k, k); });
  };
  const words = highlights.map((h) => { const w = word(h.big, { depth: 0.27, bevel: 0.016, round: 5 }), tall = { value: TALL }; return { width: w.width, tall, put: stand([{ geometry: w.geometry, frag: WORD_FRAG, more: { uTall: tall } }]) }; });
  const portrait = (() => {
    const w = 0.8, h = 1, rim = (a: number, b: number, depth: number, z: number) => { const s = new Shape([new Vector2(-w / 2 - a, -a), new Vector2(w / 2 + a, -a), new Vector2(w / 2 + a, h + a), new Vector2(-w / 2 - a, h + a)]); s.holes.push(new Path([new Vector2(-w / 2 - b, -b), new Vector2(-w / 2 - b, h + b), new Vector2(w / 2 + b, h + b), new Vector2(w / 2 + b, -b)])); return new ExtrudeGeometry(s, { depth, bevelSize: 0.011, bevelThickness: 0.011, bevelSegments: 5, bevelOffset: -0.011 }).translate(0, 0, z); };
    return stand([{ geometry: new PlaneGeometry(w + 0.02, h + 0.02).translate(0, h / 2, 0), frag: PICTURE_FRAG, more: { map: { value: kit.picture(kit.art.artist) } } }, { geometry: rim(0.085, 0.03, 0.05, 0), frag: GILT_FRAG }, { geometry: rim(0.034, 0, 0.022, 0), frag: GILT_FRAG }]);
  })();

  // Camera, as [time, position, target, field of view]
  const watch = curve([...OPEN, [2.35, 0.15, 1.41, 0.62, 0, 1.31, -0.68, 32]]);
  // Close on the sip, face and mug together. Then she lowers the mug and the camera goes with it, over the rim and down: [time, distance, angle above the table, how far above the mug to look, field of view].
  const over = curve([[1.9, 1.45, 6, 0.02, 32], [2.35, 0.62, 5, 0.05, 34], [2.7, 0.33, 6, 0.035, 36], [3.0, 0.2, 20, 0.008, 38], [3.3, 0.155, 44, 0, 41], [3.75, 0.11, 72, 0, 46], [IN, LOW, 90, 0, 50]]), cup = new Vector3(), plume = kit.world.children.find((o) => ((o as Mesh).material as ShaderMaterial | undefined)?.uniforms?.uA) as Mesh<BufferGeometry, ShaderMaterial>;
  const homewards = curve([[OUT, 0, REST.y + LOW, REST.z, 0, REST.y - 0.1, REST.z, 50, 0], [OUT + 0.6, 0, 1.3, -0.44, 0, 0.95, -0.43, 47, 0.05], [OUT + 1.15, 0.06, 1.8, -0.62, 0, 1.3, -0.12, 44, 0.55], [OUT + 1.52, 0.27, 1.74, -1.4, 0, 1.4, 0, 41, 0.95], [cut.length - 0.3, ...HOME, 1]]);
  const ahead = (yaw: number, tilt: number) => { dir.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), -Math.cos(yaw) * Math.cos(tilt)); up.set(-Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), Math.cos(yaw) * Math.sin(tilt)); };
  /** The disc seen in the coffee stays a comfortable size for the mug until we are close, then stays put, like the real one. */
  const mug = (turn: number) => { kit.coffee.getWorldPosition(coffeeU.uMid0.value); const h = Math.max(LOW, kit.cam.position.distanceTo(coffeeU.uMid0.value)), wide = Math.atan(0.0408 / h); coffeeU.uTurn.value = turn; coffeeU.uSpan.value = HIGH / LOW; coffeeU.uR.value = Math.min(DISC, wide * 0.42); coffeeU.uBrew.value = ease(h, 0.05, 0.3); };
  const ring = (i: number, wide: number, z: number, from: number, over: number, t: number, high: number, reach: number) => { const u = clamp((t - from) / over); lake.uRing.value[i].set(wide, z, u * reach, u > 0 && u < 1 ? high * Math.min(1, u * 6) * (1 - u) : 0); };

  return {
    scenes: [kit.world, scene, below],
    draw(t) {
      const { tall, w, h } = kit.size, dawn = ease(t, F[0] + 0.3, F[3] + 0.4) * 0.86 + ease(t, F[3] + 0.4, cut.me[0]) * 0.14; dawnOnLake(dawn);
      if (t < IN || t >= OUT) {
        lake.uDir.value.set(0, 1, 0); ring(0, 0, 0, IN - 0.55, 1.5, t, 0.0045, 9); ring(1, 0, 0, OUT - 0.45, 1.3, t, 0.004, 9); 
        if (t < IN) {
          const p = watch(t); back.value = ease(t, 2.75, 3.12); kit.open(t, p);
          if (t > 1.45) {
            const sip = ramp(t, 1.5, 2.05) * (1 - ramp(t, 2.65, 3.85)); kit.girl.pose({ sip, shut: ramp(t, 1.8, 2.05) * (1 - ramp(t, 2.45, 2.75)), dive: 0, t: kit.clock, turn: 0.16 * (1 - ease(t, 2.4, 3)) }); kit.coffee.getWorldPosition(cup);
            const [far, a, lift, f] = over(t), d = far * (tall ? 1 + 0.4 * ease(t, 2.2, 2.7) * (1 - ease(t, 3.3, IN)) : 1), g = ease(t, 1.95, 2.5), y = cup.y + Math.sin(a * RAD) * d, z = cup.z + Math.cos(a * RAD) * d, q = [0, y, z, 0, cup.y + lift, cup.z, f]; for (let i = 0; i < 7; i++) p[i] = mix(p[i], q[i], g);
            // Upright all the way down and with less and less sway, so it can hang right above the mug.
            dir.set(0, p[4] - p[1], p[5] - p[2]).normalize(); up.set(0, Math.max(0, -dir.z), dir.y); if (tall) p[6] = 41 + Math.max(0, p[6] - 31); kit.aim(p, { up, near: 0.004, sway: 0.04 * (1 - ease(t, 2.4, 3.6)), ox: tall ? 0 : -0.1 * ease(t, 1.85, 2.3) * (1 - ease(t, 2.85, 3.5)) });
            const a1 = (1 - ramp(t, 1.5, 1.7)) + ramp(t, 2.8, 3.0) * (1 - ramp(t, 3.05, 3.35)); plume.visible = a1 > 0.02; plume.material.uniforms.uA.value = a1; plume.position.set(cup.x, cup.y + 0.156, cup.z); plume.rotation.y = Math.atan2(p[0], p[2] - cup.z);
          } mug(1);
        } else { back.value = 0; const v = homewards(t), k = ramp(t, OUT + 0.95, cut.length - 0.35); kit.close(v, k, up.set(0, v[7], 1 - v[7]).normalize()); mug(-1); }
        return kit.show(kit.world, 0.26);
      }
      // Looking down, the disc is a reflection. The camera lifts, and moon and reflection meet on the horizon as that same one disc; then they part.
      const k = ramp(t, IN + 0.05, UP) * (1 - ramp(t, DOWN, OUT - 0.05)), me = ease(t, F[3] + 0.6, cut.me[0]) * (1 - ease(t, DOWN, DOWN + 0.6)), lift = ramp(t, UP - 0.02, F[0] - 0.1), level = tall ? mix(-4.5, -12, me) : mix(2.2, 2.6, me), el = tall ? mix(14, 6.5, me) : 12.6, tilt = mix(-90, level, k) * RAD, sun = (90 * (1 - k) + el * lift * k) * RAD;
      const fov = mix(t < F[1] && tall ? 60 : 50, tall ? 60 : 40, k), eye = mix(HIGH, 1.15, k), x = (tall ? 0.3 : 0.9) * Math.sin((t - F[0]) * 0.42) * k * ease(t, UP - 0.6, UP + 0.6);
      lake.uDir.value.set(0, Math.sin(sun), -Math.cos(sun)); ahead(0, tilt); kit.aim([x, eye, 0, x + dir.x * FAR, eye + dir.y * FAR, dir.z * FAR, fov], { up, near: 0.1, sway: 0.35 * k * k, ox: tall ? 0 : 0.14 * k * k * (1 - me) });
      const cam = kit.cam, half = Math.tan((fov * RAD) / 2), room = 2 * FAR * half * (w / h);
      // One word up, one word down.
      words.forEach((m, i) => {
        const rise = ease(t, F[i] - (i ? 0.72 : 0.85), F[i] - 0.1), sink = ease(t, F[i] + 0.44, F[i] + 1.0), s = Math.min(tall ? 3.9 : TALL, (room * (tall ? 0.86 : 0.8)) / m.width), out = rise * (1 - sink);
        m.tall.value = s; m.put(0, -s * 0.02 - s * 1.1 * (1 - out), s, out > 0.001);
      });
      // One ring as something breaks the surface, gone before it stands still.
      const next = F.findIndex((f) => t < f + 0.85), here = next < 0 ? 4 : next, wide = here < 4 ? words[here].width * 0.5 * Math.min(tall ? 3.9 : TALL, (room * 0.8) / words[here].width) : 3, at = here < 4 ? F[here] : cut.me[0];
      if (k < 0.5) { ring(0, 0, 0, IN - 0.55, 1.5, t, 0.0045, 9); ring(1, 0, 0, OUT - 0.45, 1.3, t, 0.004, 9); } else { ring(0, wide, -FAR, at - 0.8, 0.72, t, 0.06, 17); lake.uRing.value[1].w = 0; }
      const shown = ease(t, cut.me[0] - 0.75, cut.me[0] + 0.05) * (1 - ease(t, cut.me[1], cut.me[1] + 0.55)), size = tall ? 7.2 : 8.6; portrait(tall ? 0 : -room * 0.255, 0.55 - (size * 1.12 + 0.6) * (1 - shown), size, shown > 0.001);

      view.uVeil.value = ease(t, F[3] + 0.9, F[3] + 1); view.uHush.value = tall ? k * mix(0.25, 0.88, me) : 0; view.uInv.value.copy(cam.projectionMatrixInverse); view.uCam.value.copy(cam.matrixWorld); view.uEye.value.copy(cam.position); view.uRes.value.copy(kit.size.px); view.uZoom.value.set(0.5 / (half * (w / h)), 0.5 / half);
      kit.renderer.setClearColor(0x000000, 0); kit.film(below, cam, under); kit.renderer.setClearColor(0x000000, 1); kit.show(scene, 0.26);
    },
  };
}
