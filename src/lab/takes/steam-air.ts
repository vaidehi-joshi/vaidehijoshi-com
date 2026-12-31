import { ClampToEdgeWrapping, DataTexture, HalfFloatType, LinearFilter, NoBlending, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderTarget, type Texture, type WebGLRenderer } from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { NOISE } from "../film/sky";
import glyphs from "./glyphs.json";

const CAP = 686, set = glyphs as Record<string, { w: number; d: string }>, PAD = 0.75, K = 150;
/** A word as three softnesses of the same shape. Capitals are 1 tall; there is PAD of air all round. */
export interface Writing { map: Texture; w: number; h: number; width: number }
export function writing(text: string): Writing {
  const all = [...text].map((c) => set[c]), width = (all.reduce((s, g) => s + g.w, 0) - 24) / CAP, w = width + PAD * 2, h = 1 + PAD * 2, W = Math.round(w * K), H = Math.round(h * K);
  const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d", { willReadFrequently: true })!; x.fillStyle = "#fff"; x.setTransform(K / CAP, 0, 0, -K / CAP, PAD * K - (12 * K) / CAP, (1 + PAD) * K); for (const g of all) { x.fill(new Path2D(g.d)); x.translate(g.w, 0); }
  const src = x.getImageData(0, 0, W, H).data, base = new Float32Array(W * H); for (let i = 0; i < W * H; i++) base[i] = src[i * 4 + 3];
  /** Three box blurs make a round one. */
  const blur = (r: number) => { let a = base.slice(), b = new Float32Array(W * H); const line = (from: Float32Array, to: Float32Array, start: number, step: number, n: number) => { let s = from[start] * (r + 1); for (let i = 0; i < r; i++) s += from[start + Math.min(n - 1, i) * step]; for (let i = 0; i < n; i++) { s += from[start + Math.min(n - 1, i + r) * step] - (i ? from[start + Math.max(0, i - r - 1) * step] : from[start]); to[start + i * step] = s / (2 * r + 1); } }; for (let k = 0; k < 3; k++) { for (let y = 0; y < H; y++) line(a, b, y * W, 1, W); for (let q = 0; q < W; q++) line(b, a, q, W, H); } return a; };
  const crisp = blur(2), soft = blur(9), wide = blur(26), out = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) { const i = y * W + q, o = ((H - 1 - y) * W + q) * 4; out[o] = crisp[i]; out[o + 1] = soft[i]; out[o + 2] = wide[i]; out[o + 3] = 255; }
  const map = new DataTexture(out, W, H, RGBAFormat, UnsignedByteType); map.minFilter = map.magFilter = LinearFilter; map.wrapS = map.wrapT = ClampToEdgeWrapping; map.needsUpdate = true; return { map, w, h, width };
}

const VERT = `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const step = (fragmentShader: string, uniforms: ShaderMaterial["uniforms"]) => new ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `varying vec2 vU; uniform float uA;\n${fragmentShader}`, blending: NoBlending, depthTest: false, depthWrite: false, toneMapped: false });
const pair = () => { const t = () => new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false }); return { a: t(), b: t(), flip() { const x = this.a; this.a = this.b; this.b = x; } }; };

/** What the steam is asked to say this frame. */
export interface Ask { /** Word on its way out, and in. */ a: number; b: number; fa: number; fb: number; /** Where the word sits: middle and height of the capitals, in shares of the picture. */ y: number; cap: (word: Writing) => number; /** The mug, in shares of the picture, and how hard it steams. */ mug: Vector2; puff: number; /** 0 night, 1 sunrise. */ dawn: number; clock: number; amount: number }

/**
 * Real moving air, at low resolution. It carries two things: the haze that rises off the mug and off the letters, and a
 * displacement that says where each bit of a letter has drifted to. Letters are drawn sharp and pulled along by the
 * air; when the air calms they settle back into shape. Nothing here depends on how you got to a point in the scroll.
 */
export class Air {
  uniforms = { tM0: { value: null as Texture | null }, tM1: { value: null as Texture | null }, uM0: { value: new Vector4() }, uM1: { value: new Vector4() }, uF: { value: new Vector2() }, uY: { value: 0.56 }, uAsp: { value: 1.6 }, tHaze: { value: null as Texture | null }, tDrift: { value: null as Texture | null }, uT: { value: 0 }, uDay: { value: 0 }, uAmt: { value: 0 }, uC: { value: 0.2 }, uHand: { value: new Vector3(0.5, 0.5, 0) } };
  private v = pair(); private p = pair(); private haze = pair(); private drift = pair(); private div = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false }); private quad = new FullScreenQuad(); private asp = { value: 1.6 }; private wind = new Vector4(-9, -9, 0, 0);
  private push; private diverge; private solve; private settle; private carry; private bend;
  /** Shared by the haze source and the final look: which letter is at this point. */
  private static LETTER = /* glsl */ `
    uniform sampler2D tM0,tM1; uniform vec4 uM0,uM1; uniform vec2 uF; uniform float uY,uAsp;
    vec2 at(vec2 u, vec4 m){ return vec2((u.x-.5)*uAsp,u.y-uY)/m.xy+vec2(.5); }
    vec3 ink(sampler2D t, vec2 q){ vec2 e=smoothstep(vec2(0.),vec2(.04),q)*smoothstep(vec2(1.),vec2(.96),q); return texture2D(t,q).rgb*e.x*e.y; }`;
  constructor() {
    const u = this.uniforms, A = this.asp; const own = { uA: A };
    // Velocity: carried along, warmed by the haze, stirred slowly, pushed by the pointer.
    this.push = step(`uniform sampler2D tV,tH; uniform float uDt,uT,uStir; uniform vec2 uMug; uniform float uPuff,uCalm; uniform vec4 uW; ${NOISE} ${Air.LETTER}
      float psi(vec2 p){ return noise(p*2.1+vec2(uT*.07,-uT*.11))+.45*noise(p*4.7+vec2(-uT*.13,-uT*.19)+5.); }
      void main(){ vec2 as=vec2(uA,1.); vec2 v=texture2D(tV,vU-texture2D(tV,vU).xy*uDt/as).xy*exp(-uDt*.9); vec2 p=vU*as; float e=.03, h=texture2D(tH,vU).r;
        vec2 c=vec2(psi(p+vec2(0.,e))-psi(p-vec2(0.,e)),-(psi(p+vec2(e,0.))-psi(p-vec2(e,0.))))/(2.*e);
        v+=uDt*(c*uStir+vec2(0.,.20)*min(h,1.2)); vec2 m=(vU-uMug)*as; v.y+=uDt*uPuff*.9*exp(-dot(m,m)*70.); v.x+=uDt*uPuff*.25*sin(uT*.9)*exp(-dot(m,m)*70.);
        vec2 w=(vU-uW.xy)*as; v+=uW.zw*exp(-dot(w,w)*85.); float in0=ink(tM0,at(vU,uM0)).b*uF.x+ink(tM1,at(vU,uM1)).b*uF.y; v*=exp(-uDt*uCalm*5.*min(1.,in0*1.6)); v=clamp(v,-1.4,1.4); vec2 b=smoothstep(vec2(0.),vec2(.02),vU)*smoothstep(vec2(1.),vec2(.98),vU); gl_FragColor=vec4(v*vec2(b.x,1.),0.,1.); }`, { ...own, tV: { value: null }, tH: { value: null }, uDt: { value: 0 }, uT: { value: 0 }, uStir: { value: 0 }, uMug: { value: new Vector2() }, uPuff: { value: 0 }, uCalm: { value: 0 }, uW: { value: this.wind }, tM0: u.tM0, tM1: u.tM1, uM0: u.uM0, uM1: u.uM1, uF: u.uF, uY: u.uY, uAsp: u.uAsp });
    this.diverge = step(`uniform sampler2D tV; uniform vec2 uP; void main(){ float d=(texture2D(tV,vU+vec2(uP.x,0.)).x-texture2D(tV,vU-vec2(uP.x,0.)).x+texture2D(tV,vU+vec2(0.,uP.y)).y-texture2D(tV,vU-vec2(0.,uP.y)).y)*.5; gl_FragColor=vec4(d,0.,0.,1.); }`, { ...own, tV: { value: null }, uP: { value: new Vector2() } });
    this.solve = step(`uniform sampler2D tP,tD; uniform vec2 uP; void main(){ float s=texture2D(tP,vU+vec2(uP.x,0.)).x+texture2D(tP,vU-vec2(uP.x,0.)).x+texture2D(tP,vU+vec2(0.,uP.y)).x+texture2D(tP,vU-vec2(0.,uP.y)).x; gl_FragColor=vec4((s-texture2D(tD,vU).x)*.25,0.,0.,1.); }`, { ...own, tP: { value: null }, tD: { value: null }, uP: { value: new Vector2() } });
    this.settle = step(`uniform sampler2D tV,tP; uniform vec2 uP; void main(){ vec2 g=vec2(texture2D(tP,vU+vec2(uP.x,0.)).x-texture2D(tP,vU-vec2(uP.x,0.)).x,texture2D(tP,vU+vec2(0.,uP.y)).x-texture2D(tP,vU-vec2(0.,uP.y)).x)*.5; gl_FragColor=vec4(texture2D(tV,vU).xy-g,0.,1.); }`, { ...own, tV: { value: null }, tP: { value: null }, uP: { value: new Vector2() } });
    // Haze: rises off the mug, and a little off whatever is written.
    this.carry = step(`uniform sampler2D tV,tH; uniform float uDt,uT,uPuff,uGive; uniform vec2 uMug; ${NOISE} ${Air.LETTER}
      void main(){ vec2 as=vec2(uA,1.); vec2 b=vU-texture2D(tV,vU).xy*uDt/as; float h=texture2D(tH,b).r*exp(-uDt*1.0); vec2 m=(vU-uMug)*as; m.x/=1.6;
        float n=.62+.55*noise(vU*as*6.+vec2(0.,-uT*.5)); h+=uDt*uPuff*1.7*exp(-dot(m,m)*260.)*n; float w=ink(tM0,at(vU,uM0)).g*uF.x+ink(tM1,at(vU,uM1)).g*uF.y; h+=uDt*uGive*w*n; h*=smoothstep(0.,.05,vU.x)*smoothstep(1.,.95,vU.x); gl_FragColor=vec4(min(h,1.6),0.,0.,1.); }`, { ...own, tV: { value: null }, tH: { value: null }, uDt: { value: 0 }, uT: { value: 0 }, uPuff: { value: 0 }, uGive: { value: 0 }, uMug: { value: new Vector2() }, tM0: u.tM0, tM1: u.tM1, uM0: u.uM0, uM1: u.uM1, uF: u.uF, uY: u.uY, uAsp: u.uAsp });
    // Drift: where the bit of letter that is here now has come from.
    this.bend = step(`uniform sampler2D tV,tG; uniform float uDt,uHeal; uniform vec4 uW; void main(){ vec2 as=vec2(uA,1.), v=texture2D(tV,vU).xy, w=(vU-uW.xy)*as; v+=uW.zw*exp(-dot(w,w)*60.)*3.6; vec2 g=texture2D(tG,vU-v*uDt/as).xy-v*uDt; gl_FragColor=vec4(g*exp(-uDt*uHeal*mix(1.,.48,smoothstep(.04,.14,length(g)))),0.,1.); }`, { ...own, uW: { value: this.wind }, tV: { value: null }, tG: { value: null }, uDt: { value: 0 }, uHeal: { value: 1 } });
  }
  size(w: number, h: number) { const a = w / h, s = (t: WebGLRenderTarget, k: number) => t.setSize(Math.max(8, Math.round(k * Math.max(a, 0.5))), k), s2 = (p: ReturnType<typeof pair>, k: number) => { s(p.a, k); s(p.b, k); }; this.asp.value = this.uniforms.uAsp.value = a; s2(this.v, 108); s2(this.p, 108); s(this.div, 108); s2(this.haze, 270); s2(this.drift, 216); }
  /** The pointer moved: dx, dy in shares of the picture's height per second. */
  blow(x: number, y: number, dx: number, dy: number) { const now = this.uniforms.uHand.value; if (now.z < 0.02) now.set(x, y, now.z); this.hand.set(x, y, 1); const l = Math.hypot(dx, dy) || 1, k = Math.min(1, 1.1 / l) * 0.3; this.wind.set(x, y, this.wind.z * 0.4 + dx * k, this.wind.w * 0.4 + dy * k); }
  private hand = new Vector3(0.5, 0.5, 0);
  tick(gl: WebGLRenderer, words: Writing[], q: Ask, dt: number, steps = 1) {
    const u = this.uniforms, A = words[q.a], B = words[q.b], ca = q.cap(A), cb = q.cap(B); u.tM0.value = A.map; u.tM1.value = B.map; u.uM0.value.set(A.w * ca, A.h * ca, 1, 1); u.uM1.value.set(B.w * cb, B.h * cb, 1, 1); u.uF.value.set(q.fa, q.fb); u.uY.value = q.y; u.uT.value = q.clock; u.uDay.value = q.dawn; u.uAmt.value = q.amount; u.uC.value = Math.max(ca, cb);
    { const now = u.uHand.value, k = 1 - Math.exp(-dt * 9); now.x += (this.hand.x - now.x) * k; now.y += (this.hand.y - now.y) * k; now.z += (this.hand.z - now.z) * (1 - Math.exp(-dt * 5)); this.hand.z *= Math.exp(-dt * 0.55); }
    const f = Math.max(q.fa, q.fb), calm = f * f * (3 - 2 * f), px = [1 / this.v.a.width, 1 / this.v.a.height], old = gl.getRenderTarget(), auto = gl.autoClear; gl.autoClear = false;
    const draw = (m: ShaderMaterial, to: WebGLRenderTarget) => { this.quad.material = m; gl.setRenderTarget(to); this.quad.render(gl); };
    for (let s = 0; s < steps; s++) {
      const clock = q.clock - (steps - 1 - s) * dt, a = this.push.uniforms, c = this.carry.uniforms, b = this.bend.uniforms;
      a.tV.value = this.v.a.texture; a.tH.value = this.haze.a.texture; a.uDt.value = dt; a.uT.value = clock; a.uStir.value = 0.07 + 0.3 * (1 - calm); a.uMug.value.copy(q.mug); a.uPuff.value = q.puff; a.uCalm.value = calm; draw(this.push, this.v.b); this.v.flip(); this.wind.z *= 0.8; this.wind.w *= 0.8;
      this.diverge.uniforms.tV.value = this.v.a.texture; this.diverge.uniforms.uP.value.set(px[0], px[1]); draw(this.diverge, this.div);
      const p = this.solve.uniforms; p.tD.value = this.div.texture; p.uP.value.set(px[0], px[1]); for (let i = 0; i < 16; i++) { p.tP.value = this.p.a.texture; draw(this.solve, this.p.b); this.p.flip(); }
      const g = this.settle.uniforms; g.tV.value = this.v.a.texture; g.tP.value = this.p.a.texture; g.uP.value.set(px[0], px[1]); draw(this.settle, this.v.b); this.v.flip();
      c.tV.value = b.tV.value = this.v.a.texture; c.tH.value = this.haze.a.texture; c.uDt.value = b.uDt.value = dt; c.uT.value = clock; c.uPuff.value = q.puff; c.uGive.value = 0.62 + 0.75 * (1 - calm); c.uMug.value.copy(q.mug); draw(this.carry, this.haze.b); this.haze.flip();
      b.tG.value = this.drift.a.texture; b.uHeal.value = 0.55 + 5 * calm; draw(this.bend, this.drift.b); this.drift.flip();
    }
    gl.autoClear = auto; gl.setRenderTarget(old); u.tHaze.value = this.haze.a.texture; u.tDrift.value = this.drift.a.texture;
  }
  /** GLSL: steam(uv) gives light and thickness, ready to lay over a picture. */
  look = /* glsl */ `
    uniform sampler2D tHaze,tDrift; uniform float uT,uDay,uAmt,uC; uniform vec3 uHand; ${NOISE} ${Air.LETTER}
    float puffs(vec2 p){ return noise(p)*.56+noise(p*2.1+4.)*.29+noise(p*4.3+9.)*.15; }
    /** One word. Settled, the outline is true and only the edge is soft; loose, it frays and spreads. */
    float say(sampler2D t, vec4 m, vec2 u, float f, float n, float fine, float hair){
      if(f<.004) return 0.; vec3 k=ink(t,at(u,m)); float s=smoothstep(.1,1.,f), shape=mix(k.b*1.5,mix(k.g,k.r,.58*s),smoothstep(.05,.75,f));
      float d=smoothstep(mix(0.,.14,s),mix(.92,.78,s),shape+(n-.5)*mix(.95,.10,s)+(fine-.5)*mix(.5,.20,s)+(hair-.5)*.13*s);
      return d*smoothstep(.01,.20,k.b)*smoothstep(.02,.78,f); }
    float soft(vec2 u){ return ink(tM0,at(u,uM0)).g*uF.x+ink(tM1,at(u,uM1)).g*uF.y; }
    vec4 steam(vec2 u){
      vec2 as=vec2(uAsp,1.); float f=max(uF.x,uF.y), loose=1.-smoothstep(.2,1.,f); vec2 g=texture2D(tDrift,u).xy*mix(.42,1.,loose), q=(u*as+g)/uC; float up=uT*.16;
      float n=fbm(q*1.15+vec2(0.,-up)), n2=fbm(q*2.7+vec2(n*1.8,-up*2.)+9.), n3=noise(q*8.+vec2(n2*3.,-up*4.)), hair=noise(q*vec2(19.,13.)+vec2(n2*7.,-up*7.));
      vec2 curl=vec2(n2-.47,n-.47)*uC*mix(.018,.5,loose)+vec2(n3-.5,hair-.5)*uC*.008, w=(q*uC+curl)/as; float keep=1.-smoothstep(.35,1.05,length(g)/uC*mix(1.,.6,step(uAsp,.9)));
      float a=(say(tM0,uM0,w,uF.x,n,n2,hair)+say(tM1,uM1,w,uF.y,n,n2,hair))*keep, in0=soft(w);
      // Wisps: a little of the letter keeps rising off its top edge, thinning as it goes.
      float rise=0.; for(int i=1;i<=6;i++){ float k=float(i)*.085; rise+=soft(w-vec2((noise(vec2(q.x*1.7+3.,q.y*1.3-up*3.))-.5)*k*.9,k)*uC/as)*(1.-float(i)/7.); }
      float strand=smoothstep(.46,.80,noise(vec2(q.x*5.2+n*5.,q.y*1.5-up*6.))*.65+n2*.45), lift=rise*.42*strand*(1.-.85*a)*(1.-loose)*keep;
      vec2 hc=curl*.35/as; float h=texture2D(tHaze,u+hc).r; float wisp=smoothstep(.20,.80,n*.6+n2*.55)*(.72+.56*n3)*smoothstep(.02,.30,h)*max(smoothstep(.50,.24,length((u-vec2(.5,.66))*vec2(1.,.9))),smoothstep(.26,.08,abs(u.x-.5)));
      float mist=h*wisp*(1.-.7*a)*(1.-.8*(1.-loose)*smoothstep(.40,.26,u.y)*smoothstep(.46,.26,abs(u.x-.5)*min(1.,uAsp)));
      // Billows inside the letters: thick where they pile up, thin enough between to see the room.
      vec2 b=q*2.3+vec2(n*.9,-up*1.6); float pile=puffs(b), body=a*clamp(.30+pile*1.25+(n-.47)*1.1+(n2-.47)*.5,.16,1.6);
      // Lamp low on the left, sky high on the right. Each lights the side of a billow that faces it.
      vec2 lampward=vec2(-.62,-.42), skyward=vec2(.55,.70); float lw=soft(w+lampward*uC*.16/as)-in0, sw=soft(w+skyward*uC*.16/as)-in0;
      float warm=clamp(.34+(pile-puffs(b+lampward*.55))*2.3-lw*.75,0.,1.), cool=clamp(.46+(pile-puffs(b+skyward*.55))*2.3-sw*.75,0.,1.);
      float thick=body*1.75+lift*.8+mist*.42, alpha=(1.-exp(-thick*1.4))*uAmt;
      vec3 deep=mix(vec3(.32,.25,.64),vec3(.70,.42,.55),uDay), sky=mix(vec3(.62,.62,1.02),vec3(.72,.66,.86),uDay), glow=mix(vec3(1.06,.60,.33),vec3(1.05,.66,.38),uDay);
      vec3 c=deep*.60+vec3(.21,.18,.24)+sky*cool*.70+glow*warm*mix(.78,.50,u.x)+vec3(.13)*smoothstep(.55,1.2,body);
      // Your hand is warm: hold it near and the steam lights up around it.
      vec2 to=(u-uHand.xy)*as/(uC*1.5+.05); float near=exp(-dot(to,to)*2.6)*uHand.z; c=mix(c,vec3(1.95,.80,.24)*(.50+1.05*pile),near*.86); alpha=min(1.,alpha+near*.10*min(1.,thick*3.));
      return vec4(c*alpha,alpha*.97); }`;
}
