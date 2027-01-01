import { HalfFloatType, Mesh, NoBlending, PerspectiveCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget } from "three";
import { uAir } from "./clouds";
import type { Kit } from "./kit";

const W = 176, H = 99, QUAD = `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`;
/** A look-up that spreads a little every time, so nothing ever gets a hard edge. */
const SOFT = `vec4 soft(sampler2D t, vec2 u){ vec2 e=vec2(1./${W}.,1./${H}.); return texture2D(t,u)*.72+.07*(texture2D(t,u+vec2(e.x,0.))+texture2D(t,u-vec2(e.x,0.))+texture2D(t,u+vec2(0.,e.y))+texture2D(t,u-vec2(0.,e.y))); }`;
/** Air: it carries itself along and comes to rest. The pointer pushes it, and what is pushed away in front curls back in on both sides. Measured in picture heights. */
const AIR = /* glsl */ `${SOFT} varying vec2 vU; uniform sampler2D tAir; uniform float uDt,uShape,uCalm; uniform vec4 uPath; uniform vec2 uPush; const float SIZE=.10;
void main(){ vec2 v=texture2D(tAir,vU).xy; v=soft(tAir,vU-v*uDt/vec2(uShape,1.)).xy*uCalm;
  vec2 p=vec2(vU.x*uShape,vU.y), ab=uPath.zw-uPath.xy, r=p-uPath.xy-ab*clamp(dot(p-uPath.xy,ab)/max(dot(ab,ab),1e-7),0.,1.)+1e-6; float g=exp(-dot(r,r)/(2.*SIZE*SIZE)), psi=uPush.x*r.y-uPush.y*r.x;
  v+=g*(uPush-psi*vec2(r.y,-r.x)/(SIZE*SIZE)); vec2 e=min(vU,1.-vU); gl_FragColor=vec4(v*smoothstep(0.,.03,min(e.x,e.y)),0.,1.); }`;
/** How far every bit of cloud has been carried (xy), and how much it has thinned out (z). Both go back to nothing in their own time. */
const CLOUD = /* glsl */ `${SOFT} varying vec2 vU; uniform sampler2D tAir,tCloud; uniform float uDt,uShape,uBack;
void main(){ vec2 v=texture2D(tAir,vU).xy; vec3 c=soft(tCloud,vU-v*uDt/vec2(uShape,1.)).xyz; /* the further it has gone, the harder it is to push */ float far=length(c.xy)/.085; c.xy=(c.xy+v*uDt*exp(-far*far))*uBack; c.z=(c.z+(1.-c.z)*length(v)*uDt*3.)*uBack; gl_FragColor=vec4(c,1.); }`;

/** Lets the pointer, or a finger, stir the clouds. Call it once per frame, before anything is drawn. */
export function makeWake(kit: Kit) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const pair = () => [0, 1].map(() => new WebGLRenderTarget(W, H, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false })), air = pair(), cloud = pair(), cam = new PerspectiveCamera(), shape = { value: 1 }, dt = { value: 0 }, tAir = { value: air[0].texture }, tCloud = { value: cloud[0].texture };
  const pass = (fragmentShader: string, uniforms: ShaderMaterial["uniforms"]) => { const s = new Scene(), m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { tAir, uDt: dt, uShape: shape, ...uniforms }, vertexShader: QUAD, fragmentShader, blending: NoBlending, depthTest: false, depthWrite: false })); m.frustumCulled = false; s.add(m); return s; };
  const path = new Vector4(), push = new Vector2(), calm = { value: 1 }, back = { value: 1 }, blow = pass(AIR, { uPath: { value: path }, uPush: { value: push }, uCalm: calm }), carry = pass(CLOUD, { tCloud, uBack: back });
  // Where the pointer is, and where it was when we last looked.
  const at = new Vector2(), was = new Vector2(), speed = new Vector2(); let known = false, rest = 99, clock = 0;
  const point = (x: number, y: number) => { at.set(x / kit.size.full, 1 - y / kit.size.full); if (!known) was.copy(at); known = true; };
  addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") point(e.clientX, e.clientY); }, { passive: true }); document.documentElement.addEventListener("pointerleave", () => { known = false; });
  addEventListener("touchstart", () => { known = false; }, { passive: true }); addEventListener("touchmove", (e) => point(e.touches[0].clientX, e.touches[0].clientY), { passive: true }); addEventListener("touchend", () => { known = false; }, { passive: true });
  return () => {
    const d = Math.min(0.05, kit.clock - clock); clock = kit.clock; if (d <= 0) return; if (!known) was.copy(at);
    // A quick flick moves the clouds no more than an easy sweep does.
    speed.subVectors(at, was).divideScalar(d); const v = speed.length(), moved = v > 0.01; rest = moved ? 0 : rest + d; uAir.uStir.value = rest < 9 ? 1 : 0; if (rest >= 9) return;
    push.copy(speed).multiplyScalar(moved ? (Math.min(v, 0.6) / v) * (1 - Math.exp(-d * 5)) : 0); path.set(was.x, was.y, at.x, at.y); was.copy(at); dt.value = d; shape.value = kit.size.w / kit.size.full; calm.value = Math.exp(-d / 0.75); back.value = Math.exp(-d / 1.9);
    kit.film(blow, cam, air[1]); air.reverse(); tAir.value = air[0].texture; kit.film(carry, cam, cloud[1]); cloud.reverse(); tCloud.value = cloud[0].texture; uAir.uWake.value = cloud[0].texture;
  };
}
