/**
 * Takes the pictures for the admin page: six stills and a short silent preview of every variant, into ./variants/pictures.
 *   node scripts/pictures.mjs                      everything
 *   node scripts/pictures.mjs night water 06       only these
 *   node scripts/pictures.mjs night --base http://localhost:4401
 * Without --base it serves ./dist and ./variants itself. Needs Chrome and ffmpeg.
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import ts from "typescript";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", W = 1440, H = 810, FPS = 24, root = resolve(import.meta.dirname, ".."), out = join(root, "variants/pictures"), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const args = process.argv.slice(2), at = args.indexOf("--base"); let base = at < 0 ? "" : args.splice(at, 2)[1];

const { cuts } = await import(`data:text/javascript,${encodeURIComponent(ts.transpileModule(readFileSync(join(root, "src/lab/takes/cuts.ts"), "utf8"), { compilerOptions: { module: "ESNext", target: "ES2022" } }).outputText)}`);
/** What to do in the versions that are played by clicking: [second, script]. */
const poke = "document.querySelector('[data-poke]').click()", pick = (id) => `document.querySelector('[data-pick="${id}"]').click()`;
const plays = {
  "01": [[1.2, "[...document.querySelectorAll('main button')].at(-1).click()"], [6.5, "[...document.querySelectorAll('main button')].at(-1).click()"]],
  "02": [[0.7, poke], [3, pick("particles")], [3.9, poke], [6, pick("toys")], [6.8, poke], [9, pick("blackhole")], [9.7, poke]],
  "03": [[1, poke], [6.4, poke]], "04": [[1, poke], [6.4, poke]],
  "05": [[1, poke], [6, "document.querySelector('[data-mode=partial]').click()"], [6.8, poke]],
};
const jobs = [
  ...Object.values(cuts).map((c) => ({ id: c.name, page: `/${c.name}`, screens: c.length, stills: [0, 2.4, c.facts[0], c.facts[2], (c.me[0] + c.me[1]) / 2, c.length].map((t) => ["t", t / c.length]) })),
  ...JSON.parse(readFileSync(join(root, "scripts/versions.json"), "utf8")).map((v) => ({ id: v.id, page: `/variants/${v.id}${v.page}`, stills: (v.stills ?? [0, 0.2, 0.4, 0.6, 0.8, 1]).map((s) => ["v", s]), plays: plays[v.id] })),
].filter((j) => !args.length || args.includes(j.id));

/** Runs in the page before anything else. Once held, time only moves when it is told to, so every frame is exactly one step after the last. */
const HOLD = `(() => {
  const raf = requestAnimationFrame.bind(window), real = performance.now.bind(performance), live = new Map(); let queue = [], id = 0, held = false, time = 0;
  window.requestAnimationFrame = (f) => { const k = ++id; live.set(k, f); if (held) queue.push(k); else raf((n) => { if (held) queue.push(k); else if (live.delete(k)) f(n); }); return k; };
  window.cancelAnimationFrame = (k) => live.delete(k); performance.now = () => (held ? time : real());
  window.__hold = () => { time = real(); held = true; };
  window.__step = (ms, n) => { for (let i = 0; i < n; i++) { time += ms; const now = queue; queue = []; for (const k of now) { const f = live.get(k); if (live.delete(k)) f(time); } } };
})()`;

async function shoot(job) {
  const tmp = mkdtempSync(join(tmpdir(), "pictures-")), profile = join(tmp, "chrome"), frames = join(tmp, "frames"); mkdirSync(frames);
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--hide-scrollbars", "--no-first-run", "--use-angle=metal", "--ignore-gpu-blocklist", "about:blank"], { stdio: "ignore" });
  try {
    const portFile = join(profile, "DevToolsActivePort"); for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100); await sleep(100); const port = readFileSync(portFile, "utf8").split("\n")[0];
    const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json(), ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
    let id = 0; const pending = new Map(), errors = []; ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { pending.get(d.id)?.(d.result ?? {}); pending.delete(d.id); } if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 200) ?? "error"); if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(String(d.params.args[0]?.description ?? d.params.args[0]?.value).slice(0, 200)); };
    const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }), run = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
    await send("Runtime.enable"); await send("Page.enable"); await send("Page.addScriptToEvaluateOnNewDocument", { source: HOLD }); await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: base + job.page }); await sleep(1500);
    for (let i = 0; i < 60 && !(await run("!!document.querySelector('canvas') && !!document.querySelector('[data-ready], [data-flat], .hero')")); i++) await sleep(250); await sleep(3500); // loaded, and the scenes further on are warmed up

    const screens = (await run("document.documentElement.scrollHeight / innerHeight")) - 1, film = screens > 1, seconds = film ? clamp(screens * 0.75, 11, 16) : 11.5, N = Math.round(seconds * FPS), first = 10, final = 26;
    // The films ease towards the scroll position and have a top speed, so give them enough time per frame to keep up.
    const steps = film ? Math.max(1, Math.ceil(screens / (N - first - final) / 0.5 / 0.045)) : 1, ms = film ? 45 : 1000 / FPS, todo = [...(job.plays ?? [])]; await run("__hold()");
    for (let i = 0; i < N; i++) {
      if (film) await run(`scrollTo({ top: ${clamp((i - first) / (N - first - final), 0, 1)} * (document.documentElement.scrollHeight - innerHeight), behavior: "instant" })`);
      while (todo.length && i / FPS >= todo[0][0]) { await run(todo.shift()[1]); for (let k = 0; k < 40 && !(await run("!document.querySelector('[data-lab]') || !!document.querySelector('[data-lab][data-ready]')")); k++) await sleep(100); }
      await run(`__step(${ms}, ${steps})`); const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 92, optimizeForSpeed: true }); writeFileSync(join(frames, `${String(i).padStart(4, "0")}.jpg`), Buffer.from(shot.data, "base64"));
    }
    const dir = join(out, job.id); mkdirSync(dir, { recursive: true });
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", FPS, "-i", join(frames, "%04d.jpg"), "-vf", "scale=720:404:flags=lanczos,pad=720:404", "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-maxrate", `${Math.round(6600 / seconds)}k`, "-bufsize", `${Math.round(13200 / seconds)}k`, "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", join(dir, "preview.mp4")].map(String));
    job.stills.forEach(([kind, s], i) => { const n = clamp(Math.round(kind === "t" ? first + s * (N - first - final) + (s < 1 ? steps * 1.2 : final) : s * (N - 1)), 0, N - 1); execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", join(frames, `${String(n).padStart(4, "0")}.jpg`), "-vf", "scale=960:540:flags=lanczos", "-q:v", "4", join(dir, `${i + 1}.jpg`)]); });
    // A contact sheet of the whole preview, handy for choosing the stills.
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", FPS, "-i", join(frames, "%04d.jpg"), "-vf", `select='not(mod(n\\,${Math.ceil(N / 24)}))',scale=320:-1,tile=6x4`, "-frames:v", 1, "-q:v", 5, join(dir, "sheet.jpg")].map(String));
    console.log(`${job.id}: ${N} frames${errors.length ? `, page errors: ${[...new Set(errors)].join(" | ")}` : ""}`);
  } finally { chrome.kill(); await sleep(400); rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
}

let server; if (!base) { server = spawn(process.execPath, [join(root, "scripts/variants.mjs")], { env: { ...process.env, PORT: "4339" }, stdio: "ignore" }); base = "http://localhost:4339"; for (let i = 0; i < 240 && !(await fetch(`${base}/admin`).catch(() => 0)); i++) await sleep(250); }
try { const queue = [...jobs], work = async () => { for (let j; (j = queue.shift()); ) await shoot(j).catch((e) => { console.error(`${j.id}: ${e.message}`); process.exitCode = 1; }); }; await Promise.all([work(), work()]); } finally { server?.kill(); }
