import { AdditiveBlending, type Blending, CatmullRomCurve3, CircleGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, NormalBlending, PlaneGeometry, ShaderMaterial, SRGBColorSpace, TubeGeometry, Vector3, Vector4, NoColorSpace, type Texture } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import chartUrl from "../../assets/me/frame-chart.webp?url";
import cumminsUrl from "../../assets/me/frame-cummins.webp?url";
import medal1Url from "../../assets/me/frame-medal1.webp?url";
import medal2Url from "../../assets/me/frame-medal2.webp?url";
import platesUrl from "../../assets/me/frame-plates.webp?url";
import sanjoseUrl from "../../assets/me/frame-sanjose.webp?url";
import { BOX, canvas, CRISP, moulding, RIM, STRIP, type makeHall } from "./frame-hall";
import type { Kit } from "./kit";

/** The wall about her: a portrait, two school posters, an eye chart of skills and two medals in a box. Nothing else hangs here. */
const TAIL = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`, VERT = `varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
/** Behind glass: the same light, and a faint reflection that slides across as you walk. */
const glass = (map: Texture) => new ShaderMaterial({ uniforms: { map: { value: map }, uOn: { value: 1 } }, vertexShader: VERT, fragmentShader: `uniform sampler2D map; uniform float uOn; varying vec2 vU; varying vec3 vW; ${CRISP} void main(){
  vec3 c=crisp(map,vU), r=normalize(vW-cameraPosition); float l=.66+.22*smoothstep(-.1,1.05,vU.y)-.16*dot(vU-.5,vU-.5); vec2 e=min(vU,1.-vU); l*=.74+.26*smoothstep(0.,.02,e.x)*smoothstep(0.,.022,1.-vU.y);
  float s=r.x*1.25+r.y*.55, band=smoothstep(.02,.05,s)*smoothstep(.20,.16,s)+.55*smoothstep(.225,.24,s)*smoothstep(.275,.262,s); gl_FragColor=vec4(c*l*mix(vec3(.28,.28,.42),vec3(1.,.965,.92),uOn)+vec3(.30,.32,.46)*band*.065*(.4+.6*vU.y)*uOn,1.);${TAIL}}` });
/** Plum velvet at the bottom of the box. uMedals: where each medal lies, and how big; uSize: the box itself. */
const velvet = () => new ShaderMaterial({ uniforms: { uOn: { value: 1 }, uSize: { value: new Vector4(1, 1, 0, 0) }, uMedals: { value: [new Vector4(), new Vector4()] }, uPlates: { value: [new Vector4(), new Vector4()] } }, vertexShader: VERT, fragmentShader: `uniform float uOn; uniform vec4 uSize,uMedals[2],uPlates[2]; varying vec2 vU; varying vec3 vW;
  float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  void main(){ vec2 p=(vU-.5)*uSize.xy, e=uSize.xy*.5-abs(p); float nap=n(p*9.)*.6+n(p*23.+4.)*.4, pile=h(floor(p*900.));
  float top=uSize.y*.5-p.y, l=(.62+.55*nap)*mix(.9,1.1,pile); l*=mix(.20,1.,smoothstep(.0,.15,top))*mix(.45,1.,smoothstep(.0,.07,e.x))*mix(.6,1.,smoothstep(0.,.05,uSize.y-top));
  for(int i=0;i<2;i++){ vec2 q=p-uMedals[i].xy-vec2(.012,-.035); l*=mix(.10,1.,smoothstep(-.02,.07,length(q)-uMedals[i].z)); vec2 b=max(abs(p-uPlates[i].xy-vec2(.006,-.014))-uPlates[i].zw,0.); l*=mix(.25,1.,smoothstep(0.,.035,length(b))); }
  vec3 c=mix(vec3(.010,.003,.022),vec3(.088,.018,.108),clamp(l,0.,1.2)); gl_FragColor=vec4(c*mix(vec3(.30,.32,.50),vec3(1.,.93,.90),uOn),1.);${TAIL}}` });
/** Struck gold. The picture holds the slopes of the relief; the light in it moves as you do. */
const struck = (map: Texture) => new ShaderMaterial({ uniforms: { map: { value: map }, uOn: { value: 1 }, /** A slow glint: where it is, from -2 to 2. */ uGlint: { value: -2 } }, vertexShader: VERT, fragmentShader: `uniform sampler2D map; uniform float uOn,uGlint; varying vec2 vU; varying vec3 vW; void main(){
  vec3 t=texture2D(map,vU).rgb; vec2 q=vU*2.-1.; vec3 n=normalize(vec3((t.rg-.502)*2.1+q*.05,.62)), v=normalize(cameraPosition-vW), r=reflect(-v,n), l=normalize(vec3(.05,2.6,2.1));
  float up=smoothstep(-.75,.85,r.y), box=smoothstep(.70,.97,dot(r,l)), s=r.x*1.9+r.y*.5-.10, strip=exp(-s*s*16.), s2=s+.62, strip2=exp(-s2*s2*40.);
  vec3 c=mix(vec3(.085,.026,.006),vec3(.92,.52,.125),up*up*.55+up*.45); c+=vec3(1.05,.72,.28)*box*.95+vec3(1.,.74,.34)*(strip*.55+strip2*.25); c*=.58+.60*smoothstep(.25,.75,t.b); c*=mix(1.,.72,smoothstep(.97,1.,length(q)));
  float g=dot(q,vec2(.86,.38))+n.x*.5-uGlint, h=g+.46; c+=vec3(1.,.80,.46)*(exp(-g*g*16.)*.62+exp(-h*h*80.)*.26)*(.45+.55*up);
  gl_FragColor=vec4(min(c,vec3(1.22,.96,.62))*mix(vec3(.24,.26,.42),vec3(1.),uOn),1.);${TAIL}}` });
/** Engraved brass. Both plates share one picture; `side` picks the half. */
const brass = (map: Texture, side: number) => new ShaderMaterial({ uniforms: { map: { value: map }, uOn: { value: 1 } }, vertexShader: VERT, fragmentShader: `uniform sampler2D map; uniform float uOn; varying vec2 vU; varying vec3 vW; ${CRISP} void main(){
  vec3 c=crisp(map,vec2(vU.x*.5+${side.toFixed(1)}*.5,vU.y)); float s=(vW.x-cameraPosition.x)*.34+vU.y*.16-.05; vec2 e=min(vU,1.-vU)*vec2(1.5,1.); c*=.70+.16*vU.y+.26*exp(-s*s*26.); c=mix(c*1.25,c,smoothstep(0.,.03,min(e.x,e.y))); gl_FragColor=vec4(c*mix(vec3(.26,.27,.42),vec3(1.,.97,.93),uOn),1.);${TAIL}}` });

/** What hangs where, in pixels of the finished picture: x and y of the middle, width, height. */
export interface Plan { portrait: number[]; cummins: number[]; sanjose: number[]; chart: number[]; box: number[]; /** Centres and radius of the medals, centres and width of the plates, all from the middle of the box. */ medals: number[][]; plates: number[][]; rim: number }

export function makeSalon(kit: Kit, hall: ReturnType<typeof makeHall>, portrait: { at(x: number, y: number, w: number, h: number, k?: number): void; material: ShaderMaterial; root: Group }) {
  const load = (u: string, plain = false) => { const t = kit.picture(u); t.colorSpace = plain ? NoColorSpace : SRGBColorSpace; return t; };
  const lacquer = new MeshStandardMaterial({ color: "#0b0912", metalness: 0.35, roughness: 0.28, envMapIntensity: 1.5 }), walnut = new MeshStandardMaterial({ color: "#2b130d", metalness: 0.15, roughness: 0.42, envMapIntensity: 1.1 });
  const posters = [load(cumminsUrl), load(sanjoseUrl)].map((t) => canvas(t, true)), chart = glass(load(chartUrl)), lining = velvet(), gold = [load(medal1Url, true), load(medal2Url, true)].map(struck), plateMap = load(platesUrl), plates = [0, 1].map((i) => brass(plateMap, i));
  const piece = (m: ShaderMaterial, z: number, rims: [MeshStandardMaterial, number[][] | undefined, number, number][]) => { const root = new Group(), face = new Mesh(new PlaneGeometry(1, 1), m); face.position.z = z; root.add(face); const edges = rims.map(([mat]) => { const r = new Mesh(moulding(1, 1), mat); r.castShadow = r.receiveShadow = true; root.add(r); return r; }); hall.scene.add(root);
    return { root, at(x: number, y: number, w: number, h: number) { root.position.set(x, y, 0); face.scale.set(w, h, 1); edges.forEach((r, i) => { const [, p, k, inset] = rims[i]; r.geometry.dispose(); r.geometry = moulding(w - inset * 2, h - inset * 2, p, k); }); } }; };
  const SLIM = 0.62, schools = posters.map((m) => piece(m, 0.018, [[hall.gilt, undefined, SLIM, 0]])), eyes = piece(chart, 0.02, [[lacquer, STRIP, 1, 0]]), box = piece(lining, 0.012, [[walnut, BOX, 1, 0]]);
  // A thin line of gold where the wood meets the velvet.
  const slip = new Mesh(moulding(1, 1), hall.gilt); slip.position.z = 0.01; box.root.add(slip);
  const coins = gold.map((m) => { const g = new Group(), face = new Mesh(new CircleGeometry(1, 72), m), edge = new Mesh(new CylinderGeometry(1, 1, 1, 72, 1, true).rotateX(Math.PI / 2), hall.gilt); face.position.z = 0.046; edge.scale.z = 0.03; edge.position.z = 0.031; g.add(face, edge); box.root.add(g); return { g, face, edge }; });
  const tags = plates.map((m) => { const p = new Mesh(new PlaneGeometry(1, 1), m); p.position.z = 0.03; box.root.add(p); return p; });
  // The little brass lamp over her portrait.
  const arm = (x: number) => new TubeGeometry(new CatmullRomCurve3([new Vector3(x, 0, 0.05), new Vector3(x, 0.1, 0.05), new Vector3(x, 0.17, 0.1), new Vector3(x, 0.165, 0.22)]), 24, 0.0095, 10), shadeGeo = new CylinderGeometry(0.03, 0.03, 1, 20, 1, false, 0, Math.PI * 2).rotateZ(Math.PI / 2);
  const lamp = new Group(), shade = new Mesh(shadeGeo, hall.gilt), arms = new Mesh(mergeGeometries([arm(-0.2), arm(0.2)])!, hall.gilt), tube = new Mesh(new CylinderGeometry(0.02, 0.02, 1, 12).rotateZ(Math.PI / 2), new MeshBasicMaterial({ color: "#ffdba0" })); shade.position.set(0, 0.16, 0.235); tube.position.set(0, 0.141, 0.24); shade.castShadow = arms.castShadow = true; lamp.add(shade, arms, tube);
  // Its light: a warm breath on the plaster behind it, and on the varnish below.
  // Added light would turn pink on blue plaster, so there it is laid over instead and keeps the colour of a lamp.
  const light = (blending: Blending, out: string) => new ShaderMaterial({ transparent: true, depthWrite: false, blending, uniforms: { uOn: { value: 1 } }, vertexShader: VERT, fragmentShader: `uniform float uOn; varying vec2 vU; varying vec3 vW; void main(){ vec2 p=(vU-vec2(.5,.62))*vec2(2.,2.); float x=max(0.,abs(p.x)-.22), d=length(vec2(x*1.45,p.y*(p.y>0.?3.1:1.)))*1.15, a=exp(-d*d*5.)*smoothstep(1.,.6,max(abs(p.x),abs(p.y*.8))); gl_FragColor=${out};${TAIL}}` }), warm = light(AdditiveBlending, "vec4(vec3(1.,.57,.2)*a*.15*uOn,1.)"), glow = light(NormalBlending, "vec4(.44,.235,.085,a*.55*uOn)"), breath = new Mesh(new PlaneGeometry(1, 1), glow); breath.position.set(0, 0.02, 0.008); const wash = new Mesh(breath.geometry, warm); wash.position.set(0, -0.06, 0.03); lamp.add(breath, wash); portrait.root.add(lamp);
  // And where it catches the inner lip of the frame, most at the top, least at the bottom.
  const lip = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uOn: { value: 1 }, /** The picture, and how far this reaches past it. */ uSize: { value: new Vector4(1, 1, 0.06, 0) } }, vertexShader: VERT, fragmentShader: `uniform float uOn; uniform vec4 uSize; varying vec2 vU; varying vec3 vW; void main(){ vec2 half_=uSize.xy*.5, p=(vU-.5)*(uSize.xy+2.*uSize.z), d=abs(p)-half_; float s=max(d.x,d.y), up=smoothstep(-half_.y,half_.y,p.y), a=s>0.?exp(-s*70.)*smoothstep(uSize.z,uSize.z*.5,s):exp(s*20.)*.42+exp(s*75.)*.5; gl_FragColor=vec4(vec3(1.,.55,.19)*a*mix(.04,.22,up*up)*uOn,1.);${TAIL}}` }), halo = new Mesh(new PlaneGeometry(1, 1), lip); halo.position.z = 0.1; portrait.root.add(halo);
  return {
    /** What each light falls on. */ lit: { schools: posters, chart: [chart], medals: [lining, ...gold, ...plates], her: [portrait.material, warm, glow, lip] }, /** Let the light run over the medals: 0 before, 1 after. */ glint(k: number) { gold.forEach((m, i) => (m.uniforms.uGlint.value = -1.9 + k * 4.4 - i * 0.6)); }, ratio: { slim: RIM * SLIM, strip: 0.056, deep: RIM },
    /** Hang everything. u: metres per pixel; ox, oy: where pixel (0, 0) is on the wall. */
    hang(p: Plan, u: number, ox: number, oy: number) {
      const X = (v: number) => ox + v * u, Y = (v: number) => oy - v * u, put = (o: { at(x: number, y: number, w: number, h: number): void }, [x, y, w, h]: number[]) => o.at(X(x), Y(y), w * u, h * u);
      portrait.at(X(p.portrait[0]), Y(p.portrait[1]), p.portrait[2] * u, p.portrait[3] * u, p.rim); const span = p.portrait[2] * u * 0.46; lamp.position.set(0, (p.portrait[3] * u) / 2 + RIM * p.rim * 0.5, 0); lip.uniforms.uSize.value.set(p.portrait[2] * u, p.portrait[3] * u, 0.06, 0); halo.scale.set(p.portrait[2] * u + 0.12, p.portrait[3] * u + 0.12, 1); shade.scale.x = span; tube.scale.x = span * 0.94; breath.scale.set(span * 2.5, span * 1.3, 1); wash.scale.copy(breath.scale);
      put(schools[0], p.cummins); put(schools[1], p.sanjose); put(eyes, p.chart); put(box, p.box); slip.geometry.dispose(); slip.geometry = moulding(p.box[2] * u - 0.03, p.box[3] * u - 0.03, undefined, 0.16); lining.uniforms.uSize.value.set(p.box[2] * u, p.box[3] * u, 0, 0);
      coins.forEach(({ g, face, edge }, i) => { const [x, y, r] = p.medals[i]; g.position.set(x * u, -y * u, 0); face.scale.setScalar(r * u); edge.scale.set(r * u, r * u, 0.03); lining.uniforms.uMedals.value[i].set(x * u, -y * u, r * u, 0); }); tags.forEach((t, i) => { const [x, y, w] = p.plates[i]; t.position.set(x * u, -y * u, 0.03); t.scale.set(w * u, (w * u * 80) / 118, 1); lining.uniforms.uPlates.value[i].set(x * u, -y * u, (w * u) / 2, (w * u * 40) / 118); });
    },
  };
}
