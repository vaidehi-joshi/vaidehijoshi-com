import { BackSide, BufferAttribute, BufferGeometry, DataTexture, DoubleSide, FrontSide, Group, HalfFloatType, LinearFilter, Matrix4, Mesh, MeshDepthMaterial, MeshPhysicalMaterial, Quaternion, RedFormat, Vector2, Vector3, type Material, type Texture, type WebGLProgramParametersWithUniforms } from "three";
import { ramp } from "./kit";
import { BEND, BEVEL, DEPTH, DOME, random, unbend, type Carved, type Mold, type Site } from "./porcelain-carve";

/** Letters in a few solid pieces. The broken faces are gilded; pressed together, they leave a raised gold seam. */
const MAX = 16, f = (n: number) => n.toFixed(4);

/** What the pieces share: where the cracks are, where each piece is, how much gold shows. */
export interface Broken { uSites: { value: Vector3[] }; uGrp: { value: number[] }; uN: { value: number }; uSeed: { value: number }; uM: { value: Matrix4[] }; /** 0 is a hairline, 1 a finished seam; more while the gold is being pressed out. */ uGold: { value: number }; /** How hot the gold is. */ uHeat: { value: number }; /** 1 when the pieces touch: the broken faces draw back inside. */ uShut: { value: number }; /** How far below its own middle line it stands. */ uFoot: { value: number } }
export const broken = (sites: Site[], seed: number): Broken => ({ uSites: { value: [...Array(MAX)].map((_, i) => (sites[i] ? new Vector3(sites[i].p.x, sites[i].p.y, sites[i].p.z) : new Vector3(0, 0, 99))) }, uGrp: { value: [...Array(MAX)].map((_, i) => sites[i]?.g ?? -1) }, uN: { value: sites.length }, uSeed: { value: seed }, uM: { value: [...Array(MAX)].map(() => new Matrix4()) }, uGold: { value: 0 }, uHeat: { value: 0 }, uShut: { value: 0 }, uFoot: { value: 0 } });
const VHEAD = `attribute float aS,aG; uniform mat4 uM[${MAX}]; varying vec3 vP,vO; varying float vS,vG; varying mat3 vR;`, FHEAD = `uniform vec3 uSites[${MAX}]; uniform float uGrp[${MAX}]; uniform int uN; uniform float uSeed,uGold,uHeat,uShut,uFoot; varying vec3 vP,vO; varying float vS,vG; varying mat3 vR; ${BEND}
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }`;
/** `cr` is the distance to this piece's own edge, negative beyond it, and `cg` the way in from it. */
const EDGE = `vec3 bq=vec3(bend(vP.xy,uSeed),vP.z), mine=uSites[int(vS+.5)]; float no=1e6; int io=-1; for(int i=0;i<uN;i++){ if(i==int(vS+.5)||abs(uGrp[i]-vG)>.5) continue; float d=distance(bq,uSites[i]); if(d<no){ no=d; io=i; } }
  float cr=9.; vec3 cg=vec3(0.); if(io>=0){ vec3 c=uSites[io]; cr=dot((mine+c)*.5-bq,normalize(c-mine)); cg=normalize(mine-c); }`;
const VERTEX = (s: WebGLProgramParametersWithUniforms) => { s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${VHEAD}`).replace("#include <beginnormal_vertex>", `mat3 turn=mat3(uM[int(aS+.5)]); vec3 objectNormal=turn*normal; vR=normalMatrix*turn;`).replace("#include <begin_vertex>", `vec3 transformed=(uM[int(aS+.5)]*vec4(position,1.)).xyz; vP=position; vO=normal; vS=aS; vG=aG;`); };

export type Body = { uniforms: Record<string, { value: unknown }>; head: string; /** GLSL: sets `vec3 on`, the smooth normal at rest, and `float rim`, the distance to the nearest edge. */ normal: string; /** GLSL, optional: recolours `diffuseColor`. */ paint?: string; /** Keeps highlights soft, for a painted face. */ calm?: boolean; /** GLSL: sets `float tv`, how far inside the body a point on a broken face is. */ trim: string };

/** White glaze over a gilded edge. Edges fade over one pixel (as coverage) instead of being chopped off, so they stay clean. */
function glaze(b: Broken, body: Body, mirror: boolean) {
  const m = new MeshPhysicalMaterial({ color: "#fbf7f2", roughness: 0.12, ior: 1.6, transparent: mirror, side: mirror ? FrontSide : DoubleSide, shadowSide: BackSide }); m.alphaToCoverage = !mirror; m.forceSinglePass = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, b, body.uniforms); VERTEX(s);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${FHEAD}${body.head}`)
      .replace("#include <clipping_planes_fragment>", `${EDGE} float cover=${mirror ? "step(0.,cr)" : "clamp(1.+cr/clamp(fwidth(cr),1e-5,.012),0.,1.)"}; if(cover<=0.) discard;
        ${mirror ? "" : "if(!gl_FrontFacing){ gl_FragColor=vec4(vec3(.62,.34,.075)*(.35+uHeat*2.),cover); return; } /* the inside is gold too, should a pixel of it show */"}
        vec3 o0=normalize(vO); cr=abs(cr)/max(.12,length(cg-o0*dot(cg,o0))); /* as wide where the crack grazes the surface as where it cuts straight in */
        float wide=.0036+(.0052+.0065*noise(vP.xy*4.+uSeed)+.003*noise(vP.xy*17.))*uGold, px=max(fwidth(cr)*.8,.0012), seam=smoothstep(wide+px,wide-px,cr), line=seam, vein=seam*min(1.,uGold);`)
      .replace("#include <color_fragment>", `diffuseColor.a=cover; vec3 on; float rim; ${body.normal} float pool=smoothstep(.10,.0,rim); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.74,.92),pool*.20); ${body.paint ?? ""} diffuseColor.rgb*=1.-.35*smoothstep(wide*2.4+.004,wide,cr)*min(1.,uGold)*(1.-seam); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.66,.25),seam);`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor=mix(roughness+.05*noise(vP.xy*2.5+3.),.33+.08*noise(vP.xy*24.),seam);`).replace("#include <metalnessmap_fragment>", `float metalnessFactor=seam;`)
      .replace("#include <normal_fragment_begin>", `float faceDirection=1.; vec2 wv=vec2(noise(vP.xy*3.1+uSeed)-noise(vP.xy*3.1+uSeed+vec2(.35,0.)),noise(vP.xy*3.1+uSeed+9.)-noise(vP.xy*3.1+uSeed+vec2(9.,9.35))); on=normalize(on+vec3(wv*.075,0.)); vec3 lay=cg-on*dot(cg,on); float bead=clamp(cr/max(wide,.001),0.,1.); on=normalize(on+vein*lay*bead*.85); vec3 normal=normalize(vR*on); vec3 nonPerturbedNormal=normal;`)
      .replace("#include <opaque_fragment>", `${body.calm ? "{ vec3 sp=reflectedLight.directSpecular+reflectedLight.indirectSpecular; float sl=dot(sp,vec3(.33)); outgoingLight-=sp*(1.-seam)*(1.-.05/max(sl,.05)); outgoingLight*=mix(1.12,1.,seam); } /* no highlight may hide what is painted */" : ""} { float gl=dot(outgoingLight,vec3(.34,.50,.16)); outgoingLight=mix(outgoingLight,gl*vec3(1.42,.88,.38),seam*.75); } outgoingLight+=vec3(1.,.46,.10)*(line*.08+(line*1.7+smoothstep(.10,0.,cr)*.16)*uHeat); outgoingLight=min(outgoingLight,vec3(${body.calm ? ".92" : "2.6"})+seam*3.);\n#include <opaque_fragment>
        ${mirror ? `gl_FragColor.a=.13*exp(-max(0.,vP.y+uFoot)*6.);` : ""}`);
  };
  m.customProgramCacheKey = () => `glaze${mirror}${body.normal}${body.paint ?? ""}`; return m;
}
/** Burnished gold leaf on the broken faces: it mirrors the studio lights, and rolls over a little at its edge. */
function gilt(b: Broken, body: Body, mirror: boolean, env: Texture) {
  const m = new MeshPhysicalMaterial({ color: "#ffc25e", metalness: 1, roughness: 0.2, envMap: env, envMapIntensity: 0.5, transparent: mirror }); m.alphaToCoverage = !mirror;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, b, body.uniforms); VERTEX(s);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${FHEAD}${body.head}`).replace("#include <clipping_planes_fragment>", `vec3 bq=vec3(bend(vP.xy,uSeed),vP.z); float own=distance(bq,uSites[int(vS+.5)]); for(int i=0;i<uN;i++){ if(abs(uGrp[i]-vG)<.5&&distance(bq,uSites[i])<own-.004) discard; } ${body.trim} tv-=.012*uShut; float cover=${mirror ? "step(0.,tv)" : "clamp(.5+tv/clamp(fwidth(tv),1e-5,.008),0.,1.)"}; if(cover<=0.) discard;`)
      .replace("#include <color_fragment>", `diffuseColor.a=cover;`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor=.15+.13*noise(vP.xz*5.+vP.y*4.);`)
      .replace("#include <normal_fragment_maps>", `{ vec3 lp=vP*5.2+uSeed; vec3 gw=vec3(noise(lp.yz),noise(lp.xz+4.),noise(lp.xy+8.))-.5, fine=vec3(noise(lp.yz*7.),noise(lp.xz*7.+4.),noise(lp.xy*7.+8.))-.5; normal=normalize(normal+vR*(gw*.62+fine*.045));
          vec3 ex=dFdx(-vViewPosition), ey=dFdy(-vViewPosition), r1=cross(ey,normal), r2=cross(normal,ex); float det=dot(ex,r1); vec3 into=sign(det)*(dFdx(tv)*r1+dFdy(tv)*r2)/max(abs(det),1e-9); normal=normalize(normal-clamp(into,-1.5,1.5)*.75*smoothstep(.026,.0,tv)); }`)
      .replace("#include <opaque_fragment>", `{ float gl=dot(outgoingLight,vec3(.40,.48,.12)); gl=gl/(1.+gl*.42); vec3 leaf=gl*mix(vec3(1.60,.78,.20),vec3(1.34,.94,.44),smoothstep(.2,1.4,gl)); outgoingLight=leaf+vec3(.050,.022,.005)+vec3(1.,.50,.14)*uHeat*1.5; }\n#include <opaque_fragment>${mirror ? `\ngl_FragColor.a=.10*exp(-max(0.,vP.y+uFoot)*6.);` : ""}`);
  };
  m.customProgramCacheKey = () => `gilt${mirror}${body.trim}`; return m;
}
const shade = (b: Broken, body: Body, cut: boolean) => { const m = new MeshDepthMaterial(); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, b, body.uniforms); s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${VHEAD}`).replace("#include <begin_vertex>", `vec3 transformed=(uM[int(aS+.5)]*vec4(position,1.)).xyz; vP=position; vO=normal; vS=aS; vG=aG; vR=mat3(1.);`); s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${FHEAD}${body.head}`).replace("#include <clipping_planes_fragment>", cut ? `${body.trim} if(tv<0.) discard;` : `${EDGE} if(cr<0.) discard;`); }; m.customProgramCacheKey = () => `shade${cut}${body.trim}`; return m; };

const solid = (m: Mold) => { const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(m.pos, 3)); g.setAttribute("normal", new BufferAttribute(m.nor, 3)); g.setAttribute("aS", new BufferAttribute(m.own, 1)); g.setAttribute("aG", new BufferAttribute(m.grp, 1)); if (m.idx) g.setIndex(new BufferAttribute(m.idx, 1)); return g; };

/** The gap, as a share of the way, at which the pieces wait for each other before they press home together. */
const WAIT = 0.075, MEET = 0.84;
export interface Mended { root: Group; b: Broken; /** 1 is broken and apart, 0 is whole. `t` drifts the loose pieces a little. */ set(apart: number, t: number): void }
/** Puts the pieces on stage: the thing itself and its faint reflection in the floor. */
export function stage(shell: Mold, faces: Mold, b: Broken, body: Body, sites: Site[], width: number, seed: number, env: Texture, o: { spread: number; turn: number; rise: number; middle: number; /** Keep pivots within this circle. */ round?: number }): Mended {
  const root = new Group(), rnd = random(seed * 7 + 3), Q = new Quaternion(), M = new Matrix4(), T = new Matrix4(), v = new Vector3(), one = new Vector3(1, 1, 1), skin = solid(shell), cut = solid(faces);
  for (const mirror of [false, true]) { const g = new Group(); if (mirror) g.scale.y = -1; for (const [geo, mat, depth] of [[skin, glaze(b, body, mirror), false], [cut, gilt(b, body, mirror, env), true]] as const) { const m = new Mesh<BufferGeometry, Material>(geo, mat); m.frustumCulled = false; if (mirror) m.renderOrder = -5; else { m.castShadow = true; m.customDepthMaterial = shade(b, body, depth); } g.add(m); } root.add(g); }
  const home = sites.map((s) => { const [x, y] = unbend(s.p.x, s.p.y, seed); const r = Math.hypot(x, y), m = o.round && r > o.round ? o.round / r : 1; return new Vector3(x * m, y * m, 0); }), far = Math.max(...home.map((h) => Math.abs(h.x)));
  const way = home.map((h) => { const out = new Vector3(h.x / Math.max(1, width / 2), (h.y - o.middle) * 1.1, 0); return { move: new Vector3(out.x * 0.55 + (rnd() - 0.5) * 0.3, Math.max(0.05, o.rise + out.y * 0.42 + (rnd() - 0.5) * 0.16), (rnd() - 0.3) * 0.85).multiplyScalar(o.spread), axis: new Vector3(rnd() - 0.5, rnd() - 0.5, (rnd() - 0.5) * 0.7).normalize(), turn: (0.55 + rnd() * 0.45) * o.turn * (rnd() > 0.5 ? 1 : -1), late: 0.2 * (Math.abs(h.x) / (far || 1)) * 0.6 + rnd() * 0.08, ph: rnd() * 6.28 }; });
  return { root, b, set(apart, t) {
    // They glide in one after the other, stop a hair apart, then all press home in the same moment.
    const k = 1 - apart, press = Math.max(0, (k - MEET) / (1 - MEET)), gap = WAIT * (1 - press * press);
    b.uShut.value = press; way.forEach((w, i) => { const a = gap + (1 - WAIT) * (1 - ramp(k, w.late, w.late + 0.62)), life = Math.min(1, a * 2) * 0.012; Q.setFromAxisAngle(w.axis, w.turn * a + Math.sin(t * 0.5 + w.ph) * life * 2); v.copy(w.move).multiplyScalar(a); v.y += Math.sin(t * 0.6 + w.ph) * life; M.compose(v.add(home[i]), Q, one); T.makeTranslation(-home[i].x, -home[i].y, 0); b.uM.value[i].multiplyMatrices(M, T); });
  } };
}

/** A carved word, in glazed porcelain. */
export function mended({ shell, faces, sites, map }: Carved, seed: number, width: number, env: Texture): Mended {
  const t = new DataTexture(map.half, map.w, map.h, RedFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true;
  const body: Body = { uniforms: { uIn: { value: t }, uMin: { value: new Vector2(map.min.x, map.min.y) }, uSize: { value: new Vector2(map.w / map.px, map.h / map.px) } }, head: `uniform sampler2D uIn; uniform vec2 uMin,uSize; float deep(vec2 p){ return texture2D(uIn,(p-uMin)/uSize).r; }`,
    normal: `rim=deep(vP.xy); on=normalize(vO);`, trim: `float dp=deep(vP.xy), hf=${f(DEPTH / 2)}-${f(DOME)}*pow(1.-clamp(dp/.115,0.,1.),2.); vec2 ab=vec2(${f(BEVEL)}-dp,abs(vP.z)-hf+${f(BEVEL)}); float tv=${f(BEVEL)}-length(max(ab,0.))-min(max(ab.x,ab.y),0.);` };
  return stage(shell, faces, broken(sites, seed), body, sites, width, seed, env, { spread: 0.62, turn: 0.5, rise: 0.34, middle: 0.5 });
}
