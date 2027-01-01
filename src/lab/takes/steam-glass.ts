import { DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NoBlending, RepeatWrapping, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector2, Vector4, WebGLRenderTarget, type Texture, type WebGLRenderer } from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { seeded } from "../film/sdf";

/** Condensation in one small tile: which way each bead bends the light (red, green), how thick it stands (blue), and how finely the fog is packed (alpha). */
function beads() {
  const N = 512, rnd = seeded(5), high = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
  const bead = (x: number, y: number, r: number) => { const q = Math.ceil(r); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const d = (i * i + j * j) / (r * r); if (d >= 1) continue; const k = ((((y + j) | 0) + N) % N) * N + ((((x + i) | 0) + N) % N), v = Math.sqrt(1 - d) * Math.min(1, r / 5); if (v > high[k]) high[k] = v; } };
  for (let i = 0; i < 11000; i++) bead(rnd() * N, rnd() * N, 1 + rnd() * 1.1); for (let i = 0; i < 700; i++) bead(rnd() * N, rnd() * N, 1.8 + rnd() * 1.8); for (let i = 0; i < 26; i++) bead(rnd() * N, rnd() * N, 3.5 + rnd() * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, dx = high[y * N + ((x + 1) % N)] - high[y * N + ((x + N - 1) % N)], dy = high[((y + 1) % N) * N + x] - high[((y + N - 1) % N) * N + x]; out[i * 4] = Math.min(255, Math.max(0, 128 - dx * 150)); out[i * 4 + 1] = Math.min(255, Math.max(0, 128 - dy * 150)); out[i * 4 + 2] = high[i] * 255; out[i * 4 + 3] = rnd() * 255; }
  const t = new DataTexture(out, N, N, RGBAFormat, UnsignedByteType); t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/** Soft noise in one tile, 32 cells across: once plain (red), once with finer and finer detail (green). Reading it is far quicker than working it out. */
function grain() {
  const N = 256, C = 32, rnd = seeded(11), g = [...Array(C * C)].map(rnd), out = new Uint16Array(N * N * 4), at = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), q = (p: number, r: number) => g[(((r % C) + C) % C) * C + (((p % C) + C) % C)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x / N) * C, v = (y / N) * C; let f = 0, a = 0.5, k = 1; for (let o = 0; o < 4; o++) { f += a * at(u * k + o * 5, v * k + o * 9); a /= 2; k *= 2; } const i = (y * N + x) * 4; out[i] = DataUtils.toHalfFloat(at(u, v)); out[i + 1] = DataUtils.toHalfFloat(f); out[i + 3] = DataUtils.toHalfFloat(1); }
  const t = new DataTexture(out, N, N, RGBAFormat, HalfFloatType); t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t;
}
/** One sweep of a hand, turning about the elbow: middle of the turn, its radius, half the width of the hand. Then where it starts and stops (radians). All in shares of the picture's height. */
export interface Sweep { x: number; y: number; r: number; half: number; a: number; b: number }
export const DROPS = 7;

/** The window between us and her: fogged, wiped, written on. Comes after the lens, before the glow. */
export class Glass extends Pass {
  u = {
    tA: { value: null as Texture | null }, tS: { value: null as Texture | null }, tMe: { value: null as Texture | null }, tInk: { value: null as Texture | null }, tBead: { value: beads() as Texture }, tGrain: { value: grain() as Texture },
    uAsp: { value: 1.6 }, uT: { value: 0 }, uDay: { value: 0 }, /** How far the fog has spread, and how far it has dried from the edges. */ uFog: { value: 0 }, uDry: { value: 0 }, /** Her: left, bottom, width, height (height in shares of the picture, width in shares of its height too). */ uMe: { value: new Vector4(0, 0, 1, 1) }, uOn: { value: 0 },
    /** Fog coming back over what was wiped. */ uBack: { value: 0 }, uInk: { value: 0 }, uSun: { value: 0 }, uFace: { value: new Vector4(0.4, 0.6, 0.2, 0.25) }, uArc: { value: [0, 1, 2].map(() => new Vector4(0, 0, 1, 0.1)) }, uGo: { value: [0, 1, 2].map(() => new Vector4(0, 1, 0, 0)) }, uDrop: { value: [...Array(DROPS)].map(() => new Vector4(0, 2, 0.01, 0)) }, uTop: { value: new Float32Array(DROPS) }, tHand: { value: null as Texture | null },
  };
  private little = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter }); private quad = new FullScreenQuad();
  private copy = this.mat(`uniform sampler2D tA; void main(){ gl_FragColor=vec4(min(texture2D(tA,vU).rgb,vec3(8.)),1.); }`, { tA: { value: null } }); private pane;
  private mat(fragmentShader: string, uniforms: ShaderMaterial["uniforms"]) { return new ShaderMaterial({ uniforms, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`, fragmentShader: `varying vec2 vU;\n${fragmentShader}`, blending: NoBlending, depthTest: false, depthWrite: false, toneMapped: false }); }
  constructor() {
    super(); this.pane = this.mat(/* glsl */ `
      uniform sampler2D tA,tS,tMe,tInk,tBead,tHand,tGrain; uniform float uAsp,uT,uDay,uFog,uDry,uOn,uBack,uInk,uSun; uniform vec4 uMe,uFace,uArc[3],uGo[3],uDrop[${DROPS}]; uniform float uTop[${DROPS}]; float noise(vec2 p){ return textureLod(tGrain,p/32.,0.).r; } float fbm(vec2 p){ return textureLod(tGrain,p/32.,0.).g; }
      vec3 warm(){ return mix(vec3(1.,.55,.24),vec3(1.,.60,.36),uDay); }
      /** Her, in the light of the room. lod 0 is sharp. Comes out premultiplied. */
      vec4 her(vec2 p, float lod){
        vec2 q=(p-uMe.xy)/uMe.zw; if(uOn<=0.||q.x<-.1||q.x>1.1||q.y<-.1||q.y>1.1) return vec4(0.); vec4 c=textureLod(tMe,q,lod); float f=smoothstep(1.,.90,q.x)*smoothstep(0.,.04,q.x)*smoothstep(0.,.10,q.y); /* a hair tighter than the cut-out, so no daylight clings to her outline */ c*=f*(lod>.5?1.:smoothstep(.42,.98,c.a)/max(c.a,.001));
        float l=dot(c.rgb,vec3(.3,.55,.15)); c.rgb=mix(c.rgb,vec3(l),.06)*mix(vec3(1.06,.92,.80),vec3(1.05,.93,.84),uDay)*mix(.50,1.0,smoothstep(.0,.60,q.y)); if(lod>.5) return c*uOn;
        // Light from behind finds the edge of her hair and shoulders.
        float a0=textureLod(tMe,q+vec2(-.009,.005),1.6).a, a1=textureLod(tMe,q+vec2(.010,.006),1.6).a; c.rgb+=c.a*f*(warm()*.34*pow(1.-a0,1.5)*smoothstep(.40,.26,q.y)+mix(vec3(.50,.36,1.),vec3(1.,.50,.42),uDay)*.10*pow(1.-a1,1.5)*smoothstep(.95,.7,q.x));
        return c*uOn; }
      /** x: wiped (0..1), y: how near the edge of the hand, signed. */
      vec2 sweep(vec2 p, vec4 arc, vec4 go){
        if(go.z<=0.) return vec2(0.,9.); vec2 q=p-arc.xy; float ang=atan(q.y,q.x), r=length(q), s=(ang-go.x)/(go.y-go.x), run=abs(go.y-go.x)*arc.z/arc.w, v=(r-arc.z)/arc.w, over=max(max(-s,s-go.z)*run,0.); if(abs(v)>1.25||over>1.25) return vec2(0.,9.);
        float d=length(vec2(v,over))+(noise(vec2(s*run*1.1+go.w,v*1.5))-.5)*.16+(noise(vec2(s*run*5.+go.w,v*4.))-.5)*.05;
        // Between the fingers a little fog stays behind, more of it the longer the hand has been going.
        float gap=noise(vec2(v*7.5+go.w*3.+.25*sin(s*3.),s*run*.35)), fine=noise(vec2(v*31.+go.w,s*run*.5)), face=smoothstep(1.,1.35,length((p-uFace.xy)/uFace.zw)), rest=face*(smoothstep(.60,.86,gap)*.55+smoothstep(.62,.9,fine)*.30)*smoothstep(.02,.9,s/max(go.z,.001)*.6+.4*abs(v));
        return vec2(smoothstep(1.,.90,d)*(1.-rest),d); }
      void main(){
        vec2 p=vU*vec2(uAsp,1.); float n=fbm(p*2.3+3.), n2=noise(p*9.+1.7);
        // The fog arrives where the steam was and creeps outwards; it leaves from the edges in.
        float mid=length((vU-vec2(.5,.52))*vec2(1.15,1.)), here=smoothstep(0.,.34,uFog*1.25-mid*.85-(n-.5)*.55+.02); float left=smoothstep(0.,.66,1.02+.66-uDry*1.84-length((vU-vec2(.5,.56))*vec2(1.18,1.12))*(1.15+.25*uDry)+(n-.5)*.34*min(1.,uDry*4.));
        float fog=here*left;
        vec2 w=sweep(p,uArc[0],uGo[0]), w1=sweep(p,uArc[1],uGo[1]), w2=sweep(p,uArc[2],uGo[2]); float clear=max(w.x,max(w1.x,w2.x)), rim=min(w.y,min(w1.y,w2.y));
        vec2 k=texture2D(tInk,vU).rg; float on=smoothstep(-.004,.004,uInk-k.g)*step(.004,k.r), grit=(n2-.5)*.035, line=smoothstep(.475,.545,k.r+grit)*on, lip=on*smoothstep(.16,.42,k.r+grit)*(1.-smoothstep(.44,.54,k.r+grit));
        // Water the hand pushed aside stands along the edge of the sweep.
        float bank=smoothstep(1.055,1.005,rim)*smoothstep(.93,.985,rim); bank*=smoothstep(.28,.66,noise(p*17.))*(.55+.45*smoothstep(.3,.7,noise(p*61.))); 
        // Yours: a finger on the glass, until it mists over again.
        float yours=texture2D(tHand,vU).r+(n2-.5)*.10*step(.02,texture2D(tHand,vU).r); clear=max(clear,smoothstep(.30,.52,yours)*.94); bank=max(bank,smoothstep(.12,.28,yours)*smoothstep(.46,.32,yours)*(1.-clear)*.8*smoothstep(.3,.6,noise(p*31.)));
        vec2 bend=vec2(0.); float wet=0., shine=0., dark=0.;
        // Heavy drops, and the clean track each one leaves.
        for(int i=0;i<${DROPS};i++){ vec4 o=uDrop[i]; if(o.w<=0.) continue; if(abs(p.x-o.x)>.03) continue; float x=o.x+(noise(vec2(p.y*9.,float(i)*7.))-.5)*.011, dx=p.x-x; if(abs(dx)>.02) continue; float track=smoothstep(o.z*.62,o.z*.34,abs(dx)*(1.+.5*noise(vec2(p.y*40.,float(i)))))*step(o.y,p.y)*smoothstep(uTop[i],uTop[i]-.05,p.y)*mix(.35,.9,smoothstep(uTop[i],o.y,p.y)); clear=max(clear,track*o.w);
          vec2 m=vec2(dx,p.y-o.y)/o.z; m.y*=m.y>0.?.62:.95; float r=length(m); if(r<1.){ float z=sqrt(1.-r*r); wet=max(wet,smoothstep(1.,.86,r)*o.w); bend=m; shine+=o.w*(smoothstep(.26,.08,length(m-vec2(-.34,.42)))*.7+smoothstep(.5,1.,-m.y)*.16); dark+=o.w*smoothstep(.55,1.,r)*smoothstep(-.3,.9,m.y)*.5; } }
        fog*=1.-clamp(max(clear*(1.-uBack),line*(1.-uBack)),0.,1.); float thin=1.-.10*n2; 
        // What is behind the glass, sharp.
        vec3 room=texture2D(tA,vU).rgb; { float l=dot(room,vec3(.35,.5,.15)); float hot=smoothstep(.17,.70,l); room=mix(room,mix(room,l*vec3(1.22,.80,.92),.38*(1.-hot))*mix(vec3(.44),vec3(1.22,1.02,.84),hot)+vec3(.010,.004,.022),uOn*(1.-uSun)); } vec4 me=fog<.995?her(p,0.):vec4(0.); vec3 sharp=room*(1.-me.a)+me.rgb;
        vec3 c=sharp;
        if(fog+wet+bank+lip+line>.001){
          vec4 b=texture2D(tBead,p*2.9), b2=texture2D(tBead,p*1.37+.37); vec2 tip=(b.rg-.5)*b.b+(b2.rg-.5)*b2.b*smoothstep(.45,.7,n);
          // Through the fog: light without shapes. Every bead holds a small upside-down picture of it.
          vec2 u=vU-tip*vec2(.20/uAsp,.20); vec3 far=textureLod(tS,u,2.3).rgb; vec4 m=(her(p-tip*.16+vec2(.022,.01),6.)+her(p-tip*.16-vec2(.022,-.012),6.)+her(p-tip*.16+vec2(0.,-.026),6.))/3.; far=far*(1.-m.a)+m.rgb*.9;
          float l=dot(far,vec3(.3,.55,.15)); vec3 cool=mix(mix(vec3(.115,.085,.245),vec3(.205,.165,.385),vU.y),mix(vec3(.070,.064,.185),vec3(.225,.215,.415),smoothstep(-.1,1.15,vU.y+.10*n)),uDay); cool=mix(cool,mix(vec3(.62,.27,.22),vec3(1.05,.56,.34),smoothstep(0.,.9,vU.y)),uSun);
          vec3 milk=cool*(.70+.52*n+.10*n2)+far*mix(.38,.42,uSun)+vec3(.05,.045,.07)*(b.a-.5)*.55; float bead=max(b.b,b2.b*smoothstep(.45,.7,n)*.9); milk*=1.-.13*bead; milk+=(mix(vec3(.30,.26,.46),warm(),.35)*.5+far*.5)*max(0.,dot(tip,vec2(-.5,.86)))*.95;
          milk*=1.-.26*uOn*(1.-uSun)*(uAsp>.9?smoothstep(.40,.62,vU.x)*smoothstep(1.05,.75,vU.y):smoothstep(.56,.42,vU.y)); c=mix(mix(sharp,far*.8+cool*.3,smoothstep(.15,.7,fog)),milk,fog*thin*.97);
          // Standing water: a dark side, a bright side, the room upside down inside.
          float lay=here*left*(1.-uBack); c=mix(c,c*.66+far*.22,lip*.42*lay); c=mix(c,far*.75+cool*.9,bank*.42*lay); c+=mix(vec3(.55,.5,.85),warm(),.4)*bank*smoothstep(.985,1.015,rim)*.26*lay;
          // The finger lets the lamplight through: brightest along the middle, a thin bright bead at its lower edge.
          vec2 g=vec2(texture2D(tInk,vU+vec2(.0012,0.)).r,texture2D(tInk,vU+vec2(0.,.0018)).r)-k.r; float foot=smoothstep(.0,.07,g.y);
          // What shows is the room itself, out of focus, and the lamp behind it: amber where it is deep, nearly white where a light sits behind the stroke.
          float deep=smoothstep(.49,.80,k.r), lit=clamp(.38+(dot(textureLod(tS,vU,1.2).rgb,vec3(.4,.5,.1))-.25)*1.3+(fbm(p*4.3+20.)-.47)*3.2,0.,1.), smear=.5+.5*noise(vec2(k.r*26.,k.g*90.)); vec3 lamp=mix(vec3(.86,.36,.19),vec3(1.13,.85,.57),lit)*mix(.70,1.08,deep)*mix(.90,1.06,smear);
          c=mix(c,mix(lamp,lamp*.9+c*.1,clear),line*lay*.95); c*=1.-.34*line*lay*smoothstep(.0,-.05,g.y)*(1.-smoothstep(.50,.62,k.r)); c+=vec3(1.,.92,.84)*smoothstep(.45,.49,k.r)*(1.-smoothstep(.495,.54,k.r))*on*foot*.50*lay*(.4+.6*noise(p*70.));
          if(wet>0.){ vec3 in0=textureLod(tS,clamp(vU-bend*vec2(.10/uAsp,.13),0.,1.),1.5).rgb; c=mix(c,in0*.9+cool*.35,wet*left*here); c=c*(1.-dark*.6*here*left)+vec3(1.,.93,.88)*shine*here*left; }
        }
        gl_FragColor=vec4(c,1.); }`, this.u);
  }
  private trail = [0, 1].map(() => new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false })); private from = new Vector2(-9, -9); private to = new Vector2(-9, -9); private now = 0;
  private rub = this.mat(`uniform sampler2D tH; uniform vec4 uL; uniform float uF,uAsp,uB; void main(){ vec2 a=uL.xy*vec2(uAsp,1.), b=uL.zw*vec2(uAsp,1.), p=vU*vec2(uAsp,1.), d=b-a; float s=clamp(dot(p-a,d)/max(dot(d,d),1e-6),0.,1.); float r=texture2D(tH,vU).r-uF; gl_FragColor=vec4(max(max(r,0.),uB*smoothstep(.040,.006,length(p-a-d*s))),0.,0.,1.); }`, { tH: { value: null }, uL: { value: new Vector4(-9, -9, -9, -9) }, uF: { value: 0 }, uB: { value: 0 }, uAsp: this.u.uAsp });
  /** The pointer is here now (shares of the picture, from the bottom left). */ touch(x: number, y: number) { this.to.set(x, y); }
  /** Mist over what was wiped by hand, and wipe where the pointer went. */
  private wipe(gl: WebGLRenderer) {
    const t = performance.now(), dt = Math.min(0.1, (t - this.now) / 1000), m = this.rub.uniforms, moved = this.from.distanceTo(this.to); this.now = t; if (this.from.x < -1 || moved > 0.5) this.from.copy(this.to);
    m.tH.value = this.trail[0].texture; m.uF.value = dt * 0.16; m.uL.value.set(this.from.x, this.from.y, this.to.x, this.to.y); m.uB.value = moved > 0.0005 && moved < 0.5 ? 1 : 0; this.quad.material = this.rub; gl.setRenderTarget(this.trail[1]); this.quad.render(gl); this.trail.reverse(); this.from.copy(this.to); this.u.tHand.value = this.trail[0].texture;
  }
  override setSize(w: number, h: number) { for (const t of this.trail) t.setSize(Math.round((270 * w) / h), 270); this.u.uAsp.value = w / h; this.little.setSize(Math.round((300 * w) / h), 300); }
  override render(gl: WebGLRenderer, write: WebGLRenderTarget, read: WebGLRenderTarget) {
    this.wipe(gl); this.copy.uniforms.tA.value = read.texture; this.quad.material = this.copy; gl.setRenderTarget(this.little); this.quad.render(gl);
    this.u.tA.value = read.texture; this.u.tS.value = this.little.texture; this.quad.material = this.pane; gl.setRenderTarget(this.renderToScreen ? null : write); this.quad.render(gl);
  }
  prime(gl: WebGLRenderer, any: WebGLRenderTarget, spare: WebGLRenderTarget) { const s = this.renderToScreen; this.renderToScreen = false; this.render(gl, spare, any); this.renderToScreen = s; gl.setRenderTarget(null); }
}
