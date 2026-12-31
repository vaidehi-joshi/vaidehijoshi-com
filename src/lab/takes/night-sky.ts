import { BackSide, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, PlaneGeometry, RepeatWrapping, RGBAFormat, ShaderMaterial, SphereGeometry } from "three";
import { seeded } from "../film/sdf";
import { NOISE, uSky } from "../film/sky";

/** The clouds never rise above this. */
export const TOP = -1.45, DEEP = 9;
export const TAIL = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`;

/** Cloud shapes in one small tile: puffy in red, broad and smooth in green. */
function cotton() {
  const N = 256, rnd = seeded(21), out = new Uint16Array(N * N * 4), puff = new Float32Array(N * N), wide = new Float32Array(N * N);
  for (const [cells, amp] of [[7, 0.56], [15, 0.29], [31, 0.15]]) {
    const px = [...Array(cells * cells)].map(() => [rnd(), rnd(), 0.72 + rnd() * 0.5]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x / N) * cells, v = (y / N) * cells, cx = Math.floor(u), cy = Math.floor(v); let best = 9;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = px[((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)], dx = cx + i + p[0] - u, dy = cy + j + p[1] - v, d = Math.sqrt(dx * dx + dy * dy) * p[2]; const h = Math.max(0.12 - Math.abs(best - d), 0) / 0.12; best = Math.min(best, d) - h * h * 0.03; }
      puff[y * N + x] += amp * Math.sqrt(Math.max(0, 1 - Math.min(1, Math.max(0, best)) ** 2));
    }
  }
  for (const [cells, amp] of [[3, 0.55], [6, 0.3], [12, 0.15]]) {
    const g = [...Array(cells * cells)].map(rnd), at = (i: number, j: number) => g[((j + cells) % cells) * cells + ((i + cells) % cells)], s = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x / N) * cells, v = (y / N) * cells, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j); wide[y * N + x] += amp * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b); }
  }
  for (let i = 0; i < N * N; i++) { out[i * 4] = DataUtils.toHalfFloat(puff[i]); out[i * 4 + 1] = DataUtils.toHalfFloat(wide[i]); out[i * 4 + 3] = DataUtils.toHalfFloat(1); }
  const t = new DataTexture(out, N, N, RGBAFormat, HalfFloatType); t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export const uNight = { uT: uSky.uT, uDawn: uSky.uDawn, uN: { value: null as DataTexture | null } };
/** One sky for everything in the film: night, blue hour, sunrise. The clouds and the letters borrow their colours from it. */
export const AIR = /* glsl */ `
uniform float uT,uDawn; uniform sampler2D uN; ${NOISE}
const vec3 MOON=vec3(-.4320,.2592,-.8640), SUN=vec3(-.1287,.0545,.9902);
/** Three hours, one colour. */
vec3 hour(vec3 night, vec3 blue, vec3 day){ return mix(mix(night,blue,smoothstep(0.,.52,uDawn)),day,smoothstep(.45,1.,uDawn)); }
/** How much a direction faces the sun, around the horizon. */
float sunward(vec3 d){ return .5+.5*dot(normalize(d.xz+1e-5),normalize(SUN.xz)); }
/** Far away, everything turns into this. */
vec3 haze(vec3 d){ float s=sunward(d); return hour(vec3(.070,.044,.190)+vec3(.10,.08,.26)*pow(1.-s,5.), mix(vec3(.105,.090,.330),vec3(.640,.250,.300),s*s), mix(vec3(.330,.150,.330),vec3(.90,.36,.15),smoothstep(.45,1.,s))); }
vec3 air(vec3 d){
  float h=max(d.y,0.), s=sunward(d); vec3 low=haze(d);
  vec3 night=mix(vec3(.026,.016,.085),vec3(.008,.007,.03),smoothstep(0.,.65,h)); night+=vec3(.13,.06,.32)*exp(-h*8.)*.26;
  vec3 blue=mix(vec3(.080,.062,.330),vec3(.012,.014,.090),smoothstep(.05,.62,h)); blue=mix(mix(vec3(.200,.100,.360),vec3(.720,.270,.290),s*s),blue,smoothstep(0.,mix(.18,.36,s),h));
  vec3 day=mix(mix(vec3(.38,.16,.32),vec3(.92,.32,.12),smoothstep(.45,1.,s)),mix(vec3(.17,.075,.32),vec3(.30,.13,.42),s),smoothstep(-.02,.30,h)); day=mix(day,vec3(.05,.04,.2),smoothstep(.22,.9,h));
  float m=acos(clamp(dot(d,MOON),-1.,1.)), up=1.-smoothstep(.3,.7,uDawn);
  if(up>0.){
    vec3 q=normalize(d-MOON*dot(d,MOON)+1e-5)*m; float crater=m<.175?fbm(q.xy*16.+3.):0., disc=smoothstep(.172,.1705,m);
    night+=stars(d,82.)*smoothstep(.08,.34,h)*vec3(.75,.75,1.)*(1.-disc);
    vec3 face=vec3(.80,.74,1.)*(.52+.62*smoothstep(.3,.72,crater))*(1.-.5*smoothstep(.06,.17,m)); face=mix(face,low*2.2+.1,.55*smoothstep(.09,.0,d.y));
    night=mix(night,face,disc); night+=vec3(.34,.24,.85)*exp(-max(m-.17,0.)*7.)*.16*(1.-disc); blue=mix(blue,face*.8,disc*up);
  }
  float a=acos(clamp(dot(d,SUN),-1.,1.)); day+=vec3(1.,.42,.12)*exp(-a*5.)*.6+vec3(1.4,1.,.6)*smoothstep(.062,.052,a)*1.5; blue+=vec3(.9,.34,.24)*exp(-a*3.4)*.55;
  vec3 c=hour(night,blue,day);
  // The last clouds before the horizon.
  float ang=atan(d.z,d.x), e=.008+.075*(textureLod(uN,vec2(ang*.75+uT*.0006,.31),1.).r*.75+textureLod(uN,vec2(ang*2.3,.77),1.).r*.35-.42);
  float bank=smoothstep(e+.006,e-.012,d.y); vec3 far=low*mix(1.12,.92,smoothstep(e,-.01,d.y)); return mix(c,far,bank);
}
/** Height of the cloud sea under a point, in metres. */
float sea(vec2 p, float l){ p+=uT*vec2(.10,.05); float w=textureLod(uN,p*.0036,max(0.,l-2.)).g, a=textureLod(uN,p*.0088+.37,max(0.,l-1.5)).r, b=textureLod(uN,p*.031+.11,max(0.,l-.5)).r, c=textureLod(uN,p*.105+.53,l).r, v=1.60-(w*.70+a*.86+b*.27+c*.06); return ${TOP.toFixed(2)}-${DEEP.toFixed(2)}*min(1.,.5*(v+sqrt(v*v+.03))); }
vec3 cotton(vec3 p, vec3 d, float l){
  float h=sea(p.xz,l), deep=smoothstep(${(TOP - DEEP * 0.85).toFixed(2)},${(TOP - 0.15).toFixed(2)},p.y);
  float moon=clamp(.40+(h-sea(p.xz+normalize(MOON.xz)*3.4,l))*.34,0.,1.), sun=clamp(.40+(h-sea(p.xz+normalize(SUN.xz)*3.4,l))*.42,0.,1.), k=mix(moon,sun,smoothstep(.25,.75,uDawn));
  k*=mix(.12,1.,deep*deep); float s=sunward(d); k=mix(k,.18+.66*k,1.-abs(uDawn*2.-1.));
  vec3 c=mix(hour(vec3(.016,.012,.062),mix(vec3(.026,.024,.110),vec3(.090,.045,.165),s),vec3(.150,.055,.190)), hour(vec3(.190,.150,.470),mix(vec3(.210,.170,.560),vec3(.840,.360,.410),s*s),mix(vec3(.66,.30,.40),vec3(1.10,.50,.25),s)), k);
  float glow=pow(max(0.,dot(normalize(d.xz),normalize(MOON.xz))),14.)*(1.-smoothstep(.1,.5,uDawn)), blaze=pow(max(0.,dot(normalize(d.xz),normalize(SUN.xz))),18.)*smoothstep(.5,1.,uDawn);
  return c+vec3(.34,.29,.62)*glow*k*k*1.5+vec3(.75,.42,.16)*blaze*k*k;
}
`;

export function makeAir(phone: boolean) {
  uNight.uN.value = cotton();
  const dome = new Mesh(new SphereGeometry(1, 32, 20), new ShaderMaterial({ uniforms: uNight, side: BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD=(modelMatrix*vec4(position,0.)).xyz; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(vD,1.); gl_Position=p.xyww; }`,
    fragmentShader: `varying vec3 vD; ${AIR} void main(){ gl_FragColor=vec4(air(normalize(vD)),1.);${TAIL}}` })); dome.frustumCulled = false; dome.renderOrder = 5;
  // One flat sheet; the clouds are carved out of the space underneath it.
  const sheet = new Mesh(new PlaneGeometry(760, 760).rotateX(-Math.PI / 2), new ShaderMaterial({ uniforms: uNight,
    vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `varying vec3 vW; ${AIR} void main(){
      vec3 d=normalize(vW-cameraPosition); float dist=length(vW-cameraPosition), l=clamp(log2(dist*.03),0.,5.);
      // Stride as far as the clouds below allow, then feel the way in. The skin gets softer with distance, so ridges never flicker.
      float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), soft=.20+dist*.007, small=.16+dist*.011, step=small*j, left=1.; vec3 p=vW+d*step, at=vec3(0.);
      for(int i=0;i<${phone ? 30 : 48};i++){
        float over=sea(p.xz,l)-p.y, a=1.-exp(-smoothstep(-soft,soft*2.6,over)*min(step,small)*(1.6/soft)*.55); at+=p*a*left; left*=1.-a; if(left<.03||p.y<${(TOP - DEEP).toFixed(2)}) break;
        step=max(small,(-over-soft)*.92/(.62-d.y)); p+=d*step; }
      p=at+p*left; vec3 c=cotton(p,d,l); c=mix(c,haze(d),1.-exp(-max(0.,dist-18.)*.0062)); c=mix(c,air(vec3(d.x,min(d.y,-.004),d.z)),smoothstep(170.,360.,dist)); gl_FragColor=vec4(c,1.);${TAIL}}` })); sheet.position.y = TOP; sheet.renderOrder = 4; sheet.frustumCulled = false;
  return { dome, sheet };
}
