/**
 * Every version of the site, side by side, on this computer only.
 *   npm run variants          serve the admin page, the new variants and all the old ones
 *   npm run variants build    rebuild the old ones from git (each is also tagged variant-01, variant-02 and so on)
 * Old builds and their pictures live in ./variants, which git ignores.
 */
import { execFileSync, spawn } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve } from "node:path";

const root = resolve(import.meta.dirname, ".."), shelf = join(root, "variants"), versions = JSON.parse(readFileSync(join(root, "scripts/versions.json"), "utf8"));

async function build({ id, commit }) {
  const out = join(shelf, id); if (existsSync(join(out, "index.html"))) return console.log(`${id} is already built`);
  const tmp = mkdtempSync(join(realpathSync(tmpdir()), `variant-${id}-`));
  try {
    execFileSync("tar", ["-x", "-C", tmp], { input: execFileSync("git", ["archive", commit], { cwd: root, maxBuffer: 1 << 28 }) }); mkdirSync(join(tmp, "node_modules"));
    // Its own folder of links, so builds running at the same time don't share a cache.
    for (const d of readdirSync(join(root, "node_modules"))) if (![".vite", ".astro"].includes(d)) symlinkSync(join(root, "node_modules", d), join(tmp, "node_modules", d));
    await new Promise((ok, no) => { let log = ""; const p = spawn(process.execPath, [join(root, "node_modules/astro/bin/astro.mjs"), "build", "--root", tmp, "--base", `/variants/${id}`, "--outDir", out], { cwd: tmp }); p.stdout.on("data", (d) => (log += d)); p.stderr.on("data", (d) => (log += d)); p.on("close", (c) => (c ? no(new Error(`${id} failed\n${log}`)) : ok())); });
    console.log(`${id} built`);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff", ".pdf": "application/pdf", ".mp4": "video/mp4", ".txt": "text/plain" };
function serve(port) {
  createServer((req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)); if (path === "/resume") return res.writeHead(302, { location: "/vaidehi_joshi_resume.pdf" }).end();
    const old = path.startsWith("/variants/"), base = old ? shelf : resolve(root, process.env.DIST ?? "dist"); if (old) path = path.slice(9);
    const file = [path, `${path}.html`, join(path, "index.html")].map((p) => join(base, p)).find((p) => p.startsWith(base) && existsSync(p) && statSync(p).isFile());
    if (!file) return res.writeHead(404, { "content-type": "text/plain" }).end("Not here"); res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream", "cache-control": "no-cache" }); createReadStream(file).pipe(res);
  }).listen(port, "127.0.0.1", () => console.log(`Open http://localhost:${port}/admin`));
}

if (process.argv[2] === "build") { mkdirSync(shelf, { recursive: true }); const queue = [...versions], work = async () => { for (let v; (v = queue.shift()); ) await build(v); }; await Promise.all([work(), work(), work(), work()]); }
else serve(+(process.env.PORT ?? 4331));
