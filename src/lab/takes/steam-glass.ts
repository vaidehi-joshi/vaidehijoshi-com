import { DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NoBlending, RepeatWrapping, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderTarget, type Texture, type WebGLRenderer } from "three";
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
    /** Fog coming back over what was wiped. */ uBack: { value: 0 }, uInk: { value: 0 }, uSun: { value: 0 }, /** Where the sun will stand (shares of the picture) and how big it is. */ uRise: { value: new Vector3(0.3, 0.6, 0.07) }, uFace: { value: new Vector4(0.4, 0.6, 0.2, 0.25) }, uArc: { value: [0, 1, 2].map(() => new Vector4(0, 0, 1, 0.1)) }, uGo: { value: [0, 1, 2].map(() => new Vector4(0, 1, 0, 0)) }, uDrop: { value: [...Array(DROPS)].map(() => new Vector4(0, 2, 0.01, 0)) }, uTop: { value: new Float32Array(DROPS) }, tHand: { value: null as Texture | null },
  };
  private little = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter }); private quad = new FullScreenQuad();
  private copy = this.mat(`uniform sampler2D tA; void main(){ gl_FragColor=vec4(min(texture2D(tA,vU).rgb,vec3(8.)),1.); }`, { tA: { value: null } }); private pane;
  private mat(fragmentShader: string, uniforms: ShaderMaterial["uniforms"]) { return new ShaderMaterial({ uniforms, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`, fragmentShader: `varying vec2 vU;\n${fragmentShader}`, blending: NoBlending, depthTest: false, depthWrite: false, toneMapped: false }); }
  constructor() {
    super(); this.pane = this.mat(/* glsl */ `
      uniform sampler2D tA,tS,tMe,tInk,tBead,tHand,tGrain; uniform float uAsp,uT,uDay,uFog,uDry,uOn,uBack,uInk,uSun; uniform vec3 uRise; uniform vec4 uMe,uFace,uArc[3],uGo[3],uDrop[${DROPS}]; uniform float uTop[${DROPS}]; float noise(vec2 p){ return textureLod(tGrain,p/32.,0.).r; } float fbm(vec2 p){ return textureLod(tGrain,p/32.,0.).g; } float lum(vec3 c){ return dot(c,vec3(.3,.55,.15)); } float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.545); }
      /** Her. The picture is already lit for this room; here the room's own light only laps around her edge. lod 0 is sharp. Comes out premultiplied. */
      vec4 her(vec2 p, float lod){
        vec2 q=(p-uMe.xy)/uMe.zw; if(uOn<=0.||q.x<-.1||q.x>1.1||q.y<-.1||q.y>1.1) return vec4(0.); vec4 c=textureLod(tMe,q,lod); float f=smoothstep(1.,.90,q.x)*smoothstep(0.,.04,q.x)*smoothstep(0.,.10,q.y); c*=f; if(lod>.5) return c*uOn;
        float in1=textureLod(tMe,q,4.).a; c.rgb+=c.a*f*textureLod(tS,vU+vec2(0.,.02),3.6).rgb*.55*pow(1.-in1,1.3); return c*uOn; }
      /** One pass of a hand. x: how clean the glass is, y: 0 in the middle of the band and 1 at its edge, z: the thread of water along its lower side (light above, dark below), w: water left where the hand lifts off. */
      vec4 sweep(vec2 p, vec4 arc, vec4 go){
        if(go.z<=0.) return vec4(0.,9.,0.,0.); vec2 q=p-arc.xy; float ang=atan(q.y,q.x), r=length(q), s=(ang-go.x)/(go.y-go.x), run=abs(go.y-go.x)*arc.z/arc.w, v=(r-arc.z)/arc.w, over=max(max(-s,s-go.z)*run,0.); if(abs(v)>1.35||over>1.7) return vec4(0.,9.,0.,0.);
        // Everything the hand leaves runs the way it went: broad bands between the fingers, fine lines within them.
        float along=s*run, comb=noise(vec2(v*5.2+go.w*5.+.3*sin(along*.9),along*.16)), line=noise(vec2(v*21.+go.w*3.,along*.20+4.)), hair=noise(vec2(v*58.+go.w,along*.28)); if(over>1.3) return vec4(0.,9.,0.,0.);
        float d=length(vec2(max(abs(v)-.45,0.)*1.82,over*1.05))+(comb-.5)*(.14+.62*min(over,1.))+(line-.5)*.13*(1.-.6*min(over,1.))+(hair-.5)*.07*(1.-min(over,1.)), melt=mix(.10,.36,smoothstep(.0,.45,over));
        float face=smoothstep(.95,1.5,length((p-uFace.xy)/uFace.zw)), late=smoothstep(-.1,1.,s/max(go.z,.001)), rest=face*(smoothstep(.50,.92,line)*.30+smoothstep(.55,.95,hair)*.26+smoothstep(.56,.86,comb)*.34)*(.25+.75*late)*(.45+.75*v*v);
        float t=(v+.965+(noise(vec2(along*.8,go.w))-.5)*.10)/.026, there=smoothstep(.22,.62,noise(vec2(along*1.7,go.w*3.)))*smoothstep(.25,0.,over)*smoothstep(0.,.25,s);
        return vec4(smoothstep(.95+melt,.95-melt,d)*(1.-min(rest,.8)),d,(exp(-(t-.6)*(t-.6)*1.8)-.8*exp(-(t+.9)*(t+.9)*1.2))*there,smoothstep(.55,.95,d)*smoothstep(1.55,1.1,d)*smoothstep(-.1,.35,over)*step(.5,s)); }
      void main(){
        vec2 p=vU*vec2(uAsp,1.); float n=fbm(p*2.3+3.), n2=noise(p*9.+1.7);
        // The fog arrives where the steam was and creeps outwards; it leaves from the edges in.
        float mid=length((vU-vec2(.5,.52))*vec2(1.15,1.)), here=smoothstep(0.,.34,uFog*1.25-mid*.85-(n-.5)*.55+.02); float left=smoothstep(0.,.66,1.02+.66-uDry*1.84-length((vU-vec2(.5,.56))*vec2(1.18,1.12))*(1.15+.25*uDry)+(n-.5)*.34*min(1.,uDry*4.));
        float fog=here*left;
        vec4 w=sweep(p,uArc[0],uGo[0]), w1=sweep(p,uArc[1],uGo[1]), w2=sweep(p,uArc[2],uGo[2]); float clear=max(w.x,max(w1.x,w2.x)), ridge=w.z*(1.-w1.x)*(1.-w2.x)+w1.z*(1.-w.x)*(1.-w2.x)+w2.z*(1.-w.x)*(1.-w1.x), spill=max(w.w*(1.-w1.x),max(w1.w*(1.-w.x),w2.w*(1.-w1.x)));
        vec2 k=texture2D(tInk,vU).rg; float on=smoothstep(-.004,.004,uInk-k.g)*step(.004,k.r), grit=(noise(p*30.)-.5)*.05, aa=clamp(fwidth(k.r)*.75,.05,.22), line=smoothstep(.505-aa,.505+aa,k.r+grit)*on, lip=on*smoothstep(.16,.40,k.r+grit*.6)*(1.-smoothstep(.42,.56,k.r+grit)), shade=on*smoothstep(.0,.16,k.r)*smoothstep(.34,.16,k.r);
        // Yours: a finger on the glass, until it mists over again.
        float yours=texture2D(tHand,vU).r; yours+=(n2-.5)*.12*step(.02,yours); clear=max(clear,smoothstep(.28,.56,yours)*.92); float push=smoothstep(.10,.27,yours)*smoothstep(.44,.30,yours);
        vec2 bend=vec2(0.); float wet=0., shine=0., dark=0.;
        // Heavy drops, and the clean track each one leaves.
        for(int i=0;i<${DROPS};i++){ vec4 o=uDrop[i]; if(o.w<=0.||abs(p.x-o.x)>.03) continue; float x=o.x+(noise(vec2(p.y*9.,float(i)*7.))-.5)*.011, dx=p.x-x; if(abs(dx)>.02) continue; float track=smoothstep(o.z*.60,o.z*.28,abs(dx)*(1.+.7*noise(vec2(p.y*40.,float(i)))))*step(o.y,p.y)*smoothstep(uTop[i],uTop[i]-.05,p.y)*mix(.30,.85,smoothstep(uTop[i],o.y,p.y)); clear=max(clear,track*o.w);
          vec2 m=vec2(dx,p.y-o.y)/o.z; m.y*=m.y>0.?.62:.95; float r=length(m); if(r<1.){ float z=sqrt(1.-r*r); wet=max(wet,smoothstep(1.,.86,r)*o.w); bend=m; shine+=o.w*(smoothstep(.26,.08,length(m-vec2(-.34,.42)))*.8+smoothstep(.5,1.,-m.y)*.2); dark+=o.w*smoothstep(.45,1.,r)*smoothstep(-.3,.9,m.y)*.6; } }
        
        // What is behind the glass, sharp, and deep against the pale fog.
        vec3 room=texture2D(tA,vU).rgb; { float l=dot(room,vec3(.35,.5,.15)), hot=smoothstep(.17,.70,l); room=mix(room,mix(room,l*vec3(1.22,.74,.98),.38*(1.-hot))*mix(vec3(.34),vec3(1.25,1.0,.80),hot)+vec3(.008,.003,.018),uOn*(1.-uSun)); } vec4 me=clear+line>.005?her(p,0.):fog<.995?her(p,0.):vec4(0.); /* what the hand left behind stays off her */ clear=mix(clear,smoothstep(.0,.75,clear),me.a*.85); fog*=1.-clamp(max(clear,line)*(1.-uBack),0.,1.); vec3 sharp=room*(1.-me.a)+me.rgb, c=sharp;
        float lay=here*left*(1.-uBack);
        if(fog+wet+lip+line+abs(ridge)+spill+push>.001){
          // Where the words stand the fog is thick and even.
          float words=uOn*(1.-uSun)*(uAsp>.9?smoothstep(.47,.60,vU.x):smoothstep(.60,.48,vU.y)); vec4 b=texture2D(tBead,p*2.9), b2=texture2D(tBead,p*1.37+.37); float some=smoothstep(.42,.66,n); vec2 tip=(b.rg-.5)*b.b+(b2.rg-.5)*b2.b*some;
          // Beads that have run together: few, bigger, each with the room upside down in it and a thinner ring of fog around it.
          vec2 gp=p*17.+vec2(0.,.5*noise(p*3.)), id=floor(gp), at=vec2(hash(id+3.),hash(id+9.)); float h=hash(id), herd=noise(p*2.1+30.), size=h<(.50-.50*words)*smoothstep(.34,.66,herd)*(1.-.6*uSun)?mix(.035,.20,pow(hash(id+21.),3.)):0.; vec2 m=(gp-id-.2-.6*at)/max(size,.001); if(size>0.) m*=1.+.28*(noise(p*55.)-.5); m.y*=.9; float mr=length(m), big=size>0.?smoothstep(1.,.8,mr):0., ring=size>0.?smoothstep(2.3,1.,mr):0.;
          // Through the fog: light without shapes.
          vec2 u=vU-tip*vec2(.20/uAsp,.20); vec3 far=textureLod(tS,u,2.5).rgb, glow=textureLod(tS,vU,5.).rgb; vec4 me6=vec4(0.); if(fog>.01&&uOn>0.) me6=(her(p-tip*.16+vec2(.022,.01),6.)+her(p-tip*.16-vec2(.022,-.012),6.)+her(p-tip*.16+vec2(0.,-.026),6.))/3.; far=far*(1.-me6.a)+me6.rgb*1.1; glow*=1.-.5*me6.a;
          // Thick at the edges and in the lower corners, thin where the lamps warm the glass, and never even.
          float rim=smoothstep(.30,.80,length((vU-vec2(.5,.60))*vec2(.95,1.05))), thick=clamp(.40+(n-.47)*2.1+(fbm(p*.8+7.)-.47)*2.4+.46*rim-.75*smoothstep(.08,.45,lum(glow)),0.,1.); thick=mix(mix(thick,.80+.5*(n-.47),words*.85),.78+.7*(n-.47),uSun*.8);
          float sd=length((vU-uRise.xy)*vec2(uAsp,1.)); vec3 pearl=mix(vec3(.50,.40,.79),vec3(.80,.73,.98),smoothstep(-.1,1.,vU.y*.75+.5*n)); pearl=mix(pearl,mix(mix(vec3(1.02,.58,.40),vec3(.94,.46,.45),smoothstep(.05,.48,sd)),vec3(.50,.28,.55),smoothstep(.35,1.2,sd+.35*(n-.47)))*(.84+.3*n),uSun);
          vec3 milk=pearl*mix(.34,.97,smoothstep(0.,1.,thick))+far*mix(mix(1.35,.40,thick),.16,uSun)+glow*.24*(1.-uSun); milk*=1.+(b.a-.5)*.035;
          milk+=uSun*(vec3(1.25,.90,.54)*smoothstep(uRise.z*1.75,uRise.z*.4,sd+.02*(n-.47))*.68+vec3(1.,.50,.27)*exp(-sd*4.2)*.42);
          float bead=max(b.b,b2.b*some*.9); milk*=1.-.15*bead-.10*ring*(1.-big); milk+=(.35*pearl+.5*far)*clamp(dot(tip,vec2(-.5,.86)),-.25,.6)*.85;
          if(big>0.){ vec3 in1=textureLod(tS,clamp(vU-m*vec2(.07/uAsp,.09),0.,1.),1.6).rgb; vec3 bc=(in1*.85+pearl*.34)*(1.-.48*smoothstep(-.1,.95,m.y*.9+.2*mr))+pearl*(.35*smoothstep(.2,1.,-m.y)+.75*smoothstep(.34,.12,length(m-vec2(-.32,.40)))); milk=mix(milk,bc,big*.72); }
          c=mix(mix(sharp,far*.7+pearl*.30,smoothstep(.10,.7,fog)),milk,fog*.985);
          // What the hand pushed along: a thread of water on one side only, and specks where it lifted off.
          c=mix(c,pearl*.95+far*.25,max(ridge,0.)*.80*lay); c*=1.-.50*max(-ridge,0.)*lay; float speck=spill>.01?smoothstep(.30,.62,b2.b+.25*b.b)*spill*lay*(1.-her(p,2.).a):0.; c=mix(c,(pearl*.55+far*.6)*(1.+1.6*dot(b2.rg-.5,vec2(-.5,.86))),speck*.75); c=mix(c,c*.72+pearl*.36,push*.7*lay*(1.-clear));
          // The finger only takes the fog away: what shows in a stroke is the dark room. The water it moved stands in a soft bright edge, heavier underneath.
          if(k.r>.01&&on>0.){ vec2 g=vec2(texture2D(tInk,vU+vec2(.0012,0.)).r,texture2D(tInk,vU+vec2(0.,.0018)).r)-k.r; vec3 ink=mix(sharp,lum(sharp)*vec3(1.05,.72,1.1),.45)*.47/(1.+3.6*lum(sharp))+vec3(.010,.004,.022); c=mix(c,ink,line*lay*.97); c*=1.-.11*shade*lay*(1.-clear); c=mix(c,min(pearl*1.22+.08,vec3(1.04)),lip*lay*(.22+.78*smoothstep(-.02,.09,g.y))*(.72+.28*noise(p*60.))*(1.-clear)); c*=1.-.30*lay*line*smoothstep(0.,-.05,g.y)*(1.-smoothstep(.52,.66,k.r)); }
          if(wet>0.){ vec3 in0=textureLod(tS,clamp(vU-bend*vec2(.10/uAsp,.13),0.,1.),1.5).rgb; c=mix(c,in0*.8+pearl*.26,wet*left*here); c=c*(1.-dark*.6*here*left)+vec3(1.,.95,.96)*shine*here*left; }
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
