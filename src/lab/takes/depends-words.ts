import { DataTexture, FloatType, HalfFloatType, LinearFilter, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, Vector2, WebGLRenderTarget, type WebGLRenderer } from "three";
import glyphs from "./glyphs.json";
import her from "./depends-outline.json";

/** Every shape the sculpture can show, as a picture of distances: at each point, how far it is to the edge. Capitals are 1 tall and centred on 0. */
export const WORDS = ["$65M", "13", "93%", "AI"];
/** Half the size of each distance picture, and how wide her portrait is (it is 1 tall). */
export const FIELD = [2.9, 0.82], BUST = 0.8133, BUSTFIELD = 0.62;
const CAP = 686, GAP = 44, set = glyphs as Record<string, { w: number; d: string }>;

type Loop = number[][];
/** An outline as closed loops of points, curves cut into short straight pieces. */
function loops(d: string, x: number): Loop[] {
  const out: Loop[] = []; let p: Loop = [], cx = 0, cy = 0; const put = (a: number, b: number) => { cx = a; cy = b; p.push([(a + x) / CAP, b / CAP - 0.5]); };
  for (const [, c, args] of d.matchAll(/([MLHVQCZ])([^MLHVQCZ]*)/g)) {
    const n = (args.match(/-?\d+/g) ?? []).map(Number);
    if (c === "M") { if (p.length) out.push(p); p = []; } if (c === "M" || c === "L") for (let i = 0; i < n.length; i += 2) put(n[i], n[i + 1]);
    else if (c === "H") put(n[n.length - 1], cy); else if (c === "V") put(cx, n[n.length - 1]);
    else if (c === "Q") for (let i = 0; i < n.length; i += 4) { const [a, b, e, f] = n.slice(i, i + 4), x0 = cx, y0 = cy, many = Math.max(3, Math.min(16, Math.round(Math.hypot(e - x0, f - y0) / 11))); for (let k = 1; k <= many; k++) { const u = k / many, v = 1 - u; put(v * v * x0 + 2 * v * u * a + u * u * e, v * v * y0 + 2 * v * u * b + u * u * f); } }
  }
  if (p.length) out.push(p); return out.map((l) => l.filter(([a, b], i) => { const [e, f] = l[(i + 1) % l.length]; return Math.hypot(a - e, b - f) > 1e-5; }));
}
const area = (l: Loop) => l.reduce((s, [a, b], i) => { const [c, d] = l[(i + 1) % l.length]; return s + a * d - c * b; }, 0);
export const spans: number[][][] = [], wide: number[] = [];
/** Straight pieces, grouped: each group is one outer line with its holes, and ends with a flag. */
function pieces() {
  const out: number[] = []; 
  WORDS.forEach((w, channel) => {
    const all = [...w].map((c) => set[c]), total = all.reduce((s, g) => s + g.w, 0) + GAP * (all.length - 1); let x = -total / 2; const at: number[][] = [];
    for (const g of all) {
      const ls = loops(g.d, x), big = ls.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a)), way = Math.sign(area(big)), outer = ls.filter((l) => Math.sign(area(l)) === way), holes = ls.filter((l) => Math.sign(area(l)) !== way), xs = ls.flat().map((p) => p[0]); at.push([Math.min(...xs), Math.max(...xs)]);
      const around = (o: Loop, [a, b]: number[]) => o.reduce((n, [c, d], i) => { const [e, f] = o[(i + 1) % o.length]; return n !== (d > b !== f > b && a < ((e - c) * (b - d)) / (f - d) + c); }, false);
      for (const o of outer) { const group = [o, ...holes.filter((h) => around(o, h[0]))]; group.forEach((l, gi) => l.forEach((p, i) => { const q = l[(i + 1) % l.length]; out.push(p[0], p[1], q[0], q[1], channel, gi === group.length - 1 && i === l.length - 1 ? 1 : 0, 0, 0); })); }
      x += g.w + GAP;
    }
    spans.push(at); wide.push(Math.max(-at[0][0], at[at.length - 1][1]));
  });
  return out;
}
const DRAW = /* glsl */ `precision highp float; precision highp int; uniform highp sampler2D uSeg; uniform int uN; uniform vec2 uHalf; uniform float uCrop; varying vec2 vU;
vec4 at(int i){ return texelFetch(uSeg,ivec2(i%512,i/512),0); }
void main(){ vec2 p=(vU*2.-1.)*uHalf; vec4 o=vec4(9.); float best=81.; int wind=0;
  for(int i=0;i<uN;i++){ vec4 s=at(i*2), m=at(i*2+1); vec2 e=s.zw-s.xy, w=p-s.xy, q=w-e*clamp(dot(w,e)/dot(e,e),0.,1.); best=min(best,dot(q,q)); float side=e.x*w.y-e.y*w.x;
    if(s.y<=p.y){ if(s.w>p.y&&side>0.) wind++; } else if(s.w<=p.y&&side<0.) wind--;
    if(m.y>.5){ float d=sqrt(best)*(wind!=0?-1.:1.); int c=int(m.x+.5); if(c==0) o.x=min(o.x,d); else if(c==1) o.y=min(o.y,d); else if(c==2) o.z=min(o.z,d); else o.w=min(o.w,d); best=81.; wind=0; } }
  if(uCrop>0.){ vec2 b=abs(p)-vec2(uCrop,.5); o.x=max(o.x,max(b.x,b.y)); } gl_FragColor=o; }`;
/** Measured once, on the graphics card, when the film loads. */
export function measure(renderer: WebGLRenderer, phone: boolean) {
  const quad = new Mesh(new PlaneGeometry(2, 2)), scene = new Scene(), eye = new OrthographicCamera(); quad.frustumCulled = false; scene.add(quad);
  const field = (data: number[], w: number, h: number, half: number[], crop: number) => {
    const rows = Math.ceil(data.length / 4 / 512), all = new Float32Array(rows * 512 * 4); all.set(data); const seg = new DataTexture(all, 512, rows, RGBAFormat, FloatType); seg.minFilter = seg.magFilter = NearestFilter; seg.needsUpdate = true;
    const to = new WebGLRenderTarget(w, h, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
    quad.material = new ShaderMaterial({ uniforms: { uSeg: { value: seg }, uN: { value: data.length / 8 }, uHalf: { value: new Vector2(half[0], half[1]) }, uCrop: { value: crop } }, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`, fragmentShader: DRAW, depthTest: false });
    renderer.setRenderTarget(to); renderer.render(scene, eye); renderer.setRenderTarget(null); (quad.material as ShaderMaterial).dispose(); seg.dispose(); return to.texture;
  };
  const words = field(pieces(), phone ? 1024 : 1536, phone ? 290 : 434, FIELD, 0);
  const line: number[] = []; for (let i = 0; i < her.length; i += 2) { const j = (i + 2) % her.length; line.push(her[i] / 1000, her[i + 1] / 1000, her[j] / 1000, her[j + 1] / 1000, 0, i === her.length - 2 ? 1 : 0, 0, 0); }
  const bust = field(line, 420, 420, [BUSTFIELD, BUSTFIELD], BUST / 2); quad.geometry.dispose(); return { words, bust };
}
