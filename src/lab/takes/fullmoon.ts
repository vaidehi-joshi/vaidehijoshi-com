import { highlights } from "../../data/works";
import { BALL, IN, LENS, throughTheCup } from "./cup";
import { cuts } from "./cuts";
import { makeRow, silhouette, uRow } from "./fullmoon-sky";
import { clamp, curve, ease, mix, ramp, type Kit, type Take } from "./kit";

/** The banks behind the figures: how far behind, how high in the picture, how coarse, which cloud. */
const BANKS = [[-38, -0.115, 1.15, 0.3], [-100, -0.09, 1.5, 0.7], [-200, -0.07, 2.1, 0.1], [-340, -0.055, 2.8, 0.5]];

/** The moon in her coffee, through a longer and longer lens, until it is enormous. Banks of cloud drift across its foot, and the figures stand dark against it while it turns into the sun. */
export default function make(kit: Kit): Take {
  const cut = cuts.fullmoon, F = cut.facts, OUT = cut.out, RAD = Math.PI / 180, /** The last figure goes. */ LAST = F[3] + 0.45, /** The sun is alone in the picture, whole. */ WHOLE = OUT - 0.85;
  const /** How far away the figures are, in metres, once the first one stands. */ FAR = 110, /** The ball hangs this high over the horizon, in degrees: low, so the clouds cross its foot. */ LOW = 2.6, base = Math.tan(LOW * RAD), /** Where the figures stand, in picture heights from the middle. */ FOOT = -0.1;
  /** How big the ball is, as a part of the picture's height (its radius). It grows until the last figure has gone, then goes back to its size in the coffee. Smoothed as a logarithm, so it comes closer at an even pace. */
  const coffee = (lens: number) => BALL / 2 / Math.tan((lens * RAD) / 2), SMALL = coffee(LENS), growth = (from: number, whole: number, first: number, last: number) => curve([[IN + 0.01, from], [5.65, whole], [F[0] - 0.1, first], [LAST, last], [WHOLE, whole * 1.03], [OUT - 0.06, SMALL]].map(([t, r]) => [t, Math.log(r)]));
  const wide = growth(SMALL, 0.43, 0.56, 0.66), /* On a phone the way down into the cup ends on a wider lens. */ tall = growth(coffee(LENS + 10), 0.2, 0.262, 0.31);
  /** How high we look, in degrees: always straight at the ball. */
  const tilt = (sink: number, clear: number) => curve([[IN + 0.05, 56], [5.4, clear], [6.35, LOW], [LAST - 0.15, LOW], [LAST + 0.3, sink], [WHOLE, clear], [OUT - 0.1, 56]]), tiltWide = tilt(5.5, 15), tiltTall = tilt(7, 25);
  return throughTheCup(kit, cut, (sky) => {
    const row = makeRow(kit), words = highlights.map((h) => { const f = silhouette(h.big); row.scene.add(f.solid); return f; });
    return {
      scene: row.scene, scenes: row.scenes,
      draw(t) {
        const up = kit.size.tall, shape = kit.size.w / kit.size.h; sky.hour(ease(t, F[0] + 0.3, F[3] + 0.4) * 0.9 + ease(t, F[3] + 0.3, WHOLE) * 0.1);
        // The lens does all of it: the ball itself never changes its size, and it stays in the middle of the picture. The figures keep their size while it swells behind them, because we back away exactly as fast as the lens gets longer.
        const fit = up ? Math.min(1.35, shape / 0.462) : 1, big = ease(t, IN + 0.05, 5.65) * (1 - ease(t, LAST, OUT - 0.06)), R = Math.exp((up ? tall : wide)(t)[0]) * mix(1, fit, big), R0 = up ? 0.262 * fit : 0.56;
        const half = BALL / 2 / R, half0 = BALL / 2 / R0, dist = FAR * Math.max(1, half0 / half), /** Metres from top to bottom of the picture where the figures stand. */ V = 2 * half0 * FAR, /** How high something at z has to reach to be seen at v, in picture heights from the middle. */ at = (v: number, z: number) => (base + v * 2 * half0) * (FAR - z);
        const el = (up ? tiltTall : tiltWide)(t)[0] * RAD, pace = up ? 1.2 : 1.9, x = pace * (t - F[0]), eye = 9 * (1 - ramp(t, 5.5, F[0] - 0.25)) + 9 * ramp(t, LAST, WHOLE + 0.1);
        sky.ball(el / RAD, 0, 1); kit.aim([x, eye, dist, x, eye + Math.sin(el) * dist, dist - Math.cos(el) * dist, (2 * Math.atan(half)) / RAD], { near: 0.5, sway: 0.5 * ease(t, 5.4, 6.2) * (1 - ease(t, LAST, WHOLE)) });
        // On the way out the sun shrinks to the size it has in the coffee, and where its edge was a circle of light stays behind for a moment: the rim of the cup we are about to see.
        sky.coffee(1 - ease(t, IN + 0.05, IN + 0.6) * (1 - ease(t, WHOLE + 0.1, WHOLE + 0.55))); const u = clamp((t - WHOLE + 0.05) / 0.85), rim = (up ? 0.206 * mix(1, fit, 0.6) : 0.443) * (1 + 0.16 * u * u); uRow.uRim.value.set((rim / R) * BALL, ease(u, 0, 0.3) * (1 - ease(u, 0.35, 1)));
        uRow.uView.value.set((V / 2) * shape, x, R / SMALL, 0); uRow.uNear.value.set(40, 78, base + (FOOT - 0.01) * 2 * half0, 5); for (let i = 0; i < 4; i++) { const [z, v, c, s] = BANKS[i]; uRow.uRank.value[i].set(z, at(v, z), up ? c * 1.4 : c, s); }
        words.forEach((f, i) => {
          const a = t - F[i], stands = ramp(a, i ? -0.8 : -0.88, -0.14) * (1 - ramp(a, 0.44, 1)), size = Math.min(up ? 0.16 * fit : 0.3, (up ? 0.86 * shape : 1.8 * R0) / f.width) * V;
          f.put(pace * (F[i] - F[0]), at(FOOT, 0) - (1 - stands) * (size * 1.06 + V * 0.06), size, 0.09 - a * 0.2, 2.2 - a * 1.3, stands);
        });
        row.render(kit.cam, /* none in sight while we look up */ el - Math.atan(half) < 0.035); kit.show(row.scene, mix(0.26, 0.012, ease(t, IN + 0.05, IN + 0.6) * (1 - ease(t, WHOLE, WHOLE + 0.5))));
      },
    };
  });
}
