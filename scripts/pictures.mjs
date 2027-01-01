/**
 * Makes every picture that is a picture of the site itself. Run it after changing how the opening looks.
 *   npm run build && npm run preview      then, next to it:
 *   node scripts/pictures.mjs http://localhost:4321
 * src/assets/first/*.webp: the opening shot, shown while the film loads. public/social-image.jpg: for shared links.
 * public/favicon.ico and apple-touch-icon.png: from favicon.svg.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const base = process.argv[2] ?? "http://localhost:4321", root = resolve(import.meta.dirname, ".."), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), tmp = mkdtempSync(join(tmpdir(), "pictures-"));
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${tmp}`, "--hide-scrollbars", "--no-first-run", "--use-angle=metal", "--ignore-gpu-blocklist", "about:blank"], { stdio: "ignore" });
const save = (file, data) => { writeFileSync(join(root, file), data); console.log(file, Math.round(data.length / 1024), "KB"); };
try {
  const file = join(tmp, "DevToolsActivePort"); for (let i = 0; i < 100 && !existsSync(file); i++) await sleep(100); await sleep(100); const port = readFileSync(file, "utf8").split("\n")[0];
  const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json(), ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d.result); }; const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const shoot = async (url, width, height, css, wait, format, scale = 1) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false }); await send("Page.navigate", { url }); await sleep(wait);
    await send("Runtime.evaluate", { expression: `document.head?.insertAdjacentHTML("beforeend", ${JSON.stringify(`<style>${css}</style>`)})` }); await sleep(400);
    return Buffer.from((await send("Page.captureScreenshot", { format, ...(format !== "png" && { quality: format === "webp" ? 80 : 88 }) })).data, "base64");
  };
  await send("Page.enable"); const quiet = ".film .top, .film .hint, .film .corner { display: none !important }", alone = ".film .top, .film .cap { display: none !important }"; // she blinks at 3 and 7.3 seconds
  save("src/assets/first/wide.webp", await shoot(base, 2000, 900, alone, 5000, "webp"));
  save("src/assets/first/tall.webp", await shoot(base, 700, 1000, alone, 5000, "webp"));
  save("public/social-image.jpg", await shoot(base, 1200, 630, `${quiet} .film .open { bottom: 3.5rem !important; width: 36rem !important } .film h1 { font-size: 6.5rem !important } .film .cap .lede { font-size: 1.6rem !important; line-height: 1.4 !important; max-width: 27rem !important; margin-top: 1.5rem !important }`, 5000, "jpeg"));
  const svg = readFileSync(join(root, "public/favicon.svg"), "utf8"), icon = async (size, art) => { await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } }); return shoot(`data:text/html,${encodeURIComponent(`<!doctype html><body style="margin:0">${art.replace("<svg ", `<svg width="${size}" height="${size}" style="display:block" `)}`)}`, size, size, "", 300, "png"); };
  save("public/apple-touch-icon.png", await icon(180, svg.replace('rx="14" ', ""))); // phones round the corners themselves
  const small = await icon(32, svg), head = Buffer.alloc(22); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head[6] = head[7] = 32; head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(small.length, 14); head.writeUInt32LE(22, 18);
  save("public/favicon.ico", Buffer.concat([head, small]));
} finally { chrome.kill(); await sleep(300); rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); }
