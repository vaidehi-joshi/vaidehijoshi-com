import { BackSide, CanvasTexture, DataTexture, DoubleSide, Euler, FrontSide, Group, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, MeshDepthMaterial, MeshPhysicalMaterial, NoColorSpace, PlaneGeometry, Quaternion, RedFormat, RepeatWrapping, Vector2, Vector3, Vector4, type BufferGeometry, type Texture, type WebGLProgramParametersWithUniforms } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { artist } from "../../data/works";
import ink from "../../assets/me/porcelain-ink.webp?url";
import { clamp, mix, type Kit } from "./kit";
import { random } from "./porcelain-carve";

/**
 * Who she is, as one wall of hand-painted tiles: her portrait in cobalt and, around it, everything she's made of.
 * All sizes are in tiles: 1 is the side of a square one. The tiles come separately and are joined with gold.
 */
const TITLE: { w: number; d: string }[] = [{"w":2816,"d":"M206 0 8 687H196L298 304Q302 292 306 274Q310 255 314 236Q318 217 320 203H326Q328 214 330 228Q333 242 336 256Q338 270 341 283Q344 296 346 304L442 687H658L754 304Q758 293 761 275Q765 256 769 237Q773 218 775 203H781Q783 214 786 227Q789 241 792 255Q795 269 798 282Q801 294 804 304L905 687H1077L880 0H673L566 410Q563 424 559 442Q555 460 552 478Q548 495 546 508H541Q539 494 535 476Q532 457 528 440Q524 423 521 410L416 0ZM1137 0V724H1300V464H1307Q1329 490 1358 506Q1387 523 1420 531Q1453 539 1488 539Q1553 539 1598 517Q1643 495 1666 450Q1690 405 1690 336V0H1526V312Q1526 337 1519 356Q1512 375 1500 387Q1487 399 1468 405Q1449 411 1425 411Q1390 411 1362 396Q1334 381 1317 354Q1300 327 1300 293V0ZM1974 -12Q1935 -12 1899 -5Q1863 2 1834 18Q1806 35 1789 65Q1773 94 1773 140Q1773 200 1802 236Q1831 272 1885 290Q1939 309 2013 315Q2087 322 2176 322V349Q2176 375 2164 393Q2153 410 2129 419Q2104 427 2066 427Q2034 427 2009 421Q1984 415 1970 404Q1956 392 1956 375V366H1794Q1793 370 1793 374Q1792 378 1792 383Q1792 430 1825 465Q1857 500 1919 520Q1982 539 2071 539Q2156 539 2216 521Q2276 504 2308 466Q2340 428 2340 366V143Q2340 126 2348 116Q2357 106 2373 106H2416V6Q2404 1 2378 -6Q2352 -12 2319 -12Q2279 -12 2253 -2Q2226 7 2212 24Q2197 40 2191 61H2184Q2160 39 2129 23Q2098 6 2059 -3Q2021 -12 1974 -12ZM2026 100Q2051 100 2077 107Q2104 113 2126 126Q2149 138 2162 157Q2176 176 2176 200V231Q2098 231 2044 223Q1991 215 1964 198Q1937 181 1937 153Q1937 133 1949 121Q1961 110 1981 105Q2002 100 2026 100ZM2680 -12Q2623 -12 2585 4Q2547 20 2529 54Q2510 87 2510 140V409H2426V527H2516L2548 681H2673V527H2795V409H2673V171Q2673 139 2686 122Q2699 106 2737 106H2795V5Q2782 1 2761 -3Q2740 -7 2719 -10Q2697 -12 2680 -12Z"},{"w":1621,"d":"M81 0V687H260V0ZM385 354V422Q407 424 426 439Q445 454 456 478Q467 502 467 532H389V687H556V549Q556 484 531 442Q507 400 468 379Q429 359 385 354ZM667 0V527H800L812 446H820Q842 478 872 499Q902 519 937 529Q972 539 1009 539Q1072 539 1115 516Q1159 494 1180 446H1188Q1211 478 1241 499Q1271 519 1307 529Q1342 539 1380 539Q1442 539 1485 517Q1528 496 1550 451Q1573 406 1573 337V0H1410V312Q1410 338 1403 357Q1397 376 1385 388Q1373 399 1356 405Q1339 411 1318 411Q1285 411 1259 396Q1232 381 1217 354Q1201 327 1201 293V0H1038V312Q1038 338 1032 357Q1026 376 1014 388Q1002 399 985 405Q968 411 946 411Q914 411 887 396Q861 381 845 354Q830 327 830 293V0Z"},{"w":3030,"d":"M65 0V527H198L210 446H218Q240 478 270 499Q300 519 335 529Q370 539 407 539Q470 539 513 516Q557 494 578 446H586Q609 478 639 499Q669 519 705 529Q740 539 778 539Q840 539 883 517Q926 496 948 451Q971 406 971 337V0H808V312Q808 338 801 357Q795 376 783 388Q771 399 754 405Q737 411 716 411Q683 411 657 396Q630 381 615 354Q599 327 599 293V0H436V312Q436 338 430 357Q424 376 412 388Q400 399 383 405Q366 411 344 411Q312 411 285 396Q259 381 243 354Q228 327 228 293V0ZM1256 -12Q1217 -12 1181 -5Q1145 2 1116 18Q1088 35 1071 65Q1055 94 1055 140Q1055 200 1084 236Q1113 272 1167 290Q1221 309 1295 315Q1369 322 1458 322V349Q1458 375 1446 393Q1435 410 1411 419Q1386 427 1348 427Q1316 427 1291 421Q1266 415 1252 404Q1238 392 1238 375V366H1076Q1075 370 1075 374Q1074 378 1074 383Q1074 430 1107 465Q1139 500 1201 520Q1264 539 1353 539Q1438 539 1498 521Q1558 504 1590 466Q1622 428 1622 366V143Q1622 126 1630 116Q1639 106 1655 106H1698V6Q1686 1 1660 -6Q1634 -12 1601 -12Q1561 -12 1535 -2Q1508 7 1494 24Q1479 40 1473 61H1466Q1442 39 1411 23Q1380 6 1341 -3Q1303 -12 1256 -12ZM1308 100Q1333 100 1359 107Q1386 113 1408 126Q1431 138 1444 157Q1458 176 1458 200V231Q1380 231 1326 223Q1273 215 1246 198Q1219 181 1219 153Q1219 133 1231 121Q1243 110 1263 105Q1284 100 1308 100ZM1971 -12Q1897 -12 1843 18Q1788 47 1757 109Q1727 170 1727 264Q1727 358 1757 419Q1788 480 1842 509Q1896 539 1966 539Q2001 539 2033 531Q2065 524 2092 508Q2119 492 2138 468H2145V724H2308V0H2175L2162 77H2155Q2122 30 2075 9Q2027 -12 1971 -12ZM2019 115Q2062 115 2090 132Q2118 150 2132 181Q2146 213 2146 256V270Q2146 302 2138 329Q2130 355 2114 373Q2098 392 2074 402Q2051 412 2019 412Q1975 412 1948 396Q1920 379 1906 349Q1893 318 1893 275V251Q1893 208 1906 178Q1920 147 1948 131Q1976 115 2019 115ZM2711 -12Q2614 -12 2544 17Q2474 47 2437 108Q2400 169 2400 263Q2400 357 2437 418Q2473 479 2542 509Q2610 539 2705 539Q2801 539 2867 510Q2934 480 2969 421Q3003 361 3003 269V230H2568Q2570 186 2586 157Q2602 128 2634 114Q2665 100 2712 100Q2737 100 2759 106Q2782 111 2799 122Q2817 133 2827 149Q2837 165 2838 186H3002Q3002 139 2981 103Q2960 66 2922 40Q2884 15 2830 1Q2776 -12 2711 -12ZM2569 322H2832Q2832 349 2823 368Q2814 387 2798 401Q2782 414 2759 420Q2737 427 2709 427Q2667 427 2637 415Q2607 403 2591 379Q2574 356 2569 322Z"},{"w":1071,"d":"M348 -12Q253 -12 184 18Q115 49 78 110Q41 171 41 264Q41 357 78 418Q115 479 184 509Q253 539 348 539Q444 539 513 509Q582 479 619 418Q656 357 656 264Q656 171 619 110Q582 49 513 18Q444 -12 348 -12ZM348 106Q396 106 427 123Q458 140 473 172Q488 205 488 251V277Q488 323 473 355Q458 388 427 405Q396 421 348 421Q301 421 269 405Q238 388 223 355Q208 323 208 277V251Q208 205 223 172Q238 140 269 123Q301 106 348 106ZM787 0V409H695V527H787V568Q787 623 807 660Q827 697 866 716Q905 735 962 735Q980 735 1001 732Q1022 730 1042 726Q1062 723 1076 718V617H1019Q981 617 966 605Q950 593 950 565V527H1076V409H950V0Z"}];
/** Thickness of a tile, how round its edges are, the gap between two, and how deep the gold sits in it. */
const THICK = 0.2, SOFT = 0.05, GAP = 0.033, SUNK = 0.02;
interface Tile { x: number; y: number; w: number; h: number; paint?: (c: CanvasRenderingContext2D, rnd: () => number) => void; /** A mended break: direction across it, and how far from the middle. */ crack?: [number, number, number] }

const TEXT = '"Hanken Grotesk Variable", sans-serif', BOLD = '"Archivo Variable", sans-serif', grey = (v: number) => `rgb(${Math.round(v * 255)} 0 0)`, DARK = 0.93, MID = 0.66;
/** Writes in tile units. A browser won't draw tiny type, so it is set large and scaled. */
function write(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, o: { font?: string; weight?: number; align?: CanvasTextAlign; max?: number; tone?: number } = {}) {
  c.save(); c.font = `${o.weight ?? 600} 100px ${o.font ?? TEXT}`; c.textAlign = o.align ?? "left"; c.textBaseline = "alphabetic"; c.fillStyle = grey(o.tone ?? DARK); const wide = (c.measureText(s).width / 100) * size, k = (o.max && wide > o.max ? (size * o.max) / wide : size) / 100; c.translate(x, y); c.scale(k, k); c.fillText(s, 0, 0); c.restore();
}
const line = (c: CanvasRenderingContext2D, w: number, tone: number) => { c.lineWidth = w; c.strokeStyle = c.fillStyle = grey(tone); c.lineCap = c.lineJoin = "round"; }, dot = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
/** A brace, h tall, standing on the middle of (x, y). */
function brace(c: CanvasRenderingContext2D, x: number, y: number, h: number, flip: number, tone: number, turn = 0) {
  c.save(); c.translate(x, y); c.rotate(turn); write(c, flip > 0 ? "{" : "}", 0, h * 0.335, h * 1.12, { weight: 500, align: "center", tone }); c.restore();
}
/** The painted edge of a tile: a fine line with its corners cut in, and something made of braces and dots in them. */
function trim(c: CanvasRenderingContext2D, w: number, h: number, kind: number, rnd: () => number) {
  const m = 0.085, r = Math.min(0.15, h * 0.24), x0 = m, y0 = m, x1 = w - m, y1 = h - m; line(c, 0.011, MID); c.beginPath();
  c.moveTo(x0 + r, y0); c.lineTo(x1 - r, y0); c.arc(x1, y0, r, Math.PI, Math.PI / 2, true); c.lineTo(x1, y1 - r); c.arc(x1, y1, r, -Math.PI / 2, Math.PI, true); c.lineTo(x0 + r, y1); c.arc(x0, y1, r, 0, -Math.PI / 2, true); c.lineTo(x0, y0 + r); c.arc(x0, y0, r, Math.PI / 2, 0, true); c.stroke();
  for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]]) { const j = () => (rnd() - 0.5) * 0.008; if (kind % 3 === 0) dot(c, x + sx * 0.035 + j(), y + sy * 0.035 + j(), 0.021); else if (kind % 3 === 1) { dot(c, x + sx * 0.012, y + sy * 0.062 + j(), 0.0145); dot(c, x + sx * 0.062 + j(), y + sy * 0.012, 0.0145); } else { dot(c, x + sx * 0.02, y + sy * 0.02, 0.012); dot(c, x + sx * 0.055, y + sy * 0.055 + j(), 0.017); } }
}
/** One skill, like the name of a street. */
const street = (s: string, w: number, h: number, size: number, i: number) => (c: CanvasRenderingContext2D, rnd: () => number) => {
  trim(c, w, h, i, rnd); c.save(); c.font = `700 100px ${BOLD}`; const long = Math.min(w - 0.34, (c.measureText(s).width / 100) * size); c.restore(); write(c, s, w / 2, h / 2 + size * 0.35, size, { font: BOLD, weight: 700, align: "center", max: w - 0.34 });
  const room = (w - long) / 2; if (room > 0.3) for (const f of [-1, 1]) { const x = w / 2 + f * (long / 2 + Math.min(0.17, (room - 0.085) / 2)); if (i % 2) brace(c, x, h / 2, h * 0.42, -f, MID); else { line(c, 0.01, MID); dot(c, x, h / 2 - h * 0.11, 0.019); dot(c, x, h / 2 + h * 0.11, 0.019); } }
};
const split = (s: string, n: number) => { const w = s.split(" "); if (n < 2) return [s]; let best = 1, gap = 1e9; for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(" ").length - w.slice(i).join(" ").length); if (d <= gap) { gap = d; best = i; } } return [w.slice(0, best).join(" "), w.slice(best).join(" ")]; };

/** Where everything goes, from the top left. */
function plan(tall: boolean, only: boolean): { W: number; H: number; tiles: Tile[]; /** Around her head. */ ring: [number, number, number] } {
  const tiles: Tile[] = [], add = (x: number, y: number, w: number, h: number, paint?: Tile["paint"], crack?: Tile["crack"]) => tiles.push({ x, y, w, h, paint, crack });
  // Her portrait: her face is one big tile, so no joint ever crosses it.
  for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) { if (i === 1 && j === 1) add(1, 1, 2, 2); else if (i < 1 || i > 2 || j < 1 || j > 2) add(i, j, 1, 1, undefined, i === 0 && j === 3 ? [0.82, 0.57, -0.05] : i === 2 && j === 4 ? [-0.5, 0.86, 0.1] : undefined); }
  if (only) return { W: 4, H: 5, tiles, ring: [1.915, 1.95, 1.62] };
  const ox = tall ? 0 : 4; let y = tall ? 5 : 0;
  const words = (list: typeof TITLE, x: number, base: number, cap: number) => (c: CanvasRenderingContext2D) => { let at = x; for (const g of list) { c.save(); c.translate(at, base); c.scale(cap / 686, -cap / 686); c.fillStyle = grey(DARK); c.fill(new Path2D(g.d)); c.restore(); at += ((g.w + 215) * cap) / 686; } }, span = (l: typeof TITLE) => (l.reduce((s, g) => s + g.w, 0) + 215 * (l.length - 1)) / 686;
  // Letters run across several tiles: each tile paints the whole line, moved, and keeps its own part.
  const row = (list: typeof TITLE, n: number, h: number, cap: number, left?: number) => { const x = left ?? (n - span(list) * cap) / 2; for (let i = 0; i < n; i++) { const at = y; add(ox + i, at, 1, h, (c) => { c.save(); c.translate(-i, 0); words(list, x, h / 2 + cap / 2, cap)(c); c.restore(); }); } y += h; };
  if (tall) { row(TITLE.slice(0, 2), 4, 0.75, 0.47, 0.3); row(TITLE.slice(2), 4, 0.75, 0.47, 0.3); } else row(TITLE, 7, 1, 0.475);
  const SW = tall ? 4 : 3.5, SH = tall ? 1.75 : 1.5;
  artist.study.forEach(([name, degree, years], i) => {
    const sx = tall ? 0 : i * SW, sy = y + (tall ? i * SH : 0); add(ox + sx, sy, SW, SH, (c, rnd) => {
      trim(c, SW, SH, i + 1, rnd); const L = 0.29, [from, to] = years.split(" – ");
      if (tall) { let b = 0.5; for (const s of split(name, 2)) { write(c, s, L, b, 0.235, { font: BOLD, weight: 750, max: 2.55 }); b += 0.26; } b += 0.05; for (const s of degree.split(/(?<=,) /)) { write(c, s, L, b, 0.18, { weight: 550, max: 2.6 }); b += 0.235; } write(c, from, SW - 0.26, 0.74, 0.35, { font: BOLD, weight: 800, align: "right" }); write(c, to, SW - 0.26, 1.33, 0.35, { font: BOLD, weight: 800, align: "right" }); line(c, 0.03, DARK); c.beginPath(); c.moveTo(SW - 0.6, 0.915); c.lineTo(SW - 0.48, 0.915); c.stroke(); }
      else { write(c, name, L, 0.475, 0.235, { font: BOLD, weight: 750, max: SW - 0.55 }); write(c, degree, L, 0.735, 0.15, { weight: 550, max: SW - 0.55 }); write(c, from, L, 1.235, 0.33, { font: BOLD, weight: 800 }); write(c, to, L + 1.16, 1.235, 0.33, { font: BOLD, weight: 800 }); line(c, 0.034, DARK); c.beginPath(); c.moveTo(L + 0.93, 1.12); c.lineTo(L + 1.06, 1.12); c.stroke(); }
    }, i ? (tall ? [0.62, -0.785, 1.69] : [0.655, -0.756, 1.235]) : undefined);
  }); y += tall ? SH * 2 : SH;
  // The skills, row by row; the numbers are widths in half tiles.
  const rows: [string, number][][] = tall ? [[["Java", 2], ["Python", 3], ["SQL", 2], ["C", 1]], [["JavaScript", 3], ["TypeScript", 3], ["C++", 2]], [["React", 3], ["Node.js", 3], ["Go", 2]], [["Spring Boot", 3], ["TensorFlow", 3], ["Spark", 2]], [["Google Cloud", 4], ["AWS", 2], ["Azure", 2]], [["Docker", 3], ["Kafka", 3], ["Linux", 2]]]
    : [[["Java", 2], ["Python", 2], ["Go", 2], ["JavaScript", 3], ["TypeScript", 3], ["C++", 2]], [["C", 1], ["SQL", 2], ["React", 2], ["Node.js", 2], ["Spring Boot", 3], ["Spark", 2], ["Kafka", 2]], [["TensorFlow", 3], ["AWS", 2], ["Google Cloud", 3], ["Azure", 2], ["Docker", 2], ["Linux", 2]]];
  const known = artist.skills.split(", "); let n = 0; for (const r of rows) { let x = ox; for (const [s, w] of r) if (known.includes(s)) { add(x, y, w / 2, 0.5, street(s, w / 2, 0.5, tall ? 0.195 : 0.172, n++)); x += w / 2; } y += 0.5; }
  const AH = tall ? 1.1 : 1; artist.awards.forEach((a, i) => { const [name, year] = a.split(/, (?=\d)/); add(ox + (tall ? 0 : i * SW), y + (tall ? i * AH : 0), SW, AH, (c, rnd) => {
    trim(c, SW, AH, i, rnd); const two = split(name, 2), size = tall ? 0.215 : 0.2; brace(c, 0.36, AH / 2, 0.52, 1, MID); brace(c, tall ? 1.17 : 1.13, AH / 2, 0.52, -1, MID); write(c, year, tall ? 0.765 : 0.745, AH / 2 + 0.082, 0.235, { font: BOLD, weight: 800, align: "center" }); two.forEach((s, j) => write(c, s, tall ? 1.42 : 1.4, AH / 2 - 0.05 + j * 0.265, size, { font: BOLD, weight: 700, max: SW - (tall ? 1.66 : 1.6) }));
  }); });
  return { W: tall ? 4 : 11, H: tall ? y + AH * 2 : 5, tiles, ring: [1.915, 1.95, 1.62] };
}

/** Everything painted on the wall except her: how thick the cobalt lies, in one picture. */
function paint(p: ReturnType<typeof plan>, px: number) {
  const el = document.createElement("canvas"); el.width = Math.round(p.W * px); el.height = Math.round(p.H * px); const c = el.getContext("2d")!; c.fillStyle = "#000"; c.fillRect(0, 0, el.width, el.height); c.scale(px, px);
  // Behind her: a thin wash, and the border of a plate like a halo.
  const [rx, ry, r] = p.ring, g = c.createRadialGradient(rx, ry, 0.4, rx, ry, 3.3); g.addColorStop(0, grey(0.40)); g.addColorStop(0.42, grey(0.33)); g.addColorStop(1, grey(0.20)); c.fillStyle = g; c.fillRect(0, 0, 4, 5);
  c.save(); c.beginPath(); c.arc(rx, ry, r, 0, 7); c.arc(rx, ry, r - 0.37, 0, 7, true); c.fillStyle = "rgb(0 0 0 / .62)"; c.fill(); c.restore();
  const circle = (q: number, w: number, t: number) => { line(c, w, t); c.beginPath(); c.arc(rx, ry, q, 0, 7); c.stroke(); }; circle(r, 0.034, 0.86); circle(r - 0.055, 0.010, 0.7); circle(r - 0.37, 0.016, 0.8); circle(r - 0.325, 0.008, 0.6);
  const N = 36; for (let i = 0; i < N; i++) { c.save(); c.translate(rx, ry); c.rotate((i / N) * Math.PI * 2); c.translate(0, -(r - 0.19)); if (i % 2) { brace(c, -0.055, 0, 0.21, 1, 0.9); brace(c, 0.055, 0, 0.21, -1, 0.9); } else { line(c, 0.01, 0.84); dot(c, 0, 0, 0.021); dot(c, 0, -0.06, 0.010); dot(c, 0, 0.06, 0.010); } c.restore(); }
  // Corners of her block.
  c.save(); c.beginPath(); c.rect(0, 0, 4, 5); c.clip();
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [4, 0, -1, 1]]) { line(c, 0.012, 0.7); for (const q of [0.42, 0.36]) { c.beginPath(); c.arc(x, y, q, 0, 7); c.stroke(); } brace(c, x + sx * 0.39, y + sy * 0.39, 0.3, sx, 0.8, (sx * sy * Math.PI) / 4); dot(c, x + sx * 0.17, y + sy * 0.17, 0.035); dot(c, x + sx * 0.27, y + sy * 0.1, 0.014); dot(c, x + sx * 0.1, y + sy * 0.27, 0.014); } c.restore();
  p.tiles.forEach((t, i) => { if (!t.paint) return; c.save(); c.beginPath(); c.rect(t.x, t.y, t.w, t.h); c.clip(); c.translate(t.x, t.y); t.paint(c, random(i * 13 + 5)); c.restore(); });
  const t = new CanvasTexture(el); t.colorSpace = NoColorSpace; t.anisotropy = 8; t.minFilter = LinearMipmapLinearFilter; return t;
}

const NOISE = `float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float exact(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
/* The same kind of noise, looked up instead of worked out: one read, not sixteen sums. */ uniform sampler2D uNoise; float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return textureLod(uNoise,(i+f+.5)/128.,0.).r; }`;
function grain() { const d = new Uint8Array(128 * 128), rnd = random(7); for (let i = 0; i < d.length; i++) d[i] = Math.floor(rnd() * 256); const t = new DataTexture(d, 128, 128, RedFormat); t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t; }
const VARY = `varying vec3 vL,vNo; varying vec2 vHf,vCe; varying vec4 vCt; varying float vSd,vHi; varying mat3 vR;`;
/** One small tile model serves them all: its corners are pushed out to the size of each. */
const grow = (s: WebGLProgramParametersWithUniforms, extra: string) => { s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nattribute vec4 aBox,aCut; attribute float aSd; ${VARY}`).replace("#include <begin_vertex>", `vec3 transformed=position; transformed.xy+=sign(position.xy)*(aBox.zw-.5${extra}); vL=transformed; vNo=normal; vHf=aBox.zw; vCe=aBox.xy; vCt=aCut; vSd=aSd; vHi=(instanceMatrix*vec4(transformed,1.)).y; vR=normalMatrix*mat3(instanceMatrix);`); };
/** The crack across a mended tile, and the moment the gold gets somewhere. */
const SHARED = `uniform float uRun,uHeat; uniform vec3 uFrom; ${VARY} ${NOISE}
float crack(){ return dot(vL.xy,vCt.xy)-vCt.z+(exact(vL.xy*3.1+vSd)-.5)*.17+(exact(vL.xy*9.+vSd)-.5)*.022; }
float reached(vec2 m){ vec2 d=abs(m-uFrom.xy); return uRun*1.3-.09-((d.x+d.y)/uFrom.z+(noise(m*2.3)-.5)*.10); }`;

interface Look { uInk: { value: Texture }; uFace: { value: Texture }; uSize: { value: Vector2 }; uBlock: { value: Vector2 }; uRun: { value: number }; uHeat: { value: number }; uFrom: { value: Vector3 }; uFade: { value: number }; /** Where the window is that the glaze mirrors. */ uPane: { value: Vector2 }; /** 1 while the wall is being read: reflections keep off the lettering. */ uCalm: { value: number }; /** The tiles whose glaze has crazed with age. */ uCraze: { value: Vector2[] }; uNoise: { value: Texture } }
function glaze(u: Look, mirror: boolean) {
  const m = new MeshPhysicalMaterial({ color: "#fff", roughness: 0.09, ior: 1.6, transparent: mirror, side: mirror ? FrontSide : DoubleSide, shadowSide: BackSide }); m.forceSinglePass = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); grow(s, "");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform sampler2D uInk,uFace; uniform vec2 uSize,uBlock; uniform float uFade; uniform vec2 uPane,uCraze[3]; uniform float uCalm; ${SHARED}
${CRAZE}`)
      .replace("#include <clipping_planes_fragment>", `${mirror ? "if(vHi>1.15) discard; " : ""}float cd=9.; if(vCt.w!=0.){ cd=crack(); if(cd*vCt.w<0.) discard; cd=abs(cd); } ${mirror ? "" : "if(!gl_FrontFacing){ gl_FragColor=vec4(vec3(.72,.40,.09)*(.35+.3*noise(vL.xy*9.)+uHeat),1.); return; } /* broken faces are gilded */"}`)
      .replace("#include <color_fragment>", `vec2 mu=vCe+vL.xy, q=vHf-abs(vL.xy); float ed=min(q.x,q.y), front=smoothstep(.55,.8,vNo.z), go=reached(mu), gold=smoothstep(0.,.05,go);
        diffuseColor.rgb=mix(vec3(1.,.965,.905),vec3(.965,.955,.945),hash(vec2(vSd,3.7)))*(.965+.05*hash(vec2(vSd,9.1)))*(1.-.055*smoothstep(.30,.75,noise(mu*2.3+vSd)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.76,.95),smoothstep(.085,.01,ed+(noise(mu*6.+vSd)-.5)*.03)*.30); float text=0.;
        { vec2 wob=vec2(noise(mu*9.),noise(mu*9.+7.))-.5; float inked=0.; vec2 iu=(mu+wob*.012)/uSize+vec2(.5,0.); float v=${mirror ? "textureLod(uInk,iu,3.1+max(0.,vHi)*2.5)" : "texture2D(uInk,iu,-.7)"}.r; vec2 fu=(mu-uBlock)/vec2(4.,5.); if(fu.x>0.&&fu.x<1.&&fu.y>0.&&fu.y<1.){ vec4 fc=texture2D(uFace,fu,-.5); v=mix(v,fc.r,fc.a); inked=fc.a; } else text=smoothstep(.25,.6,v);
          float pig=v*v*1.32*(1.+(noise(mu*3.7+vSd)-.5)*mix(.14,.50,1.-inked)+(noise(mu*vec2(34.,9.))-.5)*mix(.06,.30,1.-inked))*(1.+.55*exp(-max(ed-.02,0.)*16.))*(1.+.08*text)${mirror ? "*.55" : ""}; diffuseColor.rgb*=mix(vec3(1.),exp(-pig*vec3(5.0,3.65,1.22)),front); }
        ${mirror ? "" : "{ float old=0., foot=length(fwidth(mu))*5.; for(int i=0;i<3;i++) old=max(old,step(distance(vCe,uCraze[i]),.02)); if(old>0.&&front>.5){ float w=max(.011,foot), hair=smoothstep(w,0.,web(mu*5.+(vec2(noise(mu*4.),noise(mu*4.+3.))-.5)*.7))*.011/w; diffuseColor.rgb*=1.-hair*vec3(.42,.36,.24); } /* never on her portrait */ float hole=mu.x<uBlock.x+4.&&mu.y>uBlock.y?0.:pin(mu*4.)*step(.55,hash(vec2(vSd,6.1)))*front; diffuseColor.rgb*=1.-hole*vec3(.30,.38,.50); }"}
        float wide=(.0150+.0045*noise(vL.xy*3.+vSd))*gold+.003, px=max(fwidth(cd)*.8,.002), seam=smoothstep(wide+px,wide-px,cd); diffuseColor.rgb*=1.-.16*smoothstep(wide*2.4,wide,cd)*gold*(1.-seam); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.66,.25),seam);`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor=mix(roughness+.05*noise(mu*2.5+3.),.30,seam);`).replace("#include <metalnessmap_fragment>", `float metalnessFactor=seam;`)
      // Flat in the middle, falling away softly towards the edges, never perfectly even: that is what makes light slide over hand-made tiles.
      .replace("#include <normal_fragment_begin>", `float faceDirection=1.; vec3 on=normalize(mix(vNo,vec3(0.,0.,1.),smoothstep(${(SOFT * 0.8).toFixed(3)},${(SOFT * 1.3).toFixed(3)},ed)*front)); on.xy+=sign(vL.xy)*exp(-q/.10)*.24*front+(vL.xy/vHf)*.022*front; on.xy+=(vec2(noise(mu*2.3+vSd),noise(mu*2.3+vSd+9.))-.5)*.066+(vec2(noise(mu*7.),noise(mu*7.+4.))-.5)*.020; { float e0=clamp(cd/max(wide,.001),0.,1.); on.xy+=seam*vCt.xy*vCt.w*e0*.8; } on=normalize(on); vec3 normal=normalize(vR*on); vec3 nonPerturbedNormal=normal;`)
      .replace("#include <opaque_fragment>", `{ vec3 sp=reflectedLight.directSpecular+reflectedLight.indirectSpecular; float sl=dot(sp,vec3(.33)); float rimmed=1.-smoothstep(.02,.075,ed)*front; outgoingLight-=sp*(1.-seam)*(1.-mix(.30,.85,rimmed)*(1.-text*mix(.35,.9,uCalm))/(1.+sl*mix(1.9,.5,rimmed))); outgoingLight*=mix(vec3(1.55,1.54,1.30),vec3(1.),seam); }
        { vec3 rw=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix); vec2 rp=rw.xy/max(rw.z,.05)-uPane; rp.x+=rp.y*.22; vec2 pa=abs(rp); float pane=smoothstep(.105,.085,pa.x)*smoothstep(.155,.135,pa.y)*smoothstep(.004,.010,pa.x)*smoothstep(.004,.010,abs(rp.y-.03)); outgoingLight+=vec3(.80,.84,1.)*pane*.10*front*(1.-seam)*step(vHf.y,.9)*(mu.x<uBlock.x+4.&&mu.y>uBlock.y?1.:1.-uCalm); } { float gl=dot(outgoingLight,vec3(.34,.50,.16)); float crest=exp(-pow(cd/max(wide*.42,.001),2.))*(.22+.95*smoothstep(.48,.80,noise(mu*4.3+vViewPosition.xy*.9))); outgoingLight=mix(outgoingLight,gl*vec3(1.55,.84,.26)*.5+vec3(.44,.225,.045)+vec3(1.2,.78,.30)*crest,seam*.92); }
        outgoingLight+=vec3(1.,.44,.10)*min(1.,uRun*12.)*smoothstep(-.16,.05,go)*exp(-max(go,0.)*7.5)*(exp(-ed*9.)*.5+exp(-cd*9.)*.6+seam*2.); { vec2 lg=(mu-vec2(-uSize.x*.24,uSize.y*.72))/vec2(max(uSize.x,7.)*.74,max(uSize.y,7.)*.95); outgoingLight*=mix(vec3(1.10,1.07,1.02),vec3(.73,.71,.775),smoothstep(.10,1.10,length(lg))); } outgoingLight=min(outgoingLight,vec3(.965,.940,.825)*mix(1.,1.3,(1.-smoothstep(.02,.075,ed)*front)*gold)+seam*3.);\n#include <opaque_fragment>${mirror ? `\ngl_FragColor.a=.24*exp(-max(0.,vHi)*uFade)*(1.-smoothstep(.3,.7,-vNo.y)*min(1.,uRun*3.));` : ""}`);
  }; m.customProgramCacheKey = () => `tile${mirror}`; return m;
}
/** A web of hairlines in the glaze, and a pinhole here and there: how far to the nearest line, and how much hole. */
const CRAZE = `vec2 spot(vec2 i){ return vec2(hash(i),hash(i+41.7)); }
float web(vec2 p){ vec2 n=floor(p),f=fract(p),mg,mr; float md=8.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),d=g+spot(n+g)-f; float l=dot(d,d); if(l<md){ md=l; mr=d; mg=g; } } md=8.; for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(i,j),d=g+spot(n+g)-f; if(dot(mr-d,mr-d)>1e-5) md=min(md,dot(.5*(mr+d),normalize(d-mr))); } return md; }
float pin(vec2 p){ vec2 n=floor(p); vec2 s=spot(n+7.); float r=.018+.022*hash(n+3.); return step(.80,hash(n+19.))*smoothstep(r,r*.35,length(fract(p)-.2-.6*s)); }`;
/** Gold in the joints. It runs in hot from one side, then sets. */
function joint(u: Look, mirror: boolean, env: Texture) {
  const m = new MeshPhysicalMaterial({ color: "#ffc25e", metalness: 1, roughness: 0.2, envMap: env, envMapIntensity: 0.8, transparent: mirror });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); grow(s, `+${(GAP / 2).toFixed(4)}`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform float uFade; ${SHARED}`).replace("#include <clipping_planes_fragment>", `vec2 mu=vCe+vL.xy, q=vHf+${(GAP / 2).toFixed(4)}-abs(vL.xy); float go=reached(mu); if(go<0.||min(q.x,q.y)>.06${mirror ? "||vHi>1.15" : ""}) discard;`)
      .replace("#include <normal_fragment_begin>", `float faceDirection=1.; vec3 on=vec3(0.,0.,1.); on.xy-=sign(vL.xy)*vec2(q.x<q.y?1.:0.,q.x<q.y?0.:1.)*clamp(min(q.x,q.y)/.028,0.,1.)*.95; on.xy+=(vec2(noise(mu*13.),noise(mu*13.+5.))-.5)*.5; on=normalize(on); vec3 normal=normalize(vR*on); vec3 nonPerturbedNormal=normal;`)
      .replace("#include <opaque_fragment>", `{ float gl=dot(outgoingLight,vec3(.40,.48,.12)); gl=gl/(1.+gl*.42); outgoingLight=gl*mix(vec3(1.62,.72,.13),vec3(1.50,1.06,.50),smoothstep(.15,1.2,gl))+vec3(.235,.108,.016); { float m=min(q.x,q.y); vec2 slip=vViewPosition.xy*.9; float lit=smoothstep(.50,.82,noise(mu*4.3+slip)); outgoingLight+=vec3(1.3,.84,.33)*exp(-pow((m-.007)/.0055,2.))*(.08+1.05*lit); } outgoingLight+=vec3(1.,.50,.14)*(exp(-go*8.)*2.6+exp(-go*40.)*2.+uHeat); }\n#include <opaque_fragment>${mirror ? `\ngl_FragColor.a=.12*exp(-max(0.,vHi)*uFade);` : ""}`);
  }; m.customProgramCacheKey = () => `joint${mirror}`; return m;
}

export interface Wall { root: Group; tall: boolean; /** Of one square tile. */ unit: number; W: number; H: number; uRun: { value: number }; uHeat: { value: number }; uCalm: { value: number }; /** 1 is apart, 0 is home. */ set(apart: number, t: number): void; drop(): void }
/** The gap at which they wait for each other, and when they press home. */
const MEET = 0.84;
export function wall(kit: Kit, env: Texture, only: boolean): Wall {
  const tall = kit.size.tall, unit = tall ? 0.24 : 0.42, p = plan(tall, only), { W, H, tiles } = p, face = kit.picture(ink); face.colorSpace = NoColorSpace;
  const u: Look = { uInk: { value: paint(p, 256) }, uFace: { value: face }, uSize: { value: new Vector2(W, H) }, uBlock: { value: new Vector2(-W / 2, H - 5) }, uRun: { value: 0 }, uHeat: { value: 0 }, uFrom: { value: new Vector3(-W / 2 + 0.6, H - 3.6, tall ? 15 : 14) }, uFade: { value: 4.2 }, uPane: { value: new Vector2(tall ? 0.02 : -0.18, tall ? 0.24 : 0.17) }, uCalm: { value: 0 }, uCraze: { value: [[0.5, 4.5], [3.5, 0.5], only ? [3.5, 4.5] : tall ? [2.5, 6.125] : [8.5, 0.5]].map(([x, y]) => new Vector2(x - W / 2, H - y)) }, uNoise: { value: grain() } }; kit.renderer.initTexture(u.uInk.value); kit.renderer.initTexture(u.uNoise.value);
  // A cracked tile is two halves that travel separately.
  const parts = tiles.flatMap((t) => { const at = { cx: t.x + t.w / 2 - W / 2, cy: H - t.y - t.h / 2, w: t.w, h: t.h }; return t.crack ? [1, -1].map((s) => ({ ...at, cut: new Vector4(...t.crack!, s) })) : [{ ...at, cut: new Vector4(0, 0, 0, 0) }]; }), n = parts.length, rnd = random(41);
  const seeds = new Map<string, number>(), seed = (q: (typeof parts)[0]) => { const k = `${q.cx},${q.cy}`; if (!seeds.has(k)) seeds.set(k, rnd() * 40); return seeds.get(k)!; };
  const dress = (g: BufferGeometry) => { const box = new Float32Array(n * 4), cut = new Float32Array(n * 4), sd = new Float32Array(n); parts.forEach((q, i) => { box.set([q.cx, q.cy, q.w / 2 - GAP / 2, q.h / 2 - GAP / 2], i * 4); q.cut.toArray(cut, i * 4); sd[i] = seed(q); }); g.setAttribute("aBox", new InstancedBufferAttribute(box, 4)); g.setAttribute("aCut", new InstancedBufferAttribute(cut, 4)); g.setAttribute("aSd", new InstancedBufferAttribute(sd, 1)); return g; };
  const root = new Group(), tile = dress(new RoundedBoxGeometry(1, 1, THICK, 3, SOFT)), flat = dress(new PlaneGeometry(1, 1)), bodies: InstancedMesh[] = [], M = new Matrix4(), one = new Vector3(1, 1, 1);
  const depth = new MeshDepthMaterial(); depth.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aBox;").replace("#include <begin_vertex>", "vec3 transformed=position; transformed.xy+=sign(position.xy)*(aBox.zw-.5);"); }; depth.customProgramCacheKey = () => "tiledepth";
  // How each one rests: a hair crooked, a hair proud.
  const rest = parts.map((q) => { const r = random(Math.round(seed(q) * 1000)); r(); return { p: new Vector3(q.cx, q.cy, r() * 0.012), q: new Quaternion().setFromEuler(new Euler(((r() - 0.5) * 0.026) / q.h, ((r() - 0.5) * 0.026) / q.w, ((r() - 0.5) * 0.004) / q.w)) }; });
  for (const mirror of [false, true]) {
    const g = new Group(); if (mirror) g.scale.y = -1;
    const gold = new InstancedMesh(flat, joint(u, mirror, env), n), body = new InstancedMesh(tile, glaze(u, mirror), n); parts.forEach((q, i) => gold.setMatrixAt(i, M.makeTranslation(q.cx, q.cy, THICK / 2 - SUNK)));
    for (const m of [gold, body]) { m.frustumCulled = false; if (mirror) m.renderOrder = -5; g.add(m); } if (!mirror) gold.renderOrder = 1; /* after the tiles, which hide most of it */ if (!mirror) { body.castShadow = body.receiveShadow = true; body.customDepthMaterial = depth; } bodies.push(body); root.add(g);
  }
  root.scale.setScalar(unit);
  // One long sweep: her portrait first, then column by column away from it (on a phone, row by row down). Every tile flies
  // the same wide arc, out of the dark on the right, and turns to face us on the way, so they arrive like a line of dancers.
  const fx = tall ? 0 : -W / 2 + 2, fy = tall ? H - 2 : H * 0.6, FLY = 0.3, LATE = MEET - FLY;
  const way = parts.map((q) => {
    const dx = q.cx - fx, dy = q.cy - fy, s = q.cut.w, left = (q.cx - q.w / 2 + W / 2) / W, down = (H - q.cy - q.h / 2) / H, half = s ? (s > 0 ? 0 : 0.03) : 0;
    return { late: LATE * (tall ? 0.86 * down + 0.1 * left : 0.9 * left + 0.06 * (1 - down)) + half, far: 8.5 + q.w * 0.5, high: tall ? -1.3 : mix(0.5, 2.7, q.cy / H), turn: 1.15 / Math.max(1, q.w * 0.5), ph: q.cx * 0.5 + q.cy * 0.3, split: new Vector3(s * q.cut.x, s * q.cut.y, 0), ex: new Vector3(dx * 0.045, tall ? dy * 0.045 : q.cy * 0.05, 0.16) };
  });
  const Q = new Quaternion(), v = new Vector3(), spin = new Euler();
  return { root, tall, unit, W: W * unit, H: H * unit, uRun: u.uRun, uHeat: u.uHeat, uCalm: u.uCalm, set(apart, t) {
    const k = 1 - apart, press = clamp((k - MEET) / (1 - MEET)), wait = 1 - press * press * (3 - 2 * press);
    way.forEach((w, i) => {
      const r = rest[i], left = 1 - clamp((k - w.late) / FLY), a = left * left * (1.6 - 0.6 * left), th = a * 1.5, arc = Math.sin(th), run = 1 - Math.cos(th), sway = Math.sin(t * 0.5 + w.ph);
      v.copy(r.p).addScaledVector(w.ex, wait).addScaledVector(w.split, 0.07 * wait + 0.3 * arc); v.x += w.far * run; v.y += w.high * arc + sway * 0.03 * wait; v.z += 0.7 * arc - 4.2 * run;
      spin.set(0.16 * arc + sway * 0.012 * wait, -w.turn * arc * mix(0.55, 1, a), -0.1 * arc + 0.25 * arc * w.split.x); M.compose(v, Q.setFromEuler(spin).multiply(r.q), one); for (const b of bodies) b.setMatrixAt(i, M);
    }); for (const b of bodies) b.instanceMatrix.needsUpdate = true;
  }, drop() { root.removeFromParent(); root.traverse((o) => { if (o instanceof InstancedMesh) { o.material.dispose(); o.dispose(); } }); tile.dispose(); flat.dispose(); u.uInk.value.dispose(); u.uNoise.value.dispose(); } };
}
