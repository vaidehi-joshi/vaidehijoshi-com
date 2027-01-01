/**
 * Photographs the opening shot, so the page has a picture to show while the real thing loads.
 *   node scripts/posters.mjs http://localhost:4331      (a running, built site)
 *   node scripts/posters.mjs http://localhost:4331 second      only this one
 * Writes src/assets/first/*.webp. The cup films open above the clouds; "It depends" has the plain night sky.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const base = process.argv[2] ?? "http://localhost:4331", out = resolve(import.meta.dirname, "../src/assets/first"), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), tmp = mkdtempSync(join(tmpdir(), "posters-")); mkdirSync(out, { recursive: true });
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${tmp}`, "--hide-scrollbars", "--no-first-run", "--use-angle=metal", "--ignore-gpu-blocklist", "about:blank"], { stdio: "ignore" });
try {
  const file = join(tmp, "DevToolsActivePort"); for (let i = 0; i < 100 && !existsSync(file); i++) await sleep(100); await sleep(100); const port = readFileSync(file, "utf8").split("\n")[0];
  const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json(), ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d.result); }; const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send("Page.enable");
  for (const [name, page] of [["clouds", "/above"], ["window", "/depends"], ["second", "/second"]].filter(([n]) => !process.argv[3] || n === process.argv[3])) for (const [shape, width, height] of [["wide", 2000, 900], ["tall", 700, 1000]]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }); await send("Page.navigate", { url: base + page }); await sleep(5000); /* she blinks at 3 and 7.3 seconds */
    await send("Runtime.evaluate", { expression: `document.head.insertAdjacentHTML("beforeend", "<style>.film .top, .film .cap, .film .load { display: none !important }</style>")` }); await sleep(400);
    const { data } = await send("Page.captureScreenshot", { format: "webp", quality: 80 }); writeFileSync(join(out, `${name}-${shape}.webp`), Buffer.from(data, "base64")); console.log(name, shape, Math.round((data.length * 0.75) / 1024), "KB");
  }
} finally { chrome.kill(); await sleep(300); rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); }
