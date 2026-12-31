import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NoBlending, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget, type Texture, type WebGLRenderer } from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import type { Air } from "./steam-air";

const VERT = `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const quad = (fragmentShader: string, uniforms: ShaderMaterial["uniforms"]) => new ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `varying vec2 vU;\n${fragmentShader}`, blending: NoBlending, depthTest: false, depthWrite: false, toneMapped: false });
const small = (mip: boolean) => new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false, generateMipmaps: mip, minFilter: mip ? LinearMipmapLinearFilter : LinearFilter });
export const LIGHTS = 14;

/** The lens. Racks a finished picture out of focus, fades between two pictures while both are soft, and lets the steam drift in front. */
export class Lens extends Pass {
  /** Radius of the blur, as a share of the picture's height. 0 is sharp. */ radius = 0;
  /** Picture to use instead of the one just drawn: once nothing is sharp, a small one will do. */ from: Texture | null = null;
  /** The picture we are on the way to, and how far. */ next: Texture | null = null; fade = 0;
  /** Lamps the lens opens into discs: x, y (shares of the picture), size against the blur, strength. */ lights = [...Array(LIGHTS)].map(() => new Vector4(0.5, 2, 1, 0)); tints = [...Array(LIGHTS)].map(() => new Vector4(1, 1, 1, 0));
  private half = small(true); private disc = small(false); private veil = small(false); private quad = new FullScreenQuad();
  private down = quad(`uniform sampler2D tA,tB; uniform float uK,uS; uniform vec2 uP;
    vec3 one(sampler2D t, vec2 u){ vec3 c=min(texture2D(t,u).rgb,vec3(6.)); float l=max(c.r,max(c.g,c.b)); return mix(c,c*min(1.,(.72+.28*l)/max(l,.001)),uS); }
    vec3 four(sampler2D t){ return (one(t,vU+uP)+one(t,vU-uP)+one(t,vU+uP*vec2(1.,-1.))+one(t,vU+uP*vec2(-1.,1.)))*.25; }
    void main(){ vec3 c=four(tA); if(uK>0.) c=mix(c,four(tB),uK); gl_FragColor=vec4(c,1.); }`, { tA: { value: null }, tB: { value: null }, uK: { value: 0 }, uS: { value: 0 }, uP: { value: new Vector2() } });
  // Rings of samples make a clean round opening. Then the lamps, as perfect discs with the bright rim a real lens gives them.
  private open = quad(`uniform sampler2D tA; uniform vec2 uR; uniform float uL,uAsp,uRad,uGlow; uniform vec4 uLamp[${LIGHTS}],uTint[${LIGHTS}];
    void main(){ vec3 s=textureLod(tA,vU,uL).rgb; float w=1.; for(int j=1;j<=RINGS;j++){ float r=float(j)/float(RINGS), n=float(j*6); for(int i=0;i<j*6;i++){ float a=(float(i)+.5*mod(float(j),2.))/n*6.28318; s+=textureLod(tA,vU+vec2(cos(a),sin(a))*r*uR,uL).rgb; w+=1.; } } s/=w;
      if(uGlow>0.) for(int i=0;i<${LIGHTS};i++){ vec4 l=uLamp[i]; if(l.w<=0.) continue; vec2 p=(vU-l.xy)*vec2(uAsp,1.); float R=uRad*l.z, d=length(p)/R; float e=uTint[i].w; float f=smoothstep(1.+e,1.-e,d)*(.74+.26*d*d+.14*smoothstep(.72,.96,d)); s+=uTint[i].rgb*f*l.w*uGlow; }
      gl_FragColor=vec4(s,1.); }`, { tA: { value: null }, uR: { value: new Vector2() }, uL: { value: 0 }, uAsp: { value: 1.6 }, uRad: { value: 0.05 }, uGlow: { value: 0 }, uLamp: { value: this.lights }, uTint: { value: this.tints } });
  private vapour: ShaderMaterial; private mixer: ShaderMaterial; private rings: number;
  constructor(private air: Air, private phone: boolean) {
    super(); this.rings = phone ? 4 : 5; this.open.defines = { RINGS: this.rings };
    this.vapour = quad(`${air.look} void main(){ gl_FragColor=steam(vU); }`, air.uniforms);
    this.mixer = quad(`uniform sampler2D tA,tD,tB,tV; uniform float uS,uK,uShade,uSteam,uDay; uniform vec2 uR;
      void main(){
        vec3 c=texture2D(tA,vU).rgb; if(uK>0.) c=mix(c,texture2D(tB,vU).rgb,uK);
        if(uS>0.){ vec3 s=texture2D(tD,vU).rgb*1.4; for(int i=0;i<6;i++){ float a=float(i)*1.0472; s+=texture2D(tD,vU+vec2(cos(a),sin(a))*uR).rgb; } c=mix(c,s/7.4,uS); }
        // The room steps back for the words: middles go deeper, lights stay lights, and the caption gets a quiet floor.
        float l=dot(c,vec3(.3,.5,.2)), k=uShade*(.42*(1.-smoothstep(.2,1.,l))+.10+(.40+.10*uDay)*smoothstep(.46,.06,vU.y)*(1.-.4*smoothstep(.2,.5,abs(vU.x-.5)))+.22*uDay*exp(-pow((vU.y-.57)/.19,2.)-pow((vU.x-.5)/.36,2.))); c+=uShade*uDay*vec3(.22,.075,.02)*smoothstep(.3,1.,vU.y); c=mix(c,mix(mix(vec3(.034,.018,.125),vec3(.030,.014,.085),vU.y),mix(vec3(.135,.032,.145),vec3(.62,.21,.13),smoothstep(.08,1.1,vU.y)),uDay),k);
        // Steam has no colour of its own: it takes a little from whatever glows behind it.
        if(uSteam>0.){ vec4 v=texture2D(tV,vU); vec3 t=(c+.05)/(max(c.r,max(c.g,c.b))+.05); c=c*(1.-v.a)+v.rgb*mix(vec3(1.),t*1.12,.34); }
        gl_FragColor=vec4(c,1.); }`, { tA: { value: null }, tD: { value: null }, tB: { value: null }, tV: { value: null }, uS: { value: 0 }, uK: { value: 0 }, uShade: { value: 0 }, uSteam: { value: 0 }, uDay: { value: 0 }, uR: { value: new Vector2() } });
  }
  override setSize(w: number, h: number) { const k = Math.min(0.5, 430 / h), v = Math.min(1, (this.phone ? 900 : 760) / h); for (const t of [this.half, this.disc]) t.setSize(Math.round(w * k), Math.round(h * k)); this.veil.setSize(Math.round(w * v), Math.round(h * v)); }
  /** How much the backdrop steps back for the words. */ set shade(v: number) { this.mixer.uniforms.uShade.value = v; } set day(v: number) { this.mixer.uniforms.uDay.value = v; }
  override render(gl: WebGLRenderer, write: WebGLRenderTarget, read: WebGLRenderTarget) {
    const h = this.half.height, asp = this.half.width / h, R = this.radius, m = this.mixer.uniforms, px = R * h, k = this.next ? this.fade : 0, steam = this.air.uniforms.uAmt.value;
    const draw = (mat: ShaderMaterial, t: WebGLRenderTarget | null) => { this.quad.material = mat; gl.setRenderTarget(t); this.quad.render(gl); };
    if (px > 0.4) {
      const d = this.down.uniforms, o = this.open.uniforms, gap = px / this.rings;
      d.tA.value = this.from ?? read.texture; d.tB.value = this.next; d.uK.value = k; d.uS.value = Math.min(1, R / 0.03); d.uP.value.set(0.5 / this.half.width, 0.5 / h); draw(this.down, this.half);
      o.tA.value = this.half.texture; o.uR.value.set(R / asp, R); o.uL.value = Math.max(0, Math.log2(Math.max(1, gap)) - 0.4); o.uAsp.value = asp; o.uRad.value = R; o.uGlow.value = Math.min(1, Math.max(0, (R - 0.006) / 0.045)); draw(this.open, this.disc); m.uR.value.set((gap * 0.42) / this.half.width, (gap * 0.42) / h);
    }
    if (steam > 0) draw(this.vapour, this.veil);
    m.tA.value = read.texture; m.tB.value = this.next; m.uK.value = k; m.tD.value = this.disc.texture; m.uS.value = Math.min(1, Math.max(0, (px - 0.4) / 1.4)); m.tV.value = this.veil.texture; m.uSteam.value = steam; draw(this.mixer, this.renderToScreen ? null : write);
  }
  /** Run every step once, out of sight, so the first blur doesn't stall. */
  prime(gl: WebGLRenderer, any: WebGLRenderTarget, spare: WebGLRenderTarget) { const u = this.air.uniforms, a = u.uAmt.value, r = this.radius; u.uAmt.value = 0.5; this.radius = 0.05; const s = this.renderToScreen; this.renderToScreen = false; this.render(gl, spare, any); this.renderToScreen = s; u.uAmt.value = a; this.radius = r; gl.setRenderTarget(null); }
}
