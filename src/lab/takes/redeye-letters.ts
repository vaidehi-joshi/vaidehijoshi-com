import { CanvasTexture, Group, Mesh, ShaderMaterial, type BufferGeometry } from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { AIR, TAIL, TOP, uAir } from "./clouds";
import glyphs from "./glyphs.json";
import { word } from "./letters";

const set = glyphs as Record<string, { w: number; d: string }>, CAP = 686;
/** Drawn just before the real thing, so a figure still coming out of the haze doesn't show its own insides. */
const VEIL = new ShaderMaterial({ transparent: true, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2, vertexShader: `void main(){ vec4 w=modelMatrix*vec4(position,1.); gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `void main(){ gl_FragColor=vec4(0.); }` });
/** Pale satin with the moon behind it. From afar the faces are pale; close by they fall into their own shade, and the light runs along the sides instead. */
const SATIN = /* glsl */ `varying vec3 vN,vW,vP; uniform float uShow,uFoot,uTall,uMist,uThick; ${AIR} void main(){
  vec3 n=normalize(vN), v=vW-cameraPosition; float s=length(v); vec3 d=v/s; float up=clamp((vW.y-uFoot)/uTall,0.,1.), close=1.-smoothstep(19.,54.,s), key=clamp(dot(n,normalize(vec3(-.4,.55,.75)))*.55+.45,0.,1.);
  float front=smoothstep(.2,.9,n.z); vec3 hi=mix(uHi,vec3(1.36,1.09,.90),uDawn)*(1.+.16*smoothstep(.65,1.,uDawn)), c=mix(uLo*mix(1.,.5,smoothstep(.15,.75,uDawn)),hi,pow(key,1.5)*mix(mix(.38,.02,smoothstep(.1,.7,uDawn)),1.,smoothstep(-.05,mix(.85,1.05,uDawn),up)));
  c=mix(c,uLo*mix(.9,.55,uDawn)+uSide*1.1+(uHor*mix(.8,.34,uDawn)+uGlow*mix(.5,.2,uDawn))*up*up,close*mix(.74,mix(.9,.96,uDawn),front));
  // The sides: a long glancing reflection of the moon, brightest at the edge that is nearest to it.
  float side=1.-smoothstep(.25,.85,abs(n.z)), deep=clamp(.5-vP.z/uThick,0.,1.), g=max(dot(reflect(d,n),MOON),0.), graze=pow(1.-clamp(abs(dot(n,-d)),0.,1.),3.);
  c+=uDisc*side*(pow(g,26.)*.46+pow(g,4.)*.34*mix(.12,1.,deep*deep))*mix(.45,1.,up)*mix(.5,1.,close); c+=uDisc*graze*.25*up;
  c=min(c,hi*.86+uDisc*.05);
  // Moonlight comes back up off the clouds and finds the undersides.
  c+=mix(vec3(.16,.13,.42),vec3(.42,.19,.17),uDawn)*(mix(.18,.05,uDawn)+.82*max(0.,-n.y))*exp(-up*4.5);
  c=mix(c,haze(d)*1.1+uGlow*.15+uHi*.13,uMist*mix(1.25,1.,up)); if(uShow<.004) discard; gl_FragColor=vec4(c,uShow);${TAIL}}`;

/** The word as a flat shape, for its shadow. One unit up is the height of a capital. */
function stencil(text: string, width: number) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 256; const x = c.getContext("2d")!; x.fillStyle = "#000"; x.fillRect(0, 0, 1024, 256); x.fillStyle = "#fff";
  const cap = 1 / CAP; x.setTransform((1024 / (width * 1.2)) * cap, 0, 0, (-256 / 1.6) * cap, 512, 256 * (1 - 0.3 / 1.6)); let at = -width / cap / 2 - 12; for (const l of text) { x.save(); x.translate(at, 0); x.fill(new Path2D(set[l].d)); x.restore(); at += set[l].w; }
  const t = new CanvasTexture(c); t.anisotropy = 4; return t;
}
/** A figure in two halves, so we can fly between them. gate: how many letters stand on the left. Capitals are 1 tall before scaling. */
export function gateway(text: string, gate: number, thick = 0.34) {
  const wide = (s: string) => [...s].reduce((a, l) => a + set[l].w, 0) / CAP, parts = [text.slice(0, gate), text.slice(gate)], total = wide(text), width = total - 24 / CAP, root = new Group(), shape = stencil(text, width);
  const u = { uShow: { value: 0 }, uFoot: { value: 0 }, uTall: { value: 10 }, uMist: { value: 0 }, uThick: { value: thick } }, skin = new ShaderMaterial({ uniforms: { ...uAir, ...u }, transparent: true, vertexShader: `varying vec3 vN,vW,vP; void main(){ vP=position; vN=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: SATIN });
  const halves = parts.map((p, i) => { const /* Smooth along the curves, crisp where the sides meet the front. */ geometry = toCreasedNormals(word(p, { depth: thick, bevel: 0.018, round: 5 }).geometry, 0.14), solid = new Mesh<BufferGeometry, ShaderMaterial>(geometry, skin), veil = new Mesh(geometry, VEIL); solid.renderOrder = -1; veil.renderOrder = -2; solid.add(veil); root.add(solid); return { solid, home: i ? total / 2 - wide(p) / 2 : -total / 2 + wide(p) / 2 }; });
  return {
    root, width, /** Where the way through is, measured from the middle of the word. */ split: wide(parts[0]) - total / 2,
    /** x, z: where the middle of it stands. k: how tall, in metres. foot: above the cloud tops. open: how far the two halves have moved apart, each. drift: how far both have gone to the right, to bring the gap to us. show, mist: how much of it has come out of the haze. */
    put(x: number, z: number, k: number, foot: number, open: number, drift: number, show: number, mist: number) {
      root.visible = show > 0.004; if (!root.visible) return; const y = TOP + foot; u.uFoot.value = y; u.uTall.value = k; u.uShow.value = show; u.uMist.value = mist;
      halves.forEach(({ solid, home }, i) => { solid.position.set(x + home * k + drift + (i ? open : -open), y, z); solid.scale.setScalar(k); });
    },
    /** Its shadow and the pool of shade around it. Only one figure can have them at a time. */
    cast(x: number, z: number, k: number, foot: number, strength: number, pool: number) { uAir.uText.value = shape; uAir.uPlace.value.set(x, z, 1, 0); uAir.uCast.value.set(k * width, k, TOP + foot, strength); uAir.uPool.value = pool; },
  };
}
