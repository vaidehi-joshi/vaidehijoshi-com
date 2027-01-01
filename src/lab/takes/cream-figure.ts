import { type BufferGeometry, CanvasTexture, Mesh, ShaderMaterial, Vector3 } from "three";
import { AIR, TAIL, uAir } from "./clouds";
import glyphs from "./glyphs.json";
import { word } from "./letters";

/** Drawn just before the real thing, so a figure that is half faded doesn't show its own insides. */
const VEIL = new ShaderMaterial({ transparent: true, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2, vertexShader: `void main(){ vec4 w=modelMatrix*vec4(position,1.); gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `void main(){ gl_FragColor=vec4(0.); }` });
/** Pale satin, seen from above: the face stays light and even, the flanks fall into violet, and the ball catches the tops. */
const SATIN = /* glsl */ `varying vec3 vN,vW; uniform float uShow,uFoot,uTall; uniform vec3 uKey; ${AIR} void main(){
  vec3 n=normalize(vN), d=normalize(vW-cameraPosition), L=normalize(uKey); float up=clamp((vW.y-uFoot)/uTall,0.,1.), face=smoothstep(.55,.95,n.z), top=smoothstep(.45,.95,n.y), key=max(dot(n,L),0.);
  vec3 front=mix(uLo,uHi*mix(.80,.68,uDawn),mix(mix(.46,.34,uDawn),1.,smoothstep(0.,.9,up))), flank=mix(uLo*1.15+uSide*.8,uLo*.5+uHi*.34,smoothstep(0.,1.,up)*.6)+uDisc*key*.42*mix(.4,1.,up);
  vec3 c=mix(flank,front,face); c=mix(c,(uHi*.55+uDisc*.36)*mix(1.,.72,uDawn),top*mix(.55,1.,up)); c+=uDisc*pow(1.-clamp(abs(dot(n,-d)),0.,1.),3.)*.22*up*(1.-face);
  // A little of the light that lies on the clouds comes back up at the feet.
  c+=(uHor*.9+uSide)*(.10+.5*max(0.,-n.y))*exp(-up*5.); c=min(c,uHi*.84+uDisc*.10); if(uShow<.004) discard; gl_FragColor=vec4(mix(haze(d),c,mix(.72,1.,uShow)),uShow);${TAIL}}`;
/** The word as a flat shape, for its shadow. One unit up is the height of a capital. */
function stencil(text: string, width: number) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 256; const x = c.getContext("2d")!, set = glyphs as Record<string, { w: number; d: string }>; x.fillStyle = "#000"; x.fillRect(0, 0, 1024, 256); x.fillStyle = "#fff";
  const cap = 1 / 686; x.setTransform((1024 / (width * 1.2)) * cap, 0, 0, (-256 / 1.6) * cap, 512, 256 * (1 - 0.3 / 1.6)); let at = -width / cap / 2 - 12; for (const l of text) { x.save(); x.translate(at, 0); x.fill(new Path2D(set[l].d)); x.restore(); at += set[l].w; }
  const t = new CanvasTexture(c); t.anisotropy = 4; return t;
}
/** One number, standing on the clouds and facing us. Capitals are 1 tall before scaling. */
export function statue(text: string, uKey: { value: Vector3 }) {
  const { geometry, width } = word(text, { depth: 0.2, bevel: 0.014, round: 5 }), u = { uShow: { value: 0 }, uFoot: { value: 0 }, uTall: { value: 10 }, uKey };
  const root = new Mesh<BufferGeometry, ShaderMaterial>(geometry, new ShaderMaterial({ uniforms: { ...uAir, ...u }, transparent: true, vertexShader: `varying vec3 vN,vW; void main(){ vN=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: SATIN })); root.renderOrder = -1;
  const veil = new Mesh(geometry, VEIL); veil.renderOrder = -2; root.add(veil);
  return { root, width, shape: stencil(text, width), /** Feet at x, y, z, this tall. show: 0 is gone. */ put(x: number, y: number, z: number, tall: number, show: number) { root.visible = show > 0.004; root.position.set(x, y, z); root.scale.setScalar(tall); u.uFoot.value = y; u.uTall.value = tall; u.uShow.value = show; }, show: () => u.uShow.value };
}
export type Statue = ReturnType<typeof statue>;
