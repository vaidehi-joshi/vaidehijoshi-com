import { CircleGeometry, type Mesh, type MeshPhysicalMaterial, type Scene, ShaderMaterial, Vector3, type BufferGeometry } from "three";
import { makeAir, uAir } from "./clouds";
import { COFFEE_FRAG, COFFEE_VERT, cup, dawnOnCup, DISC } from "./cup-shaders";
import { makeTable, type Cloudy } from "./cup-table";
import type { Cut } from "./cuts";
import { clamp, curve, ease, HOME, mix, OPEN, ramp, type Kit, type Take } from "./kit";

/** The coffee fills the picture. From here on it is the sky. */
export const IN = 4.3;
/** What the coffee shows at IN and again at OUT: the ball in the exact middle of the picture, this big (the tangent of its radius), through this lens, and nothing else. */
export const BALL = Math.tan(DISC), LENS = 50;
const RAD = Math.PI / 180, LOW = 0.03, HIGH = 4;

/** What lies between the two cups. */
export interface Middle { scene: Scene; /** From IN to the cut's out. It has to start and end on the coffee's own picture, see `hold`. */ draw(t: number): void; /** More scenes to get ready before anyone scrolls. */ scenes?: Scene[]; /** Clouds that turn into her foam, see cup-table. Without it, OUT is the coffee's own picture. */ foam?: Cloudy }
export interface Sky { /** The clouds and the sky, without the house. */ scene: Scene; /** Draw the clouds for where the camera is now. Call it after aiming and before showing; skip it while none are in the picture. */ clouds(): void; /**
   * Point the ball: how high above the horizon and how far round (degrees), and how big (1 is as in the coffee).
   * In the coffee's picture the camera has to look straight at it, at least 30 degrees up so no cloud is in sight.
   */ ball(high: number, round: number, size: number): void; /** 0: clouds. 1: exactly what the coffee shows. */ coffee(k: number): void; /** 0 is moonlight, 1 is sunrise: the ball, the clouds and everything lit by them. */ hour(dawn: number): void }

/**
 * The way in and the way home that the cup films share: a sip, down into the coffee where the moon is, and later out of
 * the coffee again, onto her table, and back to the window with the cup turning into the sun.
 */
export function throughTheCup(kit: Kit, cut: Cut, make: (sky: Sky) => Middle): Take {
  const OUT = cut.out!, LEAVE = OUT + 3, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const air = makeAir(kit); kit.world.remove(kit.world.children[0]); kit.world.add(air.sheet, air.dome);

  // The locks in front of her shoulders slide back behind them while the mug fills the picture, so only mug, hands and sleeves are left.
  const back = { value: 0 };
  kit.world.traverse((o) => {
    const m = (o as Mesh).material as MeshPhysicalMaterial | undefined; if (!m?.isMeshPhysicalMaterial || m.sheenColor.getHexString() !== "7a5cff") return;
    m.onBeforeCompile = (s) => { s.uniforms.uBack = back; s.vertexShader = "uniform float uBack;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.z -= uBack * .24 * smoothstep(-.09, -.27, position.y) * smoothstep(-.03, .04, position.z);"); };
    m.needsUpdate = true;
  });

  const coffeeU = { ...cup, uMid0: { value: new Vector3() }, uSpan: { value: HIGH / LOW }, uTurn: { value: 1 }, uR: { value: DISC }, uBrew: { value: 0 }, uEdge: { value: 0.0412 } };
  kit.coffee.geometry = new CircleGeometry(0.0414, 160).rotateX(-Math.PI / 2); kit.coffee.material = new ShaderMaterial({ uniforms: coffeeU, vertexShader: COFFEE_VERT, fragmentShader: COFFEE_FRAG });

  // Camera, as [time, position, target, field of view]
  const watch = curve([...OPEN, [2.35, 0.15, 1.41, 0.62, 0, 1.31, -0.68, 32]]);
  // Close on the sip, face and mug together. Then she lowers the mug and the camera goes with it, over the rim and down: [time, distance, angle above the table, how far above the mug to look, field of view].
  const over = curve([[1.9, 1.45, 6, 0.02, 32], [2.35, 0.62, 5, 0.05, 34], [2.7, 0.33, 6, 0.035, 36], [3.0, 0.2, 20, 0.008, 38], [3.3, 0.155, 44, 0, 41], [3.75, 0.11, 72, 0, 46], [IN, LOW, 90, 0, LENS]]), mid = new Vector3(), up = new Vector3(), dir = new Vector3(), plume = kit.world.children.find((o) => ((o as Mesh).material as ShaderMaterial | undefined)?.uniforms?.uA) as Mesh<BufferGeometry, ShaderMaterial>;
  // Home: first only the sun in the window, then the camera draws back into the room without turning, so the sun never moves.
  const away = curve([[LEAVE, 0.07, 0.03, 1.72], [LEAVE + 1.0, 0.07, 0.03, 1.72], [cut.length - 0.3, 0, 0, 0]]);
  const home = (t: number) => { const [x, y, z] = away(t); kit.close(HOME.map((v, i) => v + [x, y, z, x, y, z, 0][i]), 1); };
  /** The disc seen in the coffee stays a comfortable size for the mug until we are close, then stays put, like the real one. */
  const mug = () => { kit.coffee.getWorldPosition(coffeeU.uMid0.value); const h = Math.max(LOW, kit.cam.position.distanceTo(coffeeU.uMid0.value)), wide = Math.atan(0.0408 / h); coffeeU.uR.value = Math.min(DISC, wide * 0.42); coffeeU.uBrew.value = ease(h, 0.05, 0.3); };
  const ring = (i: number, from: number, last: number, t: number, high: number) => { const u = clamp((t - from) / last); cup.uRing.value[i].set(0, 0, u * 9, u > 0 && u < 1 ? high * Math.min(1, u * 6) * (1 - u) : 0); };
  /** The sky over her house: the moon behind the roof, the sun in front of the window. */
  const house = () => { const az = -26.57 * RAD, el = 15.02 * RAD; uAir.uOne.value = uAir.uCup.value = uAir.uPool.value = uAir.uCast.value.w = 0; uAir.uMoon.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el), 0.174); uAir.uSun.value.set(-0.1287, 0.0545, 0.9902); uAir.uSwell.value.set(0, 0, 56, 0); };
  const middle = make({
    scene: air.scene, clouds: () => air.render(kit.cam),
    ball(high, round, size) { const e = high * RAD, a = round * RAD; uAir.uMoon.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e), BALL * size); uAir.uSun.value.set(uAir.uMoon.value.x, uAir.uMoon.value.y, uAir.uMoon.value.z); },
    coffee(k) { uAir.uCup.value = k; },
    hour(d) { dawnOnCup(d); kit.light(d); },
  }), table = makeTable(kit, { over: OUT, bill: OUT + 0.85, leave: LEAVE, low: LOW, span: HIGH / LOW }, middle.foam);

  return {
    scenes: [kit.world, middle.scene, air.ray, table.scene, ...(middle.scenes ?? [])],
    draw(t) {
      if (still && Math.abs(t - cut.me[0] - 0.3) < 0.01) t = LEAVE - 0.3; // one picture of this part: the finished one
      const { tall } = kit.size; cup.uDir.value.set(0, 1, 0); ring(0, IN - 0.55, 1.5, t, 0.0045); ring(1, OUT - 0.45, 1.3, t, 0.004);
      if (t < IN) {
        house(); dawnOnCup(0); const p = watch(t); back.value = ease(t, 2.75, 3.12); kit.open(t, p);
        if (t > 1.45) {
          const sip = ramp(t, 1.5, 2.05) * (1 - ramp(t, 2.65, 3.85)); kit.girl.pose({ sip, shut: ramp(t, 1.8, 2.05) * (1 - ramp(t, 2.45, 2.75)), dive: 0, t: kit.clock, turn: 0.16 * (1 - ease(t, 2.4, 3)) }); kit.coffee.getWorldPosition(mid);
          const [far, a, lift, f] = over(t), d = far * (tall ? 1 + 0.4 * ease(t, 2.2, 2.7) * (1 - ease(t, 3.3, IN)) : 1), g = ease(t, 1.95, 2.5), y = mid.y + Math.sin(a * RAD) * d, z = mid.z + Math.cos(a * RAD) * d, q = [0, y, z, 0, mid.y + lift, mid.z, f]; for (let i = 0; i < 7; i++) p[i] = mix(p[i], q[i], g);
          // Upright all the way down and with less and less sway, so it can hang right above the mug.
          dir.set(0, p[4] - p[1], p[5] - p[2]).normalize(); up.set(0, Math.max(0, -dir.z), dir.y); if (tall) p[6] = mix(41 + Math.max(0, p[6] - 31), p[6], ease(t, 3.2, IN)); /* wider on phones, but always the same lens at the end */ kit.aim(p, { up, near: 0.004, sway: 0.04 * (1 - ease(t, 2.4, 3.6)), ox: tall ? 0 : -0.1 * ease(t, 1.85, 2.3) * (1 - ease(t, 2.85, 3.5)) });
          const a1 = (1 - ramp(t, 1.5, 1.7)) + ramp(t, 2.8, 3.0) * (1 - ramp(t, 3.05, 3.35)); plume.visible = a1 > 0.02; plume.material.uniforms.uA.value = a1; plume.position.set(mid.x, mid.y + 0.156, mid.z); plume.rotation.y = Math.atan2(p[0], p[2] - mid.z);
        }
        mug(); table.clear(); if (t < 2.6) air.render(kit.cam, 5); return kit.show(kit.world, 0.26);
      }
      if (t >= OUT) { house(); dawnOnCup(1); back.value = 0; coffeeU.uBrew.value = 1; return table.draw(t, home, () => air.render(kit.cam, 5)); }
      uAir.uOne.value = 1; uAir.uCast.value.w = 0; middle.draw(t);
    },
  };
}
