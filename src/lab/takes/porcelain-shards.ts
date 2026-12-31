import { BufferAttribute, BufferGeometry, DataTexture, DataUtils, Group, HalfFloatType, LinearFilter, Matrix4, Mesh, MeshDepthMaterial, MeshPhysicalMaterial, Quaternion, RedFormat, Vector2, Vector3, type Material, type WebGLProgramParametersWithUniforms } from "three";
import glyphs from "./glyphs.json";
import { clamp, ramp } from "./kit";
import { sculpt } from "../film/sdf";

/** Letters cut into a few solid pieces. The cuts are gilded; closed, they leave a raised gold seam. */
export const MAX = 16, DEPTH = 0.36, BEVEL = 0.07;
/** Half the thickness of the body: a little fuller in the middle of each stroke, the way glaze pools. */
const DOME = 0.045, full = (s: number) => DEPTH / 2 - DOME * (1 - Math.min(1, Math.max(0, s) / 0.115)) ** 2;
const set = glyphs as Record<string, { w: number; d: string }>, CAP = 686, PX = 256, PAD = 0.14, SOFT = 5;
export const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Cracks wander a little: space is bent before the nearest piece is looked up. Same sum here and in the shader. */
const bendX = (x: number, y: number, s: number) => 0.035 * Math.sin(y * 5.1 + s) + 0.014 * Math.sin(y * 13.7 + x * 4 + s * 2.3) + 0.005 * Math.sin(y * 31 + s), bendY = (x: number, y: number, s: number) => 0.035 * Math.sin(x * 4.7 + s * 1.7) + 0.014 * Math.sin(x * 12.1 - y * 5 + s) + 0.005 * Math.sin(x * 29 + s * 3.1);
export const unbend = (x: number, y: number, s: number): [number, number] => { let px = x, py = y; for (let i = 0; i < 6; i++) { const a = x - bendX(px, py, s), b = y - bendY(px, py, s); px = a; py = b; } return [px, py]; };
const f = (n: number) => n.toFixed(4);
export const BEND = /* glsl */ `vec2 bend(vec2 p, float s){ return p + vec2(.035*sin(p.y*5.1+s)+.014*sin(p.y*13.7+p.x*4.+s*2.3)+.005*sin(p.y*31.+s), .035*sin(p.x*4.7+s*1.7)+.014*sin(p.x*12.1-p.y*5.+s)+.005*sin(p.x*29.+s*3.1)); }`;

/** How far inside the letters each point is, as a texture. */
function depthMap(text: string) {
  const all = [...text].map((c) => set[c]), sum = all.reduce((s, g) => s + g.w, 0) / CAP, w = Math.ceil((sum + PAD * 2) * PX), h = Math.ceil((1.2 + PAD * 2) * PX), c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!; let at = -sum / 2; for (const g of all) { const k = PX / CAP, low = g === set.$ ? 64 : 0, q = low ? (CAP / 814) * k : k; /* the $ is set as tall as the figures, so everything stands on one floor */ x.setTransform(k, 0, 0, -q, (at + sum / 2 + PAD) * PX, h - (0.1 + PAD) * PX - low * q); x.fill(new Path2D(g.d)); at += g.w / CAP; }
  const a = x.getImageData(0, 0, w, h).data, n = w * h, out = new Float64Array(n), inn = new Float64Array(n), INF = 1e20;
  for (let i = 0; i < n; i++) { const v = a[i * 4 + 3] / 255, d = 0.5 - v; out[i] = v === 1 ? 0 : v === 0 ? INF : Math.max(0, d) ** 2; inn[i] = v === 1 ? INF : v === 0 ? 0 : Math.max(0, -d) ** 2; }
  const m = Math.max(w, h), F = new Float64Array(m), Z = new Float64Array(m + 1), V = new Uint16Array(m);
  const pass = (g: Float64Array, o: number, step: number, len: number) => { V[0] = 0; Z[0] = -INF; Z[1] = INF; F[0] = g[o]; for (let q = 1, k = 0, s = 0; q < len; q++) { F[q] = g[o + q * step]; const q2 = q * q; do { const r = V[k]; s = (F[q] - F[r] + q2 - r * r) / (q - r) / 2; } while (s <= Z[k] && --k > -1); k++; V[k] = q; Z[k] = s; Z[k + 1] = INF; } for (let q = 0, k = 0; q < len; q++) { while (Z[k + 1] < q) k++; const r = V[k]; g[o + q * step] = F[r] + (q - r) ** 2; } };
  for (const g of [out, inn]) { for (let i = 0; i < w; i++) pass(g, i, w, h); for (let j = 0; j < h; j++) pass(g, j * w, 1, w); }
  let d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = (Math.sqrt(inn[i]) - Math.sqrt(out[i])) / PX;
  // Smooth it a touch, so the glaze has no pixel steps in it.
  for (let r = 0; r < 2; r++) { const e = new Float32Array(n); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0; for (let k = -SOFT; k <= SOFT; k++) s += d[j * w + clamp(i + k, 0, w - 1)]; e[j * w + i] = s / (SOFT * 2 + 1); } const g = new Float32Array(n); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0; for (let k = -SOFT; k <= SOFT; k++) s += e[clamp(j + k, 0, h - 1) * w + i]; g[j * w + i] = s / (SOFT * 2 + 1); } d = g; }
  const half = new Uint16Array(n); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) half[(h - 1 - j) * w + i] = DataUtils.toHalfFloat(d[j * w + i]);
  const t = new DataTexture(half, w, h, RedFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true;
  const min = new Vector2(-sum / 2 - PAD, -0.1 - PAD), size = new Vector2(w / PX, h / PX);
  return { map: t, min, size, sum, all, at(px: number, py: number) { const a = (px - min.x) * PX - 0.5, b = h - 1 - ((py - min.y) * PX - 0.5), i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return -0.2; const u = a - i, v = b - j, k = j * w + i; return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + w] * (1 - u) + d[k + w + 1] * u) * v; } };
}

export interface Site { p: Vector3; /** Pieces of one letter only touch each other. */ g: number }
/** Gives every triangle to each piece it might belong to; the shader trims the rest. */
export function deal(parts: { geometry: BufferGeometry; g: number }[], sites: Site[], seed: number) {
  const pos: number[] = [], nor: number[] = [], own: number[] = [], grp: number[] = [], idx: number[] = [];
  for (const { geometry, g } of parts) {
    const P = geometry.getAttribute("position").array, N = geometry.getAttribute("normal").array, I = geometry.index!.array, n = P.length / 3, mine = sites.map((s, i) => ({ p: s.p, g: s.g, i })).filter((o) => o.g === g), m = mine.length, D = new Float32Array(n * m), seen = mine.map(() => new Int32Array(n).fill(-1));
    for (let v = 0; v < n; v++) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], a = x + bendX(x, y, seed), b = y + bendY(x, y, seed); let least = 1e9; for (let k = 0; k < m; k++) { const q = mine[k].p, d = Math.hypot(a - q.x, b - q.y, z - q.z); D[v * m + k] = d; if (d < least) least = d; } for (let k = 0; k < m; k++) D[v * m + k] -= least; }
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2], r = 2.9 * Math.max(Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), Math.hypot(P[a * 3] - P[c * 3], P[a * 3 + 1] - P[c * 3 + 1], P[a * 3 + 2] - P[c * 3 + 2]));
      for (let k = 0; k < m; k++) { if (Math.min(D[a * m + k], D[b * m + k], D[c * m + k]) > r) continue; for (const v of [a, b, c]) { if (seen[k][v] < 0) { seen[k][v] = pos.length / 3; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); nor.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); own.push(mine[k].i); grp.push(g); } idx.push(seen[k][v]); } }
    }
  }
  const o = pack(pos, nor, own, grp); o.setIndex(idx); return o;
}
const pack = (pos: number[], nor: number[], own: number[], grp: number[]) => { const o = new BufferGeometry(); o.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); o.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); o.setAttribute("aS", new BufferAttribute(new Float32Array(own), 1)); o.setAttribute("aG", new BufferAttribute(new Float32Array(grp), 1)); return o; };

/** The broken faces: a sheet between every two neighbours, one copy for each side. `z` gives the back and front of the body at a point. */
export function cuts(sites: Site[], seed: number, reach: number, inside: (x: number, y: number, g: number) => boolean, z: (x: number, y: number) => [number, number]) {
  const pos: number[] = [], nor: number[] = [], own: number[] = [], grp: number[] = [], STEP = 0.02, ROWS = 6, n = new Vector3(), u = new Vector3(), v = new Vector3(), mid = new Vector3(), q = new Vector3(), Z = new Vector3(0, 0, 1);
  for (let i = 0; i < sites.length; i++) for (let j = i + 1; j < sites.length; j++) {
    const A = sites[i], B = sites[j]; if (A.g !== B.g) continue; n.copy(B.p).sub(A.p).normalize(); u.crossVectors(n, Z).normalize(); v.crossVectors(u, n); if (v.z < 0) v.negate(); mid.copy(A.p).add(B.p).multiplyScalar(0.5);
    const at = (a: number, w: number) => { q.copy(mid).addScaledVector(u, a); let [x, y] = unbend(q.x, q.y, seed); const [lo, hi] = z(x, y), want = lo + (hi - lo) * w; q.addScaledVector(v, (want - q.z) / v.z); [x, y] = unbend(q.x, q.y, seed); return new Vector3(x, y, want); };
    const near = (p: Vector3) => { const qx = p.x + bendX(p.x, p.y, seed), qy = p.y + bendY(p.x, p.y, seed), d = Math.hypot(qx - A.p.x, qy - A.p.y, p.z - A.p.z); return sites.every((s, k) => k === i || k === j || s.g !== A.g || Math.hypot(qx - s.p.x, qy - s.p.y, p.z - s.p.z) > d - 0.05); };
    const cols = Math.ceil((reach * 2) / STEP), grid: Vector3[][] = []; for (let a = 0; a <= cols; a++) { const row: Vector3[] = []; for (let w = 0; w <= ROWS; w++) row.push(at(-reach + a * STEP, w / ROWS)); grid.push(row); }
    for (let a = 0; a < cols; a++) {
      if (![grid[a], grid[a + 1]].some((r) => r.some((p) => inside(p.x, p.y, A.g) && near(p)))) continue;
      for (let w = 0; w < ROWS; w++) {
        const p = [grid[a][w], grid[a + 1][w], grid[a + 1][w + 1], grid[a][w + 1]], m = p[1].clone().sub(p[0]).cross(p[3].clone().sub(p[0])).normalize(); if (m.dot(n) < 0) m.negate(); const flip = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).dot(n) < 0;
        for (const [s, side] of [[i, 1], [j, -1]]) for (const k of (side > 0) !== flip ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(p[k].x, p[k].y, p[k].z); nor.push(m.x * side, m.y * side, m.z * side); own.push(s); grp.push(A.g); }
      }
    }
  }
  return pack(pos, nor, own, grp);
}

/** What the pieces share: where the cracks are, where each piece is, how much gold has run. */
export interface Broken { uSites: { value: Vector3[] }; uGrp: { value: number[] }; uN: { value: number }; uSeed: { value: number }; uM: { value: Matrix4[] }; uGold: { value: number }; uGlow: { value: number }; uSweep: { value: Vector2 }; uSpan: { value: Vector2 }; /** How far below its own middle line it stands. */ uFoot: { value: number } }
export const broken = (sites: Site[], seed: number, span: Vector2): Broken => ({ uSites: { value: [...Array(MAX)].map((_, i) => sites[i]?.p.clone() ?? new Vector3(0, 0, 99)) }, uGrp: { value: [...Array(MAX)].map((_, i) => sites[i]?.g ?? -1) }, uN: { value: sites.length }, uSeed: { value: seed }, uM: { value: [...Array(MAX)].map(() => new Matrix4()) }, uGold: { value: 0 }, uGlow: { value: 0 }, uSweep: { value: new Vector2(-2, 0) }, uSpan: { value: span }, uFoot: { value: 0 } });
const VHEAD = `attribute float aS,aG; uniform mat4 uM[${MAX}]; varying vec3 vP,vO; varying float vS,vG; varying mat3 vR;`, FHEAD = `uniform vec3 uSites[${MAX}]; uniform float uGrp[${MAX}]; uniform int uN; uniform float uSeed,uGold,uGlow; uniform vec2 uSweep,uSpan; uniform float uFoot; varying vec3 vP,vO; varying float vS,vG; varying mat3 vR; ${BEND}
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }`;
/** Finds the two nearest pieces; leaves the distance to the crack in `cr` and the way off it in `cg`. */
const NEAREST = `vec3 bq=vec3(bend(vP.xy,uSeed),vP.z); float n1=1e6,n2=1e6; int i1=-1,i2=-1; for(int i=0;i<uN;i++){ if(abs(uGrp[i]-vG)>.5) continue; float d=distance(bq,uSites[i]); if(d<n1){ n2=n1;i2=i1;n1=d;i1=i; } else if(d<n2){ n2=d;i2=i; } }`;
const VBODY = (s: WebGLProgramParametersWithUniforms) => { s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${VHEAD}`).replace("#include <begin_vertex>", `int me=int(aS+.5); vec3 transformed=(uM[me]*vec4(position,1.)).xyz; vP=position; vO=normal; vS=aS; vG=aG;`); };

export type Body = { uniforms: Record<string, { value: unknown }>; head: string; /** GLSL: sets `vec3 on`, the smooth normal at rest, and `float rim`, the distance to the nearest edge. */ normal: string; /** GLSL, optional: recolours `diffuseColor`. */ paint?: string; /** Keeps highlights soft, for a painted face. */ calm?: boolean; /** GLSL: discards what sticks out of the body, for the broken faces. */ trim: string };
const STRIP = `vec3 rr=reflect(-normalize(vViewPosition),normal); rr=(vec4(rr,0.)*viewMatrix).xyz; float az=atan(rr.x,max(rr.z,.02))+rr.y*.45-uSweep.x; float band=smoothstep(.17,.02,abs(az))*.85+smoothstep(.055,.0,abs(az-.27))*.5; band*=smoothstep(.05,.55,rr.z)*uSweep.y;`;

export function glaze(b: Broken, body: Body, mirror = false) {
  const m = new MeshPhysicalMaterial({ color: "#fbf7f2", roughness: 0.12, ior: 1.6, transparent: mirror });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, b, body.uniforms); VBODY(s); s.vertexShader = s.vertexShader.replace("#include <beginnormal_vertex>", `vec3 objectNormal=mat3(uM[int(aS+.5)])*normal; vR=normalMatrix*mat3(uM[int(aS+.5)]);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${FHEAD}${body.head}`)
      .replace("#include <clipping_planes_fragment>", `${NEAREST} if(i1!=int(vS+.5)) discard; float cr=9.; vec3 cg=vec3(0.); if(i2>=0){ vec3 a=uSites[i1],c=uSites[i2]; cr=dot((a+c)*.5-bq,normalize(c-a)); cg=normalize(a-c); vec3 o0=normalize(vO); cr/=max(.12,length(cg-o0*dot(cg,o0))); /* as wide where the crack grazes the surface as where it cuts straight in */ }
        float run=smoothstep(0.,.16,uGold*1.32-.16-(vP.x-uSpan.x)/(uSpan.y-uSpan.x)*.9-.12*noise(vP.xy*3.)), wide=(.0068+.0065*noise(vP.xy*4.+uSeed)+.003*noise(vP.xy*17.))*run; float px=max(fwidth(cr)*.8,.0012); float seam=run>.001?smoothstep(wide+px,wide-px,cr)*smoothstep(0.,.2,run):0.; float vein=seam, front=run*(1.-run)*4.;`)
      .replace("#include <color_fragment>", `vec3 on; float rim; ${body.normal} float pool=smoothstep(.10,.0,rim); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.74,.92),pool*.20); ${body.paint ?? ""} diffuseColor.rgb*=1.-.35*smoothstep(wide*2.4+.004,wide,cr)*run*(1.-seam); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.66,.25),seam);`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor=mix(roughness+.05*noise(vP.xy*2.5+3.),.33+.08*noise(vP.xy*24.),seam);`).replace("#include <metalnessmap_fragment>", `float metalnessFactor=seam;`)
      .replace("#include <normal_fragment_begin>", `float faceDirection=1.; vec2 wv=vec2(noise(vP.xy*3.1+uSeed)-noise(vP.xy*3.1+uSeed+vec2(.35,0.)),noise(vP.xy*3.1+uSeed+9.)-noise(vP.xy*3.1+uSeed+vec2(9.,9.35))); on=normalize(on+vec3(wv*.075,0.)); vec3 lay=cg-on*dot(cg,on); float bead=clamp(cr/max(wide,.001),0.,1.); on=normalize(on+vein*lay*bead*.85); vec3 normal=normalize(vR*on); vec3 nonPerturbedNormal=normal;`)
      .replace("#include <opaque_fragment>", `${STRIP} vec3 fr=mix(vec3(.052),vec3(.30,.20,.09),seam); fr+=(1.-fr)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),5.)*.8; outgoingLight+=fr*band*vec3(1.,.96,1.05)*9.; { float gl=dot(outgoingLight,vec3(.34,.50,.16)); outgoingLight=mix(outgoingLight,gl*vec3(1.42,.88,.38),seam*.75); } outgoingLight+=vec3(1.,.50,.14)*(vein*(front*3.4+.08)+smoothstep(.09,0.,cr)*front*.22)*uGlow; outgoingLight=min(outgoingLight,vec3(${body.calm ? ".90" : "2.6"})+seam*3.);\n#include <opaque_fragment>
        ${mirror ? `gl_FragColor.a=.13*exp(-max(0.,vP.y+uFoot)*6.);` : ""}`);
  };
  m.customProgramCacheKey = () => `glaze${mirror}${body.normal}${body.paint ?? ""}`; return m;
}
export function gilt(b: Broken, body: Body, mirror = false) {
  const m = new MeshPhysicalMaterial({ color: "#ffc065", metalness: 1, roughness: 0.34, envMapIntensity: 2.1, transparent: mirror });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, b, body.uniforms); VBODY(s); s.vertexShader = s.vertexShader.replace("#include <beginnormal_vertex>", `vec3 objectNormal=mat3(uM[int(aS+.5)])*normal; vR=normalMatrix*mat3(uM[int(aS+.5)]);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${FHEAD}${body.head}`).replace("#include <clipping_planes_fragment>", `vec3 bq=vec3(bend(vP.xy,uSeed),vP.z); float own=distance(bq,uSites[int(vS+.5)]); for(int i=0;i<uN;i++){ if(abs(uGrp[i]-vG)<.5&&distance(bq,uSites[i])<own-.004) discard; } ${body.trim}`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor=.26+.22*noise(vP.xz*vec2(22.,9.)+vP.y*18.);`)
      .replace("#include <normal_fragment_maps>", `vec3 gw=vec3(noise(vP.yz*14.),noise(vP.xz*14.+4.),noise(vP.xy*14.+8.))-.5; normal=normalize(normal+vR*gw*.42);`)
      .replace("#include <opaque_fragment>", `${STRIP} vec3 gn=(vec4(normal,0.)*viewMatrix).xyz; outgoingLight+=vec3(1.,.55,.19)*(.10+.26*max(0.,gn.y*.6+gn.z*.7-gn.x*.35))+vec3(1.,.70,.34)*band*1.2; { float gl=dot(outgoingLight,vec3(.34,.50,.16)); outgoingLight=mix(outgoingLight,gl*vec3(1.42,.86,.34),.8); }\n#include <opaque_fragment>${mirror ? `\ngl_FragColor.a=.10*exp(-max(0.,vP.y+uFoot)*6.);` : ""}`);
  };
  m.customProgramCacheKey = () => `gilt${mirror}${body.trim}`; return m;
}
const shade = (b: Broken, body: Body, cut: boolean) => { const m = new MeshDepthMaterial(); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, b, body.uniforms); s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${VHEAD}`).replace("#include <begin_vertex>", `vec3 transformed=(uM[int(aS+.5)]*vec4(position,1.)).xyz; vP=position; vO=normal; vS=aS; vG=aG; vR=mat3(1.);`); s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${FHEAD}${body.head}`).replace("#include <clipping_planes_fragment>", cut ? body.trim : `${NEAREST} if(i1!=int(vS+.5)) discard;`); }; m.customProgramCacheKey = () => `shade${cut}${body.trim}`; return m; };

export interface Mended { root: Group; width: number; b: Broken; /** 1 is broken and apart, 0 is whole. `t` drifts the loose pieces a little. */ set(apart: number, gold: number, t: number): void }
/** Puts the pieces on stage: the thing itself and its faint reflection in the floor. */
export function stage(shell: BufferGeometry, faces: BufferGeometry, b: Broken, body: Body, sites: Site[], width: number, seed: number, o: { spread: number; turn: number; rise: number; middle: number; /** Keep pivots within this circle. */ round?: number }): Mended {
  const root = new Group(), rnd = random(seed * 7 + 3), Q = new Quaternion(), M = new Matrix4(), T = new Matrix4(), v = new Vector3(), one = new Vector3(1, 1, 1);
  for (const mirror of [false, true]) { const g = new Group(); if (mirror) g.scale.y = -1; for (const [geo, make, cut] of [[shell, glaze, false], [faces, gilt, true]] as const) { const m = new Mesh<BufferGeometry, Material>(geo, make(b, body, mirror)); m.frustumCulled = false; if (mirror) m.renderOrder = -5; else { m.castShadow = true; m.customDepthMaterial = shade(b, body, cut); } g.add(m); } root.add(g); }
  const home = sites.map((s) => { const [x, y] = unbend(s.p.x, s.p.y, seed); const r = Math.hypot(x, y), m = o.round && r > o.round ? o.round / r : 1; return new Vector3(x * m, y * m, 0); }), far = Math.max(...home.map((h) => Math.abs(h.x)));
  const way = home.map((h) => { const out = new Vector3(h.x / Math.max(1, width / 2), (h.y - o.middle) * 1.1, 0); return { move: new Vector3(out.x * 0.55 + (rnd() - 0.5) * 0.3, Math.max(0.05, o.rise + out.y * 0.42 + (rnd() - 0.5) * 0.16), (rnd() - 0.3) * 0.85).multiplyScalar(o.spread), axis: new Vector3(rnd() - 0.5, rnd() - 0.5, (rnd() - 0.5) * 0.7).normalize(), turn: (0.55 + rnd() * 0.45) * o.turn * (rnd() > 0.5 ? 1 : -1), late: 0.34 * (Math.abs(h.x) / (far || 1)) * 0.6 + rnd() * 0.14, ph: rnd() * 6.28 }; });
  return { root, width, b, set(apart, gold, t) {
    const k = 1 - apart; b.uGold.value = gold; way.forEach((w, i) => { const a = 1 - ramp(k, w.late, w.late + 0.66), life = Math.min(1, a * 2) * 0.012; Q.setFromAxisAngle(w.axis, w.turn * a + Math.sin(t * 0.5 + w.ph) * life * 2); v.copy(w.move).multiplyScalar(a); v.y += Math.sin(t * 0.6 + w.ph) * life; M.compose(v.add(home[i]), Q, one); T.makeTranslation(-home[i].x, -home[i].y, 0); b.uM.value[i].multiplyMatrices(M, T); });
  } };
}

/** Where a letter breaks: the middles of its pieces, from the left foot of the letter. */
export type Break = [number, number, number][];
/** A word in glazed porcelain, broken letter by letter. */
export function mended(text: string, breaks: Break[], seed: number, cell: number): Mended {
  const map = depthMap(text), sites: Site[] = [], parts: { geometry: BufferGeometry; g: number }[] = [], reach: [number, number][] = []; let at = -map.sum / 2;
  const solid = (x: number, y: number, z: number) => { const s = map.at(x, y), a = BEVEL - s, b = Math.abs(z) - full(s) + BEVEL; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - BEVEL; };
  [...text].forEach((_, g) => {
    const w = map.all[g].w / CAP, H = DEPTH / 2 + cell * 2, geometry = sculpt(solid, [at, -0.06, -H], [at + w, 1.06, H], cell), P = geometry.getAttribute("position"), N = geometry.getAttribute("normal"), e = 0.016, v = new Vector3();
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); v.set(solid(x + e, y, z) - solid(x - e, y, z), solid(x, y + e, z) - solid(x, y - e, z), solid(x, y, z + e) - solid(x, y, z - e)).normalize(); N.setXYZ(i, v.x, v.y, v.z); } // softer than the mesh itself, so reflections run smoothly
    parts.push({ geometry, g }); reach.push([at, at + w]); sites.push(...breaks[g].map(([x, y, z]) => ({ p: new Vector3(at + x, y, z), g })));
    at += w;
  });
  const b = broken(sites, seed, new Vector2(-map.sum / 2, map.sum / 2));
  const body: Body = { uniforms: { uIn: { value: map.map }, uMin: { value: map.min }, uSize: { value: map.size } }, head: `uniform sampler2D uIn; uniform vec2 uMin,uSize; float deep(vec2 p){ return texture2D(uIn,(p-uMin)/uSize).r; }`,
    normal: `rim=deep(vP.xy); on=normalize(vO);`, trim: `float dp=deep(vP.xy), hf=${f(DEPTH / 2)}-${f(DOME)}*pow(1.-clamp(dp/.115,0.,1.),2.); vec2 ab=vec2(${f(BEVEL)}-dp,abs(vP.z)-hf+${f(BEVEL)}); if(length(max(ab,0.))+min(max(ab.x,ab.y),0.)>${f(BEVEL)}-.0015) discard;` };
  return stage(deal(parts, sites, seed), cuts(sites, seed, 1.1, (x, y, g) => x > reach[g][0] && x < reach[g][1] && map.at(x, y) > -0.02, (x, y) => { const h = full(map.at(x, y)); return [-h, h]; }), b, body, sites, map.sum - 24 / CAP, seed, { spread: 0.62, turn: 0.5, rise: 0.34, middle: 0.5 });
}
