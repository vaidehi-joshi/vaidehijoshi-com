import { highlights } from "../../data/works";
import { figure, TOP, uAir } from "./clouds";
import { IN, LENS, throughTheCup } from "./cup";
import { cuts } from "./cuts";
import { ease, mix, ramp, type Kit, type Take } from "./kit";

/** The moon in her coffee hangs over a sea of cloud. One figure at a time comes up through it and stands clear, and the moon turns into the sun. */
export default function make(kit: Kit): Take {
  const cut = cuts.above, F = cut.facts, OUT = cut.out, /** Level with the horizon. */ UP = 5.65, DOWN = 12.2, Q = new URLSearchParams(location.search), FAR = +(Q.get('far') ?? 46), EYE = +(Q.get('eye') ?? 3.6), SW = +(Q.get('sw') ?? 0.8), LV = +(Q.get('lv') ?? 3.4), RAD = Math.PI / 180;
  return throughTheCup(kit, cut, (sky) => {
    const words = highlights.map((h, i) => { const f = figure(h.big, i + 1); sky.scene.add(f.root); return f; });
    return {
      scene: sky.scene,
      draw(t) {
        const { tall, w, h } = kit.size; sky.hour(ease(t, F[0] + 0.3, F[3] + 0.4) * 0.9 + ease(t, F[3] + 0.3, DOWN + 0.6) * 0.1);
        // The ball stays in the middle of the picture while the camera comes down to the clouds. Then it rises a little, and the first figure with it.
        const k = ramp(t, IN + 0.05, UP) * (1 - ramp(t, DOWN, OUT - 0.05)), lift = ramp(t, UP - 0.02, F[0] - 0.1), level = tall ? 1 : LV, el = tall ? 15 : 13.4, pitch = mix(56, level, k) * RAD, x = (tall ? 0.3 : 1.2) * Math.sin((t - F[0]) * 0.42) * k * ease(t, UP - 0.6, UP + 0.6);
        sky.ball(mix(56, mix(level, el, lift), k), 0, mix(1, 1.08, k)); sky.coffee(1 - ease(t, IN + 0.05, IN + 0.6) * (1 - ease(t, OUT - 0.5, OUT - 0.08)));
        const eye = TOP + EYE, fov = mix(LENS, tall ? 54 : 40, k); uAir.uSwell.value.set(x, 0, FAR, SW); kit.aim([x, eye, 0, x, eye + Math.sin(pitch) * FAR, -Math.cos(pitch) * FAR, fov], { near: 0.1, sway: 0.5 * k * k });
        const room = 2 * FAR * Math.tan((fov * RAD) / 2) * (w / h);
        words.forEach((f, i) => { const up = ramp(t, F[i] - (i ? 0.8 : 0.95), F[i] - 0.08) * (1 - ramp(t, F[i] + 0.42, F[i] + 1.1)), tallest = Math.min(tall ? 7 : +(Q.get('k') ?? 8.6), (room * (tall ? 0.86 : 0.62)) / f.width); f.put(0, -FAR, tallest, 0, 0.55, up); if (up > 0.02 && (i === 0 || t > F[i] - 0.5)) f.cast(0.9 * ease(up, 0.1, 0.8)); });
        kit.show(sky.scene, 0.26);
      },
    };
  });
}
