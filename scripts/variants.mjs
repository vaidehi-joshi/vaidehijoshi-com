/**
 * Every version of the site, side by side, on this computer only.
 *   npm run variants          serve the admin page, the new variants and all the old ones
 *   npm run variants build    rebuild the old ones from git (each is also tagged variant-01, variant-02 and so on)
 * Old builds and their pictures (see pictures.mjs) live in ./variants, which git ignores.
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
  const dist = resolve(root, process.env.DIST ?? "dist"); if (!existsSync(join(dist, "admin/index.html"))) { console.log("Building the site first"); execFileSync(process.execPath, [join(root, "node_modules/astro/bin/astro.mjs"), "build", "--root", root, "--outDir", dist], { cwd: root, stdio: "ignore" }); }
  createServer((req, res) => {
    let path; try { path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)); } catch { return res.writeHead(400).end(); } if (path === "/resume") return res.writeHead(302, { location: "/vaidehi_joshi_resume.pdf" }).end();
    const old = path.startsWith("/variants/"), base = old ? shelf : dist; if (old) path = path.slice(9);
    const file = [path, `${path}.html`, join(path, "index.html")].map((p) => join(base, p)).find((p) => p.startsWith(base) && existsSync(p) && statSync(p).isFile());
    if (!file) return res.writeHead(404, { "content-type": "text/plain" }).end("Not here");
    // Safari only plays video from a server that can send part of a file.
    const { size } = statSync(file), head = { "content-type": types[extname(file)] ?? "application/octet-stream", "cache-control": "no-cache", "accept-ranges": "bytes" }, part = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
    const start = part ? (part[1] ? +part[1] : Math.max(0, size - +part[2])) : 0, end = part && part[1] && part[2] ? Math.min(+part[2], size - 1) : size - 1; if (part && start > end) return res.writeHead(416, { "content-range": `bytes */${size}` }).end();
    res.writeHead(part ? 206 : 200, { ...head, "content-length": size ? end - start + 1 : 0, ...(part && { "content-range": `bytes ${start}-${end}/${size}` }) }); if (req.method === "HEAD" || !size) return res.end();
    const stream = createReadStream(file, { start, end }); stream.on("error", () => res.destroy()); res.on("close", () => stream.destroy()); stream.pipe(res);
  }).listen(port, "127.0.0.1", () => { const url = `http://localhost:${port}/admin`; console.log(`Open ${url}`); if (process.stdout.isTTY && process.platform === "darwin") spawn("open", [url]); });
}

if (process.argv[2] === "build") { mkdirSync(shelf, { recursive: true }); const queue = [...versions], work = async () => { for (let v; (v = queue.shift()); ) await build(v); }; await Promise.all([work(), work(), work(), work()]); }
else serve(+(process.env.PORT ?? 4331));
