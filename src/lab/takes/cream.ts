import { PerspectiveCamera, Vector3 } from "three";
import { highlights } from "../../data/works";
import { TOP, uAir } from "./clouds";
import { makeCream } from "./cream-clouds";
import { statue } from "./cream-figure";
import { cup } from "./cup-shaders";
import { IN, LENS, throughTheCup } from "./cup";
import { cuts } from "./cuts";
import { curve, ease, mix, ramp, type Kit, type Take } from "./kit";

const RAD = Math.PI / 180, TAN = Math.tan((LENS / 2) * RAD);
/** Metres above the clouds while it is still coffee, and again when it is foam. The table's camera starts LOW above the cup, in its own small metres. */
const OVER = 120, FOAM = 100, LOW = 0.03;
/** Where they stand on the clouds: a zigzag, each a little further on. A phone sees less to the sides, so there they stand closer, and the next one comes into view while we leave the last. Her foam is a piece of cloud none of them stands on any more. */
const side = (tall: boolean) => (tall ? 130 : 215), at = (i: number, tall: boolean) => [i % 2 ? side(tall) : 0, -116 - 80 * i], CUP = [215, -190];

/** Cream opens up in her coffee, and by the time it fills the picture it is a sea of cloud, far below. The numbers stand on it with long shadows while the night turns to morning, and from straight above the clouds are the foam in her cup. */
export default function make(kit: Kit): Take {
  const cut = cuts.cream, F = cut.facts, OUT = cut.out, /** The cream has closed over the moon, and we begin to look up. */ TIP = IN + 1.65, UP = F[0] - 0.3; kit.cam.far = 6000;
  return throughTheCup(kit, cut, (sky) => {
    const cream = makeCream(kit, sky.scene), u = cream.u, words = highlights.map((h) => { const f = statue(h.big, u.uKey); sky.scene.add(f.root); return f; });
    /** How each is seen: how high above the clouds, how far away, how much of the world fits in the picture from top to bottom (1 metre away), how far the lens is shifted down. Like a building in an old photograph, a shifted lens looks down from up here and still draws the letters as tall as they are. */
    const plan = (tall: boolean) => { const low = tall ? [54, 124, 1.5, 0.25] : [46, 104, 1.2, 0.25], high = tall ? [92, 106, 1.5, 0.59] : [84, 112, 1.2, 0.57]; return [low, high, high, low]; };
    const path = (tall: boolean) => {
      const S = plan(tall), ball = tall ? [-9.5, -34, 34, 9.5] : [-23, -34, 34, 20], key = tall ? [-22, -48, 44, 28] : [-32, -49, 49, 30], start = [0, 0, OVER, 0, -90, 2 * TAN, 0, ball[0], -32];
      // [time, where we look on the clouds (x, z), how high, how far back, pitch, how much fits, shift, where the ball is (degrees from straight ahead), where its light comes from]
      return curve([[IN, ...start], [TIP, ...start], ...F.flatMap((f, i) => [-1, 1].map((e) => [f + (e < 0 ? -0.3 : 0.34), at(i, tall)[0] + e * 1.5, at(i, tall)[1] - e * 1.5, S[i][0] + e, S[i][1], 0, S[i][2], S[i][3], ball[i] + e * 0.5, key[i] + e])), [OUT, ...CUP, FOAM, 0, -90, 2 * TAN, 0, ...LAST]]);
    };
    /** Ball and light once we look straight down on the foam. */
    const LAST = [21, 30], wide = path(false), slim = path(true), dawn = curve([[F[0] + 0.4, 0], [F[1], 0.16], [F[2], 0.74], [F[3] - 0.2, 1]]), spin = curve([[F[3] + 0.5, 0], [OUT, -26], [OUT + 1.5, -50]]), down = new PerspectiveCamera(LENS, 1, 0.5, 6000), up = new Vector3();
    const light = (from: number) => { const a = from * RAD, e = 38 * RAD; u.uKey.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
    return {
      scene: sky.scene, scenes: [cream.ray],
      foam: {
        map: cream.map, last: 1.35,
        /** The same clouds through the camera over her table, blown up to their size. It starts on exactly the last picture of the flight. */
        draw(cam, t) {
          const k = FOAM / LOW, r = spin(t)[0] * RAD, c = Math.cos(r), s = Math.sin(r), { x, y, z } = cam.position; down.fov = cam.fov; down.aspect = cam.aspect; down.up.set(s, 0, -c); down.position.set(CUP[0] + (x * c - z * s) * k, TOP + y * k, CUP[1] + (x * s + z * c) * k); down.lookAt(down.position.x, TOP, down.position.z); down.updateProjectionMatrix(); down.updateMatrixWorld();
          uAir.uOne.value = 1; sky.hour(1); sky.ball(7.6, LAST[0], 1); light(LAST[1]); u.uPour.value.w = u.uNear.value = 1; u.uCream.value = u.uUnder.value = 0; u.uFoam.value = ease(t, OUT - 0.22, OUT + 0.28); u.uSilk.value = u.uMilk.value = u.uFolds.value = 1; for (const i of [0, 1, 2, 3]) u.uPad.value[i].w = u.uCastBy.value[i].w = 0; cream.render(down);
        },
      },
      draw(t) {
        const { tall, w, h } = kit.size, [x, z, high, back, pitch, fits, shift, az, from] = (tall ? slim : wide)(t), shots = plan(tall), tip = ease(t, TIP, UP), leave = ease(t, F[3] + 0.4, OUT); sky.hour(dawn(t)[0]);
        // The moon stays on the camera's axis, so while we look up it only drifts to the top of the picture: first in the coffee, then a glow under the cream, then over the clouds.
        const lit = mix(1, 1.22, tip * (1 - leave)); cup.uDisc.value.multiplyScalar(lit); cup.uLow.value.multiplyScalar(lit); sky.ball(mix(-89.99, tall ? 9 : 7.6, tip), az, mix(1, tall ? 0.9 : 1, tip)); sky.coffee(0); uAir.uPool.value = 0; light(from);
        const c = Math.cos(pitch * RAD), s = Math.sin(pitch * RAD), r = spin(t)[0] * RAD, y = TOP + high; up.set(Math.sin(r) * -s, c, Math.cos(r) * s); kit.aim([x, y, z + back, x, y + s * 50, z + back - c * 50, (2 * Math.atan(fits / 2)) / RAD], { up, near: 0.5, sway: 1.2 * tip * (1 - ease(t, F[3] + 0.4, OUT - 0.2)), oy: shift });
        u.uPour.value.set(0, 0, OVER * TAN, ease(t, IN - 0.6, TIP - 0.03)); u.uCream.value = 1 - ease(t, TIP - 0.45, UP - 0.25); u.uUnder.value = ease(t, IN + 0.9, IN + 1.5) * (1 - ease(tip, 0.4, 0.82)); u.uNear.value = 1 - tip * (1 - ramp(t, F[3] + 0.4, OUT)); u.uFoam.value = ease(t, OUT - 0.22, OUT + 0.28); u.uFolds.value = 0; u.uSilk.value = t < UP ? 1 - ramp(t, TIP - 0.02, TIP + 0.85) : ramp(t, F[3] + 0.34, F[3] + 1.14); u.uMilk.value = ease(t, F[3] + 0.62, OUT - 0.03); u.uSplit.value.set(side(tall) / 2, at(1, tall)[1], at(2, tall)[1]);
        words.forEach((f, i) => {
          const [, far, T] = shots[i], [x, z] = at(i, tall), k = Math.min((i % 2 ? 0.3 : 0.27) * T * far, ((tall ? 0.86 : 0.64) * T * far * w) / h / f.width), last = i === 3 ? 1.1 : 0.85;
          f.put(x, TOP - 1.7, z, k, (i ? ease(t, F[i] - 1.25, F[i] - 0.95) : ease(t, TIP, TIP + 0.05)) * (1 - ease(t, F[i] + last, F[i] + last + 0.2))); cream.stand(i, f, i === 1 ? 0.9 * (1 - ease(t, F[2] - 0.2, F[2] + 0.3)) : 0.9, 0.8 * f.show()); // behind us by then, and her foam will be right there
        });
        cream.render(kit.cam); kit.show(sky.scene, 0.26);
      },
    };
  });
}
