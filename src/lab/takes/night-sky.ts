import { BackSide, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, PlaneGeometry, RepeatWrapping, RGBAFormat, ShaderMaterial, SphereGeometry, type Texture, Vector3, Vector4 } from "three";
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

export const uNight = { uT: uSky.uT, uDawn: uSky.uDawn, uN: { value: null as DataTexture | null },
  /** Where the moon is, and how big it looks. */ uMoon: { value: new Vector4(-0.432, 0.2592, -0.864, 0.172) },
  /** The sun comes up from behind the clouds. */ uSun: { value: new Vector3(-0.1287, 0.0545, 0.9902) },
  /** The word whose shadow is lying on the clouds: its shape, where it stands (x, z, cos, sin) and its width, height, foot and strength. */
  uText: { value: null as Texture | null }, uPlace: { value: new Vector4(0, 0, 1, 0) }, uCast: { value: new Vector4(1, 1, 0, 0) } };
/** One sky for everything in the film: night, blue hour, sunrise. The clouds and the letters borrow their colours from it. */
export const AIR = /* glsl */ `
uniform float uT,uDawn; uniform sampler2D uN,uText; uniform vec4 uMoon,uPlace,uCast; ${NOISE}
#define MOON uMoon.xyz
uniform vec3 uSun;
#define SUN uSun
/** Three hours, one colour. */
vec3 hour(vec3 night, vec3 blue, vec3 day){ return mix(mix(night,blue,smoothstep(0.,.52,uDawn)),day,smoothstep(.45,1.,uDawn)); }
/** How much a direction faces the sun, around the horizon. */
float sunward(vec3 d){ return .5+.5*dot(normalize(d.xz+1e-5),normalize(SUN.xz)); }
/** Far away, everything turns into this. */
vec3 haze(vec3 d){ float s=sunward(d); return hour(vec3(.070,.044,.190)+vec3(.10,.08,.26)*pow(1.-s,5.), mix(vec3(.105,.090,.330),vec3(.640,.250,.300),s*s), mix(vec3(.330,.150,.330),vec3(.90,.36,.15),smoothstep(.45,1.,s)))+vec3(.105,.085,.250)*pow(max(0.,dot(normalize(d.xz+1e-5),normalize(MOON.xz))),7.)*(1.-smoothstep(.05,.45,uDawn)); }
vec3 air(vec3 d){
  float h=max(d.y,0.), s=sunward(d); vec3 low=haze(d);
  vec3 night=mix(vec3(.026,.016,.085),vec3(.008,.007,.03),smoothstep(0.,.65,h)); night+=vec3(.13,.06,.32)*exp(-h*8.)*.26;
  vec3 blue=mix(vec3(.080,.062,.330),vec3(.012,.014,.090),smoothstep(.05,.62,h)); blue=mix(mix(vec3(.200,.100,.360),vec3(.720,.270,.290),s*s),blue,smoothstep(0.,mix(.18,.36,s),h));
  vec3 day=mix(mix(vec3(.38,.16,.32),vec3(.92,.32,.12),smoothstep(.45,1.,s)),mix(vec3(.17,.075,.32),vec3(.30,.13,.42),s),smoothstep(-.02,.30,h)); day=mix(day,vec3(.05,.04,.2),smoothstep(.22,.9,h));
  float up=1.-smoothstep(.3,.7,uDawn);
  if(up>0.){
    // Measured on the picture, not on the sphere, so a wide lens never stretches the moon into an egg.
    vec3 F=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]), R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), U=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    float dm=dot(MOON,F), dd=dot(d,F), size=uMoon.w; vec2 q=dm>.2&&dd>.05?vec2(dot(d,R),dot(d,U))/dd-vec2(dot(MOON,R),dot(MOON,U))/dm:vec2(9.); float m=length(q)/size, disc=smoothstep(1.006,.996,m), crater=m<1.05?fbm(q/size*2.8+3.):0.;
    vec3 face=vec3(1.04,.95,1.12)*(.74+.46*smoothstep(.3,.72,crater))*(1.-.26*smoothstep(.45,1.,m)); face=mix(face,low*2.4+vec3(.16,.13,.26),.62*smoothstep(.115,.0,d.y));
    night=mix(night,face,disc); night+=(vec3(.36,.27,.88)*exp(-max(m-1.,0.)*1.15)*.20+vec3(.40,.34,.70)*exp(-max(m-1.,0.)*7.)*.16)*(1.-disc); blue=mix(blue,face*.8,disc*up);
  }
  float a=acos(clamp(dot(d,SUN),-1.,1.)); day+=vec3(1.,.42,.12)*exp(-a*5.)*.6+vec3(1.4,1.,.6)*smoothstep(.062,.052,a)*1.5; blue+=vec3(.9,.34,.24)*exp(-a*3.4)*.55;
  vec3 c=hour(night,blue,day);
  // The last clouds before the horizon: two soft ranks of them, melting into the haze.
  float ang=atan(d.z,d.x), y=d.y, far=textureLod(uN,vec2(ang*.62+uT*.0005,.31),2.5).r*.75+textureLod(uN,vec2(ang*1.7,.77),3.5).r*.25, close=textureLod(uN,vec2(ang*1.15-uT*.0004,.09),3.).r*.8+textureLod(uN,vec2(ang*3.1,.52),3.5).r*.2;
  c=mix(c,low,exp(-max(y,0.)*(15.-7.*far))*.85); float e=.004+.120*far*far, g=-.010+.075*close*close;
  c=mix(c,low*.80,smoothstep(e+.030,e-.045,y)*.34); c=mix(c,low,smoothstep(g+.018,g-.024,y)*.70); return mix(c,low,smoothstep(.012,-.004,y));
}
/** Height of the cloud sea under a point, in metres. It swells up in a wide ring around the house, where the words stand. */
float sea(vec2 p, float l){ float far=length(p); p+=uT*vec2(.10,.05); float w=textureLod(uN,p*.0036,max(0.,l-2.)).g, ring=(far-56.-(textureLod(uN,p*.0110+.7,max(0.,l-2.)).g-.5)*20.)/9., a=textureLod(uN,p*.0088+.37,max(0.,l-1.5)).r, b=textureLod(uN,p*.031+.11,max(0.,l-.5)).r, c=textureLod(uN,p*.105+.53,l).r, v=(1.60-(w*.70+a*.86+b*.27+c*.06))*(1.-.62*exp(-ring*ring)); return ${TOP.toFixed(2)}-${DEEP.toFixed(2)}*min(1.,.5*(v+sqrt(v*v+.03))); }
/** The same without the finest puffs, a fifth quicker: enough to find the way in. */
float swell(vec2 p, float l){ float far=length(p), v; p+=uT*vec2(.10,.05); float w=textureLod(uN,p*.0036,max(0.,l-2.)).g, a=textureLod(uN,p*.0088+.37,max(0.,l-1.5)).r, b=textureLod(uN,p*.031+.11,max(0.,l-.5)).r, ring=9.; if(abs(far-56.)<38.) ring=(far-56.-(textureLod(uN,p*.0110+.7,max(0.,l-2.)).g-.5)*20.)/9.; v=(1.60-(w*.70+a*.86+b*.27+.033))*(1.-.62*exp(-ring*ring)); return ${TOP.toFixed(2)}-${DEEP.toFixed(2)}*min(1.,.5*(v+sqrt(v*v+.03))); }
/** The word standing between this point and the moon: 1 is full shadow. Softer the further it falls. */
float shade(vec3 p){
  if(uCast.w<.01) return 0.; vec2 along=uPlace.zw, out2=vec2(-along.y,along.x), to=uPlace.xy-p.xz; float n=dot(MOON.xz,out2), s=dot(to,out2)/(abs(n)<.02?.02:n); if(s<0.) return 0.;
  vec3 hit=p+MOON*s; vec2 uv=vec2(dot(hit.xz-uPlace.xy,along)/uCast.x,(hit.y-uCast.z)/uCast.y); if(abs(uv.x)>.6||uv.y>1.3) return 0.; uv.y=max(uv.y,.06);
  return textureLod(uText,vec2(uv.x/1.2+.5,(uv.y+.3)/1.6),log2((.13+s*.013)*853./uCast.x)).r*uCast.w*smoothstep(1.,13.,s)*mix(1.,.62,smoothstep(22.,62.,s));
}
vec3 cotton(vec3 p, vec3 d, float l){
  float h=sea(p.xz,l), deep=smoothstep(${(TOP - DEEP * 0.85).toFixed(2)},${(TOP - 0.15).toFixed(2)},p.y), dark=1.-smoothstep(.05,.45,uDawn), lit=1.-shade(p)*dark;
  float moon=clamp(.40+(h-sea(p.xz+normalize(MOON.xz)*3.4,l))*.36,0.,1.)*mix(.16,1.,lit), sun=clamp(.40+(h-sea(p.xz+normalize(SUN.xz)*3.4,l))*.42,0.,1.), k=mix(moon,sun,smoothstep(.25,.75,uDawn));
  k*=mix(.12,1.,deep*deep); float s=sunward(d); k=mix(k,.18+.66*k,1.-abs(uDawn*2.-1.));
  vec3 c=mix(hour(vec3(.013,.010,.055),mix(vec3(.026,.024,.110),vec3(.090,.045,.165),s),vec3(.150,.055,.190)), hour(vec3(.175,.140,.450),mix(vec3(.210,.170,.560),vec3(.840,.360,.410),s*s),mix(vec3(.66,.30,.40),vec3(1.10,.50,.25),s)), k);
  // The moon's road across the clouds.
  float face=max(0.,dot(normalize(d.xz),normalize(MOON.xz))), road=(pow(face,10.)*.35+pow(face,70.)*.65)*dark, blaze=pow(max(0.,dot(normalize(d.xz),normalize(SUN.xz))),18.)*smoothstep(.5,1.,uDawn);
  return c+vec3(.62,.56,.94)*road*k*k*2.9*lit+vec3(.75,.42,.16)*blaze*k*k;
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
        float over=swell(p.xz,l)-p.y, a=1.-exp(-smoothstep(-soft,soft*2.6,over)*min(step,small)*(1.6/soft)*.55); at+=p*a*left; left*=1.-a; if(left<.03||p.y<${(TOP - DEEP).toFixed(2)}) break;
        step=max(small,(-over-soft)*.92/(.62-d.y)); p+=d*step; }
      p=at+p*left; vec3 c=cotton(p,d,l); c*=mix(1.,mix(.50,1.,smoothstep(6.,46.,dist)),1.-smoothstep(.05,.6,uDawn)); c=mix(c,haze(d),1.-exp(-max(0.,dist-18.)*.0062)); c=mix(c,air(vec3(d.x,min(d.y,-.004),d.z)),smoothstep(170.,360.,dist)); gl_FragColor=vec4(c,1.);${TAIL}}` })); sheet.position.y = TOP; sheet.renderOrder = 4; sheet.frustumCulled = false;
  return { dome, sheet };
}
