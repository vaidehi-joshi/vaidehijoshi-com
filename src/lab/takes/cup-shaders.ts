import { Color, Vector3, Vector4 } from "three";
import { NOISE, uSky } from "../film/sky";

/** One disc in the sky, moon first and sun later. The coffee reflects it, and the clouds borrow it. */
export const cup = {
  uT: uSky.uT, uZen: { value: new Color() }, uMid: { value: new Color() }, uHor: { value: new Color() }, uSide: { value: new Color() }, uDisc: { value: new Color() }, uLow: { value: new Color() }, uGlow: { value: new Color() }, uDeep: { value: new Color() },
  /** Where the disc hangs. */ uDir: { value: new Vector3(0, 1, 0) }, /** 1 while it is still the moon. */ uPale: { value: 1 },
  /** Rings on the coffee: half width of what made them, its distance, how far they have spread, how high they are. */ uRing: { value: [new Vector4(), new Vector4()] },
  uHi: { value: new Color() }, uLo: { value: new Color() },
};
const stops: [number, Record<"uZen" | "uMid" | "uHor" | "uSide" | "uDisc" | "uLow" | "uGlow" | "uDeep" | "uHi" | "uLo", number[]>][] = [
  [0, { uZen: [0.003, 0.003, 0.018], uMid: [0.011, 0.008, 0.058], uHor: [0.07, 0.038, 0.24], uSide: [0.03, 0.017, 0.125], uDisc: [0.96, 0.92, 1.2], uLow: [0.84, 0.79, 1.12], uGlow: [0.2, 0.14, 0.56], uDeep: [0.002, 0.0015, 0.008], uHi: [1.12, 1.06, 1.5], uLo: [0.07, 0.05, 0.27] }],
  [0.35, { uZen: [0.006, 0.005, 0.034], uMid: [0.022, 0.015, 0.105], uHor: [0.15, 0.068, 0.27], uSide: [0.045, 0.025, 0.155], uDisc: [1.2, 0.98, 1.0], uLow: [1.15, 0.7, 0.72], uGlow: [0.3, 0.16, 0.4], uDeep: [0.004, 0.002, 0.012], uHi: [1.2, 0.98, 1.24], uLo: [0.1, 0.058, 0.27] }],
  [0.7, { uZen: [0.011, 0.009, 0.06], uMid: [0.043, 0.023, 0.135], uHor: [0.42, 0.145, 0.12], uSide: [0.056, 0.028, 0.15], uDisc: [1.6, 1.02, 0.55], uLow: [1.35, 0.52, 0.28], uGlow: [0.4, 0.16, 0.1], uDeep: [0.007, 0.003, 0.016], uHi: [1.55, 1.08, 0.88], uLo: [0.17, 0.062, 0.25] }],
  [1, { uZen: [0.019, 0.013, 0.08], uMid: [0.09, 0.037, 0.145], uHor: [0.6, 0.205, 0.08], uSide: [0.082, 0.034, 0.13], uDisc: [1.95, 1.12, 0.42], uLow: [1.6, 0.56, 0.16], uGlow: [0.52, 0.2, 0.08], uDeep: [0.009, 0.004, 0.016], uHi: [1.75, 1.18, 0.82], uLo: [0.2, 0.065, 0.2] }],
];
/** 0 is moonlight, 1 is sunrise. */
export function dawnOnCup(k: number) {
  let i = 0; while (i < stops.length - 2 && k > stops[i + 1][0]) i++; const [a, A] = stops[i], [b, B] = stops[i + 1], u = Math.min(1, Math.max(0, (k - a) / (b - a)));
  for (const n of Object.keys(A) as (keyof typeof A)[]) cup[n].value.setRGB(A[n][0] + (B[n][0] - A[n][0]) * u, A[n][1] + (B[n][1] - A[n][1]) * u, A[n][2] + (B[n][2] - A[n][2]) * u);
  cup.uPale.value = Math.max(0, 1 - k * 2.4);
}
export const DISC = 0.118;
export const HEAD = /* glsl */ `
uniform vec3 uZen,uMid,uHor,uSide,uDisc,uLow,uGlow,uDeep,uDir; uniform float uT,uPale; uniform vec4 uRing[2]; ${NOISE}
/** The sky, with the disc drawn at radius R. */
vec3 heaven(vec3 d, float R, float soft){
  float h=max(d.y,0.), wide=1.-exp(-d.x*d.x*15.); vec3 c=mix(mix(uHor,uSide,wide),uMid,1.-exp(-h*5.5)); c=mix(c,uZen,smoothstep(.06,.85,h));
  float m=acos(clamp(dot(d,uDir),-1.,1.)), out1=max(m-R,0.);
  c+=uGlow*(exp(-out1*9.)*.26+exp(-out1*2.8)*.055);
  vec2 q=vec2(d.x,dot(d,vec3(0.,-uDir.z,uDir.y)))/R; float sea=1.-(.5+.62*smoothstep(.3,.72,fbm(q*2.75+3.)));
  vec3 disc=mix(uLow,uDisc,smoothstep(-.95,.55,q.y))*(1.-sea*uPale)*(1.-.22*pow(clamp(m/R,0.,1.),4.)); disc=mix(disc,c,.42*exp(-h*9.));
  return mix(c,disc,smoothstep(R+soft,R-soft,m));
}
/** Slope of the water at p, seen from this far away. */
vec2 slope(vec2 p, float far, float calm){
  vec2 w0=p*vec2(.6,3.6); vec2 s=(vec2(noise(w0+uT*.10),noise(w0+31.-uT*.08))-.5)*.0040+(vec2(noise(w0*2.3-uT*.16),noise(w0*2.3+57.+uT*.13))-.5)*.0022; s*=calm/(1.+far*far*.006);
  for(int i=0;i<2;i++){ vec4 r=uRing[i]; if(r.w<=0.) continue; vec2 v=vec2(sign(p.x)*max(abs(p.x)-r.x,0.),p.y-r.y); float l=length(v)+1e-4, u=l-r.z, w=1.1+r.z*.09; s+=v/l*cos(u*3.1/w)*exp(-u*u/(w*w))*r.w/(1.+far*.02); }
  return s;
}
/** Water at p, seen along d. */
vec3 mirror(vec2 p, vec3 d, float far, float R, out vec2 s, out float F){
  s=slope(p,far,mix(1.,.16,smoothstep(.2,.9,-d.y))*smoothstep(.045,.13,-d.y)); vec3 n=normalize(vec3(-s.x,1.,-s.y)), r=reflect(d,n); r.y=abs(r.y); F=mix(.66,.97,pow(1.-clamp(dot(-d,n),0.,1.),3.)); return heaven(r,R,mix(.0085,.0009,smoothstep(.12,.7,-d.y)))*F+uDeep;
}`;

/** The coffee in her mug. uSpan makes one mug as wide as a small lake, so the same picture fits both. */
export const COFFEE_VERT = `varying vec3 vW; uniform vec3 uMid0; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const COFFEE_FRAG = /* glsl */ `varying vec3 vW; uniform vec3 uMid0; uniform float uSpan,uTurn,uR,uBrew,uEdge; ${HEAD}
void main(){ vec3 d=normalize(vW-cameraPosition); vec2 p=(vW-uMid0).xz*uTurn, s; float F, far=distance(vW,cameraPosition)*uSpan; d.xz*=uTurn; vec3 c=mirror(p*uSpan,d,far,uR,s,F); float r=length(p)/uEdge; c+=vec3(.055,.018,.007)*uBrew*(1.-.4*r); c+=uDisc*vec3(.4,.3,.24)*smoothstep(.045,.0,abs(r-.955))*.16*uBrew; gl_FragColor=vec4(c,1.); }`;
