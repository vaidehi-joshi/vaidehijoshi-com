import { Matrix4, Mesh, type PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, type Texture, Vector3, Vector4 } from "three";
import { AIR, TOP, uAir, uLump } from "./clouds";
import type { Statue } from "./cream-figure";
import type { Kit } from "./kit";

/** How deep the cream goes, and where its layer begins. */
const DEEP = 32, LID = TOP + 0.6;

const u = {
  uInv: { value: new Matrix4() }, uCam: { value: new Matrix4() }, uEye: { value: new Vector3() }, uLump,
  /** Where the light comes from. Lower than it would be from the ball itself, and it swings on its own. */ uKey: { value: new Vector3(0, 1, 0) },
  /** The cream coming in: where the picture's middle is (x, z), half its height in metres, and how far it has come (0: black coffee, 1: nothing but cream). */ uPour: { value: new Vector4(0, 0, 30, 1) },
  /** 1: cream in coffee, paler, and darker the deeper it still is. 0: clouds at night. */ uCream: { value: 0 },
  /** 1: the colours of milk foam, for the way home. */ uFoam: { value: 0 },
  /** How strongly the ball shines through the cream that covers it. */ uUnder: { value: 0 },
  /** 1: no evening shade on the clouds right below us, for when we look straight down. */ uNear: { value: 1 },
  /** One pixel, in metres, for something a metre away. */ uFine: { value: 0.003 },
  /** The four figures, always in place: a calm bank of cloud (x, z, half its width, how flat) and a shadow for each. They stand in a zigzag, so every spot on the clouds belongs to just one of them: uSplit says where x and z change hands. */
  uPad: { value: [0, 1, 2, 3].map(() => new Vector4(0, 0, 1, 0)) }, uCastBy: { value: [0, 1, 2, 3].map(() => new Vector4(1, 1, 0, 0)) }, uShape0: { value: null as Texture | null }, uShape1: { value: null as Texture | null }, uShape2: { value: null as Texture | null }, uShape3: { value: null as Texture | null }, uSplit: { value: new Vector3() },
};

/** Cream and cloud are the same thing here: one soft volume, made to be seen from high above. */
const CREAM = (steps: number) => /* glsl */ `precision highp sampler3D; varying vec3 vD; uniform vec3 uEye,uKey; uniform sampler3D uLump; uniform vec4 uPour,uPad[4],uCastBy[4]; uniform vec3 uSplit; uniform sampler2D uShape0,uShape1,uShape2,uShape3; uniform float uCream,uFoam,uNear,uFine; ${AIR}
vec2 drift2(vec2 p){ return p+uT*vec2(.16,.07); }
/** Which figure this spot belongs to. */
int whose(vec2 p){ return p.x<uSplit.x?(p.y>uSplit.y?0:2):(p.y>uSplit.z?1:3); }
/** The calm bank a figure stands on, 1 in the middle. */
float bank(vec2 p){ vec4 b=uPad[whose(p)]; vec2 o=(p-b.xy)/vec2(b.z,78.); float r=max(0.,1.-dot(o,o)); return b.w*r*r*(3.-2.*r); }
/** How far under the surface the cream still is at this spot. It comes from below the picture and from the sides, and reaches the moon last. */
float deep(vec2 p, float wide){
  if(uPour.w>=1.) return 0.; vec2 o=(p-uPour.xy)/uPour.z; o+=(vec2(wide,textureLod(uN,p*.0051+.6,2.).g)-.5)*.7;
  vec4 f=vec4(length((o-vec2(-1.25,1.70))*vec2(.80,1.)),length((o-vec2(1.20,1.85))*vec2(.85,1.))+.08,length((o-vec2(2.70,-.50))*vec2(.9,1.))+.05,length((o-vec2(-2.85,-.80))*vec2(.9,1.))+.2); float far=-log(dot(exp(-f*5.),vec4(1.)))*.2;
  float came=uPour.w*3.3-.05-far+(textureLod(uN,drift2(p)*.0036+.37,2.5).r-.6)*.9; came=min(came,(uPour.w-.55)*5.5+length(o)*1.8);
  return 44.*pow(1.-clamp(came*.6,0.,1.),1.5); }
/** How high the heads reach over this spot. Where a figure stands, they make way for a calm bank. */
float calm=0., sunk=0.; float heads(vec2 q, float l){ calm=bank(q); vec2 p=drift2(q); float w=textureLod(uN,p*.00216,max(0.,l-2.)).g; sunk=deep(q,w); float a=textureLod(uN,p*.0036+.37,max(0.,l-1.)+.5+3.*smoothstep(3.,24.,sunk)).r, b=smoothstep(.30,.72,w); a*=a*mix(1.,a,uNear); return ${TOP.toFixed(2)}-1.-(mix(27.,40.,uNear)*(1.-a)+10.*(1.-b))*(1.-calm)-calm*1.2-sunk; }
/** Metres of cloud above this point's skin: below zero is open air. */
float inside(vec3 p, float h, float l){ vec3 q=p; q.xz=drift2(p.xz); q.y+=uT*.03; float big=textureLod(uLump,q*.0108,l).r, small=textureLod(uLump,q*.0585+.3,l+.5).r; return h-p.y+((big-.55)*14.+(small-.55)*4.)*(1.-calm*.6)*(1.-.62*smoothstep(0.,22.,sunk)); }
/** The figure between this point and the light: 1 is full shadow, softer the further it falls. */
float shadow(vec3 p){
  int w=whose(p.xz); vec4 at=uPad[w], by=uCastBy[w]; if(by.w<=.01) return 0.; float s=(at.y-p.z)/(abs(uKey.z)<.02?-.02:uKey.z); if(s<-1.) return 0.; s=max(s,0.);
  vec3 hit=p+uKey*s; vec2 uv=vec2((hit.x-at.x)/by.x,(hit.y-by.z)/by.y); if(abs(uv.x)>.6||uv.y>1.3) return 0.; uv.y=max(uv.y,.04); vec2 q=vec2(uv.x/1.2+.5,(uv.y+.3)/1.6); float l=log2((.10+s*.020)*853./by.x);
  return (w==0?textureLod(uShape0,q,l):w==1?textureLod(uShape1,q,l):w==2?textureLod(uShape2,q,l):textureLod(uShape3,q,l)).r*by.w*mix(1.,.55,smoothstep(30.,110.,s)); }
/** More light around a figure, so its whole shadow can be seen. */
float pool(vec2 p){ vec4 b=uPad[whose(p)]; vec2 o=(p-b.xy-vec2(0.,22.))/vec2(b.z,75.); float r=max(0.,1.-dot(o,o)); return b.w*r*r; }
/** Soft greys around the feet, so a figure stands on the cloud and never floats over it. By day also a calm shade behind it, which the pale letters stand out from. */
float touch(vec3 p){ int w=whose(p.xz); vec4 a=uPad[w], b=uCastBy[w]; if(b.w<=0.) return 0.; vec2 o=p.xz-a.xy, e=vec2(max(0.,abs(o.x)-b.x*.47),o.y); float q=dot(e,e); e=vec2(o.x/(b.x*.62+8.),(o.y+b.y*.9)/(b.y*1.25)); return b.w*max(.62*exp(-q*.09)+.22*exp(-q*.006),(.25+.35*uDawn)*exp(-dot(e,e)*1.1)); }
/** Mist with distance, but never when we look straight down. */
float veil(float s){ return (1.-exp(-max(0.,s-60.)*.0016))*(1.-uNear); }
void main(){
  vec3 d=normalize(vD); float flat1=smoothstep(.12,.75,length(d.xz)); if(d.y>-.0015){ gl_FragColor=vec4(haze(d),1.); return; }
  float s=max((uEye.y-(${LID.toFixed(2)}))/-d.y,0.), jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), left=1., seen=0.; vec3 sum=vec3(0.), Lk=normalize(vec3(uKey.x,max(uKey.y,.30),uKey.z));
  if(s>1500.&&uNear<.5){ gl_FragColor=vec4(air(vec3(d.x,min(d.y,-.004),d.z)),1.); return; } s+=jit*(.3+s*.008);
  float c0=dot(normalize(d.xz+1e-5),normalize(uMoon.xz)), k=mix(clamp(mix(.62,.42,uDawn)-.95*dot(d.xz,normalize(uMoon.xz)),0.,1.),c0>0.?1.-exp(-(1.-c0*c0)*4.):1.,smoothstep(.95,.25,-d.y)), moon=pow(max(0.,1.-k),2.); vec3 far3=haze(vec3(d.x,0.,d.z)); far3=mix(mix(uHor,uSide,.6),far3,flat1);
  vec3 amber=mix(vec3(1.),vec3(.76,.74,.50),uDawn), shadeC=uMid*.62+uZen*.5, poolC=(uHor*1.7+uSide*1.6+uHi*.08)*amber, lightC=mix(uHor*1.5+uSide*mix(1.,.5,uDawn),uSide*mix(3.,2.1,uDawn),k)+uHi*.06, creamC=vec3(1.24,1.05,.98), rimC=uDisc*.6, brew=vec3(.028,.020,.062);
  lightC=mix(lightC*mix(.675,1.35,clamp(moon+uDawn*.5,0.,1.)),creamC,uCream); shadeC=mix(shadeC,vec3(.085,.060,.165),uCream);
  lightC+=uDisc*.33*uNear*uDawn*(1.-k); lightC*=amber; lightC=mix(lightC,vec3(1.16,.81,.47),uFoam); shadeC=mix(shadeC,vec3(.36,.165,.095),uFoam); rimC*=1.-uFoam;
  float front=mix(mix(.5,1.,smoothstep(.80,.45,-d.y)),1.,uNear);
  for(int i=0;i<${steps};i++){
    vec3 p=uEye+d*s; if(p.y<${(LID - DEEP).toFixed(2)}||s>1500.) break; float l=clamp(log2(s*uFine*4.),0.,4.5), h=heads(p.xz,l), in1=inside(p,h,l), thick=mix(1.5+s*.004,3.,uNear), a0=smoothstep(0.,thick*2.,in1), step=max(.30+s*.0045,-in1*.55)*(.7+.6*fract(jit+float(i)*.618))*(1.+float(i)*.006);
    if(a0>0.){
      // In the coffee the moon in the middle lights the cream around it. Later light comes from the side, finds the heads and leaves the folds dark: one look close by for the lumps, one further off for whole banks.
      vec2 away=(uPour.xy-p.xz)/uPour.z; float far=length(away); vec3 L=normalize(mix(mix(Lk,vec3(Lk.x,.3,Lk.z),uNear),vec3(away.x/(far+.3),.55,away.y/(far+.3)),uCream)), p1=p+L*5., p2=p+L*18.; float to=inside(p1,heads(p1.xz,l),l), big=inside(p2,heads(p2.xz,l+1.),l+1.), open=exp(-max(0.,to)*mix(.45,.14,uNear))*mix(.45,1.,exp(-max(0.,big)*.12)), avg=heads(p.xz,l+3.5), /* lower than the clouds around it: a fold */ crease=smoothstep(-5.,1.75,h-avg+(textureLod(uLump,vec3(drift2(p.xz),p.y+uT*.03).xzy*.0108,l).r-.55)*11.2), sky=smoothstep(-14.,0.,p.y-(${TOP.toFixed(2)})), a=1.-exp(-a0*step*mix(.9,.6,uNear)), lit=1.-shadow(p), low=clamp((${TOP.toFixed(2)}-p.y)/16.,0.,1.);
      float spot=pool(p.xz)*.9*(1.-uCream); vec3 c=mix(shadeC,mix(lightC,poolC,spot),clamp((open*.8*mix(.45,1.,sky)+.14*sky)*mix(.16,1.,lit)+uCream*.12*sky,0.,1.)*mix(mix(.25,.5,uNear*(1.-uCream)),1.,crease)*mix(1.,(.5+.5*exp(-far*far*.4)),uCream)); c+=rimC*moon*open*open*.2*lit*(1.-spot*.7); c*=(1.-touch(p))*front;
      c=mix(c,brew+c*.05,(1.-exp(-max(0.,${TOP.toFixed(2)}-2.-p.y)*.055))*uCream);
      c=mix(c,far3,veil(s)); sum+=c*a*left; seen+=s*a*left; left*=1.-a; if(left<.02) break; }
    s+=step; }
  // Right at the bottom of the folds it is dark; while there is still coffee, that is what shows instead.
  float full=smoothstep(.93,1.,uPour.w); vec3 floor1=mix(mix(shadeC*.7,vec3(.050,.024,.018),uFoam),far3,veil(s)); sum+=floor1*left*full; seen+=s*left; left*=1.-full; sum=mix(sum,air(vec3(d.x,min(d.y,-.004),d.z)),smoothstep(700.,1450.,seen)*(1.-uNear)); gl_FragColor=vec4(sum,1.-left); }`;

/** Four neighbours, because it was drawn at half size. */
const SOFT = `vec4 soft(sampler2D m, vec2 p, vec2 res){ vec2 e=vec2(1.2,-1.2); return (texture2D(m,(p+e.xx)/res)+texture2D(m,(p+e.xy)/res)+texture2D(m,(p+e.yx)/res)+texture2D(m,(p+e.yy)/res))*.25; }`;
const SHEET = /* glsl */ `varying vec3 vW; uniform sampler2D tClouds; uniform vec2 uRes; uniform float uUnder; ${AIR} ${SOFT}
void main(){ vec4 c=soft(tClouds,gl_FragCoord.xy,uRes); vec3 d=normalize(vW-cameraPosition), o=c.rgb; if(c.a<.998) o+=inCup(d)*(1.-c.a);
  // Moonlight comes up through thin cream.
  if(uUnder>0.){ float m=length(onBall(d))/uMoon.w; o+=c.a*uUnder*(uDisc*.55*exp(-m*m*.55)+uGlow*1.1*exp(-m*.75))*(.62+.86*dot(c.rgb,vec3(.5))); } gl_FragColor=vec4(o,1.); }`;

/** Her cream, which is also the sea of cloud. `scene` is the film's own sky; the sheet in it that shows the usual clouds makes room for this one. */
export function makeCream(kit: Kit, scene: Scene) {
  const half = kit.target(0.5), ray = new Scene(), quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { ...uAir, ...u }, depthTest: false, depthWrite: false, vertexShader: `uniform mat4 uInv,uCam; varying vec3 vD; void main(){ vec4 v=uInv*vec4(position.xy,1.,1.); vD=(uCam*vec4(v.xyz/v.w,0.)).xyz; gl_Position=vec4(position.xy,1.,1.); }`, fragmentShader: CREAM(kit.phone ? 52 : 84) }));
  quad.frustumCulled = false; ray.add(quad); for (const o of [...scene.children]) if ((o as Mesh).isMesh) scene.remove(o);
  const sheet = new Mesh(new PlaneGeometry(7000, 7000).rotateX(-Math.PI / 2), new ShaderMaterial({ uniforms: { ...uAir, uUnder: u.uUnder, tClouds: { value: half.texture }, uRes: { value: kit.size.px } }, vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: SHEET })); sheet.position.y = TOP - 3; sheet.renderOrder = 4; sheet.frustumCulled = false;
  // The film's own sky, with more mist along the horizon, so the moon comes up out of it softly.
  const dome = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { ...uAir, uInv: u.uInv, uCam: u.uCam }, depthWrite: false, vertexShader: `uniform mat4 uInv,uCam; varying vec3 vD; void main(){ vec4 v=uInv*vec4(position.xy,1.,1.); vD=(uCam*vec4(v.xyz/v.w,0.)).xyz; gl_Position=vec4(position.xy,1.,1.); }`, fragmentShader: `varying vec3 vD; ${AIR} void main(){ vec3 d=normalize(vD); gl_FragColor=vec4(mix(air(d),haze(d),smoothstep(.085,.0,d.y)*.92),1.); }` })); dome.renderOrder = 5; dome.frustumCulled = false; scene.add(sheet, dome);
  return {
    u, ray, map: half.texture,
    /** Put figure i on the clouds: how flat they are under it, and how strong its shadow. They all face the same way. */
    stand(i: number, f: Statue, flat: number, dark: number) { const { x, y, z } = f.root.position, k = f.root.scale.x; u.uPad.value[i].set(x, z, k * f.width * 0.5 + 34, flat); u.uCastBy.value[i].set(k * f.width, k, y, dark); u[`uShape${i as 0 | 1 | 2 | 3}`].value = f.shape; },
    /** Draw it for where this camera is. */
    render(cam: PerspectiveCamera) { u.uInv.value.copy(cam.projectionMatrixInverse); u.uCam.value.copy(cam.matrixWorld); u.uEye.value.copy(cam.position); u.uFine.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / (kit.size.px.y / 2); sheet.position.x = cam.position.x; sheet.position.z = cam.position.z; kit.film(ray, cam, half); },
  };
}
