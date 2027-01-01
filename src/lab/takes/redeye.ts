import { Vector3 } from "three";
import { highlights } from "../../data/works";
import { TOP, uAir } from "./clouds";
import { IN, LENS, throughTheCup } from "./cup";
import { cuts } from "./cuts";
import { clamp, curve, ease, mix, ramp, type Kit, type Take } from "./kit";
import { gateway } from "./redeye-letters";

/** An overnight flight, low over the clouds and always towards the moon. Each figure comes out of the haze, stands in front of us whole, and lets us through between its letters. By morning the moon is the sun. */
export default function make(kit: Kit): Take {
  const cut = cuts.redeye, F = cut.facts, OUT = cut.out, RAD = Math.PI / 180, M = 1.2, /** Metres to a figure while it is being read. */ R = 46 * M, /** Level flight from here to there. */ UP = 6.1, DOWN = F[3] + 0.42, /** How far up we look at the ball at both ends, in degrees: no cloud in sight. */ HIGH = 42;
  // How fast we fly, in metres per screen of scrolling: nearly still at a figure, slow between its letters, a little faster over open cloud. The places of the figures follow from it.
  const leg = (f: number): number[][] => [[f - 0.4, 9], [f + 0.36, 9], [f + 0.7, 50], [f + 1.0, 38], [f + 1.34, 34], [f + 1.62, 100]];
  const speed = curve([[IN, 20], [5.2, 84], [5.9, 96], ...leg(F[0]), ...leg(F[1]), ...leg(F[2]), [F[3] - 0.4, 9], [F[3] + 0.3, 9], [F[3] + 0.9, 30], [OUT, 30]]);
  const N = 2400, STEP = (OUT - IN) / N, way = new Float32Array(N + 1); for (let i = 0; i < N; i++) way[i + 1] = way[i] + speed(IN + (i + 0.5) * STEP)[0] * STEP * M;
  /** How far we have flown. */
  const flown = (t: number) => { const u = clamp((t - IN) / STEP, 0, N), i = Math.min(N - 1, Math.floor(u)); return mix(way[i], way[i + 1], u - i); }, stand = F.map((f) => flown(f) + R);
  // We steer sideways only between two figures, in one long bend that leads through the gap. How much of the bend is behind us when we get there:
  const A = 0.32, B = 0.38, /** The gap comes this much of the way to meet us. */ MEET = 0.35, bent = stand.slice(0, 3).map((s, i) => ramp(IN + way.findIndex((w) => w >= s) * STEP, F[i] + A, F[i + 1] - B)), size = [0, 0, 0, 0], at = [0, 0, 0, 0];
  return throughTheCup(kit, cut, (sky) => {
    const up = new Vector3(0, 1, 0), words = highlights.map((h, i) => { const f = gateway(h.big, [2, 1, 1, 1][i]); sky.scene.add(f.root); return f; });
    return {
      scene: sky.scene,
      draw(t) {
        const { tall, w, h } = kit.size; sky.hour(ease(t, F[0] + 0.5, F[3] + 0.2) * 0.9 + ease(t, F[3] + 0.3, OUT - 0.3) * 0.1);
        const far = flown(t), fov0 = tall ? 54 : 46, room = 2 * R * Math.tan((fov0 * RAD) / 2) * (w / h), k = ramp(t, IN + 0.05, UP) * (1 - ramp(t, DOWN, OUT - 0.05)), pitch = mix(HIGH, 1.8, k), fov = mix(LENS, fov0, k);
        // The ball stays in the middle of the picture while we come down to the clouds, then keeps its place in the sky, just above the figures.
        sky.ball(Math.max(pitch, tall ? 15 : 13), 0, 1 + 0.08 * k); sky.coffee(1 - ease(t, IN + 0.05, IN + 0.6) * (1 - ease(t, OUT - 0.5, OUT - 0.08)));
        // High over open cloud, lower and closer to it when a figure stands in front of us. At the end we climb, over AI and towards the sun.
        let low = 0, x = 0, lean = 0; for (const f of F) low = Math.max(low, ease(t, f - 1, f - 0.2) * (1 - ease(t, f + 1.15, f + 1.65)));
        words.forEach((f, i) => {
          size[i] = Math.min((tall ? 7 : 10.5) * M, (room * (tall ? 0.86 : 0.7)) / f.width); if (i > 2) return;
          const turn = (f.split * size[i] * (1 - MEET)) / bent[i] + (i === 1 ? 2 * M : 0), u = clamp((t - F[i] - A) / (F[i + 1] - B - F[i] - A)); at[i + 1] = at[i] + turn; x += turn * ramp(u, 0, 1); lean += clamp(turn / M, -5, 5) * 6 * u * u * (1 - u) * (1 - u); // never more than two degrees
        });
        // Even when nobody scrolls, we are in the air: a slow float.
        const c = kit.clock, air = k * k; x += Math.sin(c * 0.37) * 0.3 * air; lean += Math.sin(c * 0.29 + 1) * 0.22 * air;
        const eye = TOP + (10.5 - (tall ? 4.6 : 2.6) * low + 16 * (1 - ramp(t, IN, UP + 0.2)) + 46 * ramp(t, F[3] + 0.34, OUT)) * M + Math.sin(c * 0.47) * 0.2 * air, a = pitch * RAD;
        up.set(Math.sin(lean * RAD), 1, 0); kit.aim([x, eye, -far, x, eye + Math.sin(a) * 50, -far - Math.cos(a) * 50, fov], { near: 0.1, sway: 0.5 * air, up }); uAir.uPool.value = 0;
        words.forEach((f, i) => {
          const s = (stand[i] - far) / M; if (s < -6) return void (f.root.visible = false); const near = 1 - ramp(s, 10, 40), still = ease(s, 26, 40) * (1 - ease(s, 50, 62)), gap = (F[i - 1] ?? 0) + (tall ? 0.9 : 0.78);
          // Nobody reads two figures at once: the next one only comes out of the haze when the gap in front of it is open.
          f.put(at[i], -stand[i], size[i], 0.5, (tall ? 2.2 : 6) * M * near, -f.split * size[i] * MEET * near, (i ? ease(t, gap, gap + 0.24) * (1 - ease(s, 96, 122)) : 1 - ease(s, 118, 160)), 0.72 * ease(s, 42, i ? 112 : 130));
          if (still > 0) f.cast(at[i], -stand[i], size[i], 0.5, (tall ? 0.35 : 0.6) * still, (tall ? 0.45 + 0.2 * (i / 3) : mix(0.45, 0.15, i / 3)) * still); /* on a phone there is only bright cloud behind them */
        });
        uAir.uSwell.value.w = 0; uAir.uFine.value = 1.3; if (k > 0.3) sky.clouds(); uAir.uFine.value = 0; kit.show(sky.scene, 0.26);
      },
    };
  });
}
