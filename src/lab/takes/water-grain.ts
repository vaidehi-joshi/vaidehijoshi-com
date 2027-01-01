import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, type WebGLRenderer } from "three";
import { seeded } from "../film/sdf";

/** The small things you only see up close, in one tile: red is the finest milk foam, green the fibres in the receipt, blue the grain of the table, alpha its pores. */
export function makeGrain(renderer: WebGLRenderer) {
  const N = 256, rnd = seeded(29), out = new Uint8Array(N * N * 4), wrap = (v: number) => ((v % N) + N) % N, byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  // Foam: packed bubbles of many sizes, each a little dome lit from the window side.
  const C = 30, cell = N / C, seeds = Array.from({ length: C * C }, () => [rnd(), rnd(), 0.42 + 0.5 * rnd() ** 1.6]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell); let best = 9, dx = 0, dy = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const s = seeds[((cy + j + C) % C) * C + ((cx + i + C) % C)], ax = x / cell - (cx + i + s[0]), ay = y / cell - (cy + j + s[1]), d = Math.hypot(ax, ay) / s[2]; if (d < best) { best = d; dx = ax / s[2]; dy = ay / s[2]; } }
    const u = Math.min(1, best); out[(y * N + x) * 4] = byte(0.56 + 0.2 * (dx * 0.76 + dy * 0.65) - 0.26 * Math.max(0, (u - 0.62) / 0.38) + 0.1 * (1 - u));
  }
  // Fibres: short, thin, slightly bent hairs, some lighter and some darker than the sheet.
  const hair = new Float32Array(N * N).fill(0.5);
  for (let k = 0; k < 420; k++) { let x = rnd() * N, y = rnd() * N, a = rnd() * 6.283; const bend = (rnd() - 0.5) * 0.14, tone = (rnd() - 0.55) * 0.5, long = 10 + rnd() * 26; for (let i = 0; i < long; i++) { x += Math.cos(a); y += Math.sin(a); a += bend; hair[wrap(Math.round(y)) * N + wrap(Math.round(x))] += tone * Math.sin((i / long) * Math.PI); } }
  // Grain: every row is one long thread of wood whose tone drifts along its length; its neighbours partly follow.
  const K = 6, knots = Array.from({ length: N }, () => Array.from({ length: K }, () => rnd())), pore = new Float32Array(N * N);
  for (let k = 0; k < 300; k++) { const y = Math.floor(rnd() * N), x0 = rnd() * N, long = 8 + rnd() * 34, deep = 0.35 + 0.65 * rnd(); for (let i = 0; i < long; i++) pore[y * N + wrap(Math.round(x0 + i))] = Math.max(pore[y * N + wrap(Math.round(x0 + i))], deep * Math.sin((i / long) * Math.PI)); }
  const thread = (y: number, x: number) => { const f = (x / N) * K, i = Math.floor(f), u = f - i, s = u * u * (3 - 2 * u), r = knots[wrap(y)]; return r[i % K] * (1 - s) + r[(i + 1) % K] * s; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4; out[o + 1] = byte(hair[y * N + x] + (rnd() - 0.5) * 0.16); out[o + 2] = byte(0.5 + ((thread(y, x) * 2 + thread(y + 1, x) + thread(y - 1, x)) / 4 - 0.5) * 1.25); out[o + 3] = byte(pore[y * N + x]); }
  const t = new DataTexture(out, N, N); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; renderer.initTexture(t); return t;
}
