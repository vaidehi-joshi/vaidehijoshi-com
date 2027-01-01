import posterUrl from "../../assets/poster/percolating.webp?url";
import { BALL, IN, LENS, throughTheCup } from "./cup";
import { cuts } from "./cuts";
import { makeRow, silhouette, uRow } from "./fullmoon-sky";
import { curve, ease, mix, ramp, type Kit, type Take } from "./kit";
import { makeWake } from "./wake";

/** The banks behind the figures: how far behind, how high in the picture, how coarse, which cloud. */
const BANKS = [[-38, -0.115, 1.15, 0.3], [-100, -0.09, 1.5, 0.7], [-200, -0.07, 2.1, 0.1], [-340, -0.055, 2.8, 0.5]], RAD = Math.PI / 180;
/** What the camera sees: how big the ball is (its radius, in picture heights, as a logarithm), how high we look and how high the ball is (degrees), and how big the ball really is. */
type View = [size: number, pitch: number, ball: number, scale: number];

/**
 * The moon in her coffee, through a longer and longer lens, until it is enormous, with the figures dark against it. After
 * the last one the camera draws back until the whole sea of cloud lies under the risen sun, looks up into the open sky,
 * and the sun in it is the one in her coffee.
 */
export default function make(kit: Kit): Take {
  const cut = cuts.second, F = cut.facts, OUT = cut.out, /** The last figure goes, and the camera starts to draw back. */ LAST = F[2] + 0.45, /** It starts to look up. */ UP = OUT - 0.95;
  const /** How far away the figures are, in metres, once the first one stands. */ FAR = 110, /** The ball hangs this high over the horizon, in degrees: low, so the clouds cross its foot. */ LOW = 2.6, base = Math.tan(LOW * RAD), /** Where the figures stand, in picture heights from the middle. */ FOOT = -0.1;
  const seen = (lens: number, scale = 1) => (BALL * scale) / 2 / Math.tan((lens * RAD) / 2), SMALL = seen(LENS);
  /** The ball grows until the last figure has gone. Smoothed as a logarithm, so it comes closer at an even pace. */
  const growth = (whole: number, first: number, last: number) => curve([[IN + 0.01, SMALL], [5.65, whole], [F[0] - 0.1, first], [LAST, last]].map(([t, r]) => [t, Math.log(r)])), wide = growth(0.43, 0.56, 0.66), tall = growth(0.2, 0.262, 0.31);
  const tilt = (clear: number) => curve([[IN + 0.05, 56], [5.4, clear], [6.35, LOW]]), tiltWide = tilt(15), tiltTall = tilt(25);
  const wake = makeWake(kit), poster = kit.picture(posterUrl), film = throughTheCup(kit, cut, (sky) => {
    const row = makeRow(kit), words = cut.words.map((h) => { const f = silhouette(h.big); row.scene.add(f.solid); return f; });
    return {
      scene: row.scene, scenes: row.scenes,
      draw(t) {
        const up = kit.size.tall, shape = kit.size.w / kit.size.h; sky.hour(ease(t, F[0] + 0.3, F[2] + 0.4) * 0.9 + ease(t, F[2] + 0.3, UP + 0.6) * 0.1);
        const fit = up ? Math.min(1.35, shape / 0.462) : 1, el0 = (up ? tiltTall : tiltWide)(t)[0];
        // Close: always straight at the ball. Wide: level over the clouds with the sun standing above them, then up until it is in the middle, exactly as it hangs in the coffee.
        const near: View = [(up ? tall : wide)(t)[0] + Math.log(mix(1, fit, ease(t, IN + 0.05, 5.65))), el0, el0, 1], k = 1 - ramp(t, UP, OUT - 0.05), scale = mix(1, 1.08, k), far: View = [Math.log(seen(mix(LENS, up ? 54 : 40, k), scale)), mix(56, 1, k), mix(56, up ? 15 : 11.4, k), scale];
        const back = ramp(t, LAST - 0.1, UP + 0.3), [size, pitch, ball, big] = near.map((v, i) => mix(v, far[i], back)), R = Math.exp(size), R0 = up ? 0.262 * fit : 0.56;
        const half = (BALL * big) / 2 / R, half0 = BALL / 2 / R0, dist = FAR * Math.max(1, half0 / half), /** Metres from top to bottom of the picture where the figures stand. */ V = 2 * half0 * FAR, /** How high something at z has to reach to be seen at v, in picture heights from the middle. */ at = (v: number, z: number) => (base + v * 2 * half0) * (FAR - z);
        const el = pitch * RAD, pace = up ? 1.2 : 1.9, x = pace * (t - F[0]), eye = 9 * (1 - ramp(t, 5.5, F[0] - 0.25)) + 9 * back;
        sky.ball(ball, 0, big); uRow.uWideSky.value = ease(back, 0.15, 0.95); kit.aim([x, eye, dist, x, eye + Math.sin(el) * dist, dist - Math.cos(el) * dist, (2 * Math.atan(half)) / RAD], { near: 0.5, sway: 0.5 * ease(t, 5.4, 6.2) * k * k });
        sky.coffee(1 - ease(t, IN + 0.05, IN + 0.6) * (1 - ease(t, OUT - 0.5, OUT - 0.08))); uRow.uRim.value.y = 0;
        uRow.uView.value.set((V / 2) * shape, x, R / SMALL, 0); uRow.uNear.value.set(40, 78, base + (FOOT - 0.01) * 2 * half0, 5); for (let i = 0; i < 4; i++) { const [z, v, c, s] = BANKS[i]; uRow.uRank.value[i].set(z, at(v, z), up ? c * 1.4 : c, s); }
        words.forEach((f, i) => {
          const a = t - F[i], stands = ramp(a, i ? -0.8 : -0.88, -0.14) * (1 - ramp(a, 0.44, 1)), tallest = Math.min(up ? 0.16 * fit : 0.3, (up ? 0.86 * shape : 1.8 * R0) / f.width) * V;
          f.put(pace * (F[i] - F[0]), at(FOOT, 0) - (1 - stands) * (tallest * 1.06 + V * 0.06), tallest, 0.09 - a * 0.2, 2.2 - a * 1.3, stands);
        });
        row.render(kit.cam, /* none in sight while we look up */ el - Math.atan(half) < 0.035); kit.show(row.scene, mix(0.26, 0.012, ease(t, IN + 0.05, IN + 0.6) * (1 - ease(back, 0.2, 1))));
      },
    };
  });
  return { ...film, draw(t) { if (poster.image && kit.room.print.map !== poster) { kit.room.print.map = poster; kit.room.print.needsUpdate = true; } wake(); film.draw(t); } };
}
