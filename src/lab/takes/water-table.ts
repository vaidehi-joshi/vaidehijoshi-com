import { CatmullRomCurve3, CircleGeometry, DoubleSide, LatheGeometry, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SplineCurve, type Texture, TubeGeometry, Vector2, Vector3, Vector4 } from "three";
import foamUrl from "../../assets/me/water-foam.webp?url";
import { NOISE } from "../film/sky";
import { ease, mix, ramp, type Kit } from "./kit";
import { DISC, HEAD, lake } from "./water-shaders";

/** Everything here is measured in cups: R is the width of her coffee from the middle to the wall. */
const R = 0.0412, /** Table, this far under the foam. */ DEEP = 0.084, LIP = 0.0046, SUN = [0.76, -0.65], SLANT = 1.75;
const LIGHT = /* glsl */ `
#define SUNWARD vec2(${SUN[0]},${SUN[1]})
const vec3 SUNLIGHT=vec3(1.04,.715,.430), SHADE=vec3(.170,.122,.300);
uniform float uDusk; uniform vec4 uBars;
/** Early light through a tall window, as it lies on the table. Soft, because the window is a long way off. */
float window(vec3 p){
  // The panes are placed so that no bar ever falls across her face or the words.
  vec2 q=p.xz-SUNWARD*${SLANT.toFixed(2)}*p.y; float b=dot(q,vec2(.65,.76)), a=q.y-.16*q.x+.9, w=1.;
  for(int i=-1;i<=1;i++) w*=smoothstep(.09,.50,abs(b-uBars.x-float(i)*uBars.y)); for(int i=-1;i<=2;i++) w*=smoothstep(.09,.52,abs(a-uBars.z-float(i)*uBars.w));
  return w*smoothstep(-5.7,-5.2,b)*smoothstep(8.2,7.7,b);
}
vec3 lit(float sun, float sky){ return (SUNLIGHT*sun+SHADE*sky)*(1.-uDusk); }
`;
/** Two octaves are plenty for wood. */
const SOFT = /* glsl */ `float two(vec2 p){ return noise(p)*.5+noise(p*2.03+17.)*.25+.11; }`;
const VERT = `varying vec3 vW,vN; varying vec2 vU; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;

/** Table and paper, and the shadows lying on both. */
const TABLE = /* glsl */ `varying vec3 vW,vN; uniform vec4 uPaper; uniform vec2 uTilt; uniform vec3 uHandle[7]; ${NOISE} ${SOFT} ${LIGHT}
float seg(vec2 p, vec2 a, vec2 b, out float u){ vec2 d=b-a; u=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*u); }
vec2 onPaper(vec2 q){ q-=uPaper.xy; return vec2(q.x*uTilt.x+q.y*uTilt.y,q.y*uTilt.x-q.x*uTilt.y); }
/** The paper remembers being a roll: both ends lift off the table. */
float lift(float y){ float k=y/uPaper.w; return .06+.07*pow(smoothstep(.60,1.04,k),2.)+.03*pow(smoothstep(-.64,-1.04,k),2.); }
float teeth(float x){ return abs(fract(x*9.)-.5)*.058; }
float sheet(vec2 l){ float rough=(noise(l*vec2(2.,7.)+4.)-.5)*.012; return max(abs(l.x)-uPaper.z+rough,abs(l.y)-uPaper.w-.02+teeth(l.x)); }
/** Shadow of cup and handle at a point this high above the table. */
float cup(vec2 q, float high){
  vec2 away=-SUNWARD*${SLANT.toFixed(2)}; float u, d=seg(q,away*(0.-high),away*(2.14-high),u), s=smoothstep(mix(.03,.42,u),-mix(.02,.30,u),d-1.06); float h=9., top=0.;
  for(int i=0;i<6;i++){ float v; vec3 a=uHandle[i], b=uHandle[i+1]; float e=seg(q,a.xy+away*(a.z-high),b.xy+away*(b.z-high),v); if(e<h){ h=e; top=mix(a.z,b.z,v); } }
  return max(s,smoothstep(.05+.13*top,-.02-.06*top,h-.107));
}
void main(){
  vec2 q=vW.xz/${R}, l=onPaper(q); float e=sheet(l), px=fwidth(e), in1=smoothstep(px,-px,e); vec3 col=vec3(0.);
  if(in1<1.){
    // Violet stained oak: long grain, short pores, one joint between two boards.
    vec2 o=vec2(q.x*.97+q.y*.24,q.y*.97-q.x*.24); float bow=two(o*vec2(.20,.42)+9.)*2.4, line=fract((o.y+bow)*2.3+two(vec2(o.x*.5,o.y*3.))*.5), rings=smoothstep(.0,.72,line)*smoothstep(1.,.86,line), pores=smoothstep(.56,.82,noise(vec2(o.x*3.1,o.y*58.+bow*30.))), wash=two(q*.45+3.), joint=smoothstep(.0,.035,abs(o.y+2.05));
    vec3 body=mix(vec3(.166,.086,.316),vec3(.145,.074,.288),rings)*(1.-.13*pores)*(.80+.38*wash)*mix(.35,1.,joint); float w=window(vec3(q.x,0.,q.y)), c=w>.004?cup(q,0.):0.;
    vec2 from=onPaper(q+SUNWARD*${SLANT.toFixed(2)}*lift(onPaper(q+SUNWARD*.15).y)); float hp=lift(from.y), ps=smoothstep(.03+.5*hp,-.03-.4*hp,max(abs(from.x)-uPaper.z,abs(from.y)-uPaper.w+.01));
    float near=exp(-max(length(q)-1.0,0.)*2.1), under=exp(-max(e,0.)*7.)*.45, sun=w*(1.-c)*(1.-ps);
    col=body*lit(sun,(1.-.62*near)*(1.-.5*under)*(.86+.2*wash))+SUNLIGHT*(.020-.008*pores)*sun*(1.-uDusk);
  }
  // The receipt.
  if(in1>0.){
    float k=l.y/uPaper.w, high=lift(l.y), bend=.52*pow(smoothstep(.58,1.05,k),1.6)-.46*pow(smoothstep(-.60,-1.05,k),1.6)+.022*sin(l.y*2.1+l.x*.5+1.), pw=window(vec3(q.x,high,q.y)), pc=pw>.004?cup(q,high):0.;
    vec3 paper=vec3(.900,.872,.815)*(.985+.03*noise(l*38.)); col=mix(col,paper*lit(pw*(1.-pc)*clamp(.93+bend*.62,0.,1.3),1.55+.25*bend)*(1.+.05*smoothstep(-.05,0.,e)),in1);
  }
  gl_FragColor=vec4(col,1.); }`;
const CLAY = /* glsl */ `varying vec3 vW,vN; ${NOISE} ${LIGHT}
void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vW), L=normalize(vec3(SUNWARD.x*${SLANT.toFixed(2)},1.,SUNWARD.y*${SLANT.toFixed(2)})); vec3 p=vec3(vW.x/${R},(vW.y+${DEEP})/${R},vW.z/${R});
  float w=window(p), r=length(p.xz), inner=step(r,1.03)*smoothstep(2.16,1.98,p.y), nl=max(dot(n,L),0.); float side=dot(normalize(p.xz+1e-4),SUNWARD); float own=mix(1.,smoothstep(.2,-.35,side),inner);
  float low=smoothstep(0.,1.9,p.y); vec3 c=vec3(.90,.875,.87)*lit(w*nl*1.28*own,(.42+.62*max(n.y,0.))*mix(.52,1.,low)*mix(1.,.72,inner));
  vec3 h=normalize(L+v); float spec=pow(max(dot(n,h),0.),70.)*.85+pow(max(dot(n,h),0.),16.)*.10, f=pow(1.-max(dot(n,v),0.),4.); c+=(SUNLIGHT*spec*w*own+SHADE*f*.42)*(1.-uDusk); c+=vec3(.30,.15,.50)*.10*(1.-low)*w; c*=mix(1.,smoothstep(-.05,.34,dot(n,v)),.8*(1.-inner)); gl_FragColor=vec4(c,1.); }`;
/** The lake, turning into coffee, turning into foam with her in it. */
const FOAM = /* glsl */ `varying vec3 vW,vN; uniform sampler2D uMap; uniform float uSpan,uR,uBrew,uMilk,uWide,uSwirl,uGold; ${HEAD} ${LIGHT}
${SOFT} float fbm3o(vec2 p){ return two(p)+noise(p*4.12+51.)*.125-.05; }
void main(){
  vec2 p=vW.xz/${R}; float r=length(p), a=atan(p.y,p.x); vec3 d=normalize(vW-cameraPosition); vec2 s; float F; vec3 c=vec3(0.); if(uBrew<.999) c=mirror(vW.xz*uSpan,d,distance(vW,cameraPosition)*uSpan,uR,s,F);
  float sw=uSwirl, arm=sin(a*2.+log(r+.06)*3.4-sw*5.+uT*.05); vec2 drift=vec2(0.); if(sw>.001) drift=vec2(fbm(p*2.3+uT*.03+5.),fbm(p*2.3-uT*.025+19.))-.5;
  float w=window(vec3(p.x,${(DEEP / R).toFixed(3)},p.y)), rim=smoothstep(1.03,.90,length(p+SUNWARD*${((LIP / R) * SLANT).toFixed(3)})); w*=rim; vec3 day=lit(w,.92-.30*smoothstep(.80,1.,r));
  if(uMilk<1.||uWide<1.3) c=mix(c,(vec3(.150,.058,.022)*(.7+.6*two(p*3.+drift)))*day+c*.10,uBrew);
  // Milk: first only as wide as the reflected disc, then out to the wall in two slow arms.
  float reach=min(1.,uWide*1.15)*sw*uMilk, e=r-arm*.26*reach+drift.x*.50*reach, milk=1.-smoothstep(uWide-.01-.24*reach,uWide+.008+.05*reach,e);
  vec2 q=p+drift*sw*.35; float blur=sw*9.; vec2 uv=vec2(q.x,-q.y)*.5/.985+.5; float ink=textureLod(uMap,uv,blur).r; ink=pow(ink,1.72)*1.42*smoothstep(1.02,.94,length(q));
  // Her hair gathers first, then her whole face at once, never one eye before the other.
  float come=clamp(1.-sw/.42,0.,1.)*1.5; ink*=smoothstep(0.,.85,come-.42*smoothstep(.62,.12,length(p-vec2(.02,-.06)))-.16*smoothstep(.35,.75,r)*(.5+.5*sin(a*2.+log(r+.06)*3.4)));
  ink+=smoothstep(.30,.95,.5+.5*sin(a*2.+log(r+.06)*3.4-sw*5.+1.9+drift.y*5.))*.42*smoothstep(1.1,.2,r)*smoothstep(.20,.80,sw);
  float n1=fbm3o(p*9.+drift), crema=smoothstep(.845,1.005,r+(n1-.5)*.085); ink+=crema*.50+smoothstep(.95,1.01,r)*.22;
  // Fine foam, and a few real bubbles along the wall.
  vec2 g=p*27., id=floor(g), fr=fract(g)-.5; float h1=hash(id+7.), rad=.16+.26*hash(id+3.), b=length(fr-(vec2(hash(id+1.),hash(id+5.))-.5)*.36), on=step(.60,h1)*smoothstep(.885,.965,r)*smoothstep(1.,.985,r); float ringb=smoothstep(.07,.0,abs(b-rad))*on, core=smoothstep(rad,rad-.08,b)*on, spark=smoothstep(.10,.0,length(fr-(vec2(hash(id+1.),hash(id+5.))-.5)*.36-SUNWARD*rad*.55))*on;
  ink+=core*.16; vec3 foam=vec3(.945,.810,.625)*exp(-ink*vec3(1.98,2.42,2.72)); foam*=.975+.035*two(vec2(p.x*.8+p.y*.6,p.y*.8-p.x*.6)*46.)+.02*n1; foam*=1.+ringb*.16;
  vec3 top=foam*day*1.02+vec3(1.,.86,.66)*spark*.5*w; top=mix(top,vec3(3.0,1.85,1.02)*mix(.94,1.,smoothstep(1.,.2,r)),uGold);
  // At first it is simply the reflected sun, spreading.
  top=mix(mix(uLow,uDisc,smoothstep(-.9,.5,-p.y/max(uWide,.1)))*.86,top,smoothstep(.12,.92,uMilk)); c=mix(c,top,milk*smoothstep(0.,.25,uMilk)); gl_FragColor=vec4(c,1.); }`;

const LID = /* glsl */ `uniform sampler2D uStill; uniform vec3 uSun; uniform vec2 uRes; void main(){ vec2 s=gl_FragCoord.xy/uRes; float d=length((s*2.-1.)*vec2(uRes.x/uRes.y,1.)-uSun.xy), a=smoothstep(uSun.z*.42,uSun.z+.002,d); if(a<.003) discard; gl_FragColor=vec4(texture2D(uStill,s).rgb,a); }`;

/** Her cup on a table in the early light, and what she always has. It starts out as the lake and ends up as the sun. */
export function makeTable(kit: Kit, when: { /** The lake is the coffee. */ over: number; /** The paper arrives. */ bill: number; /** The cup sets off to become the sun. */ leave: number; /** How high above the coffee we start, and how much lake that is. */ low: number; span: number }) {
  const RAD = Math.PI / 180, scene = new Scene(), cam = new PerspectiveCamera(50, 1, 0.004, 20), up = new Vector3(0, 0, -1), bill = kit.part("receipt"), light = { uDusk: { value: 0 }, uBars: { value: new Vector4(3.35, 4.6, 2.15, 3.2) } };
  const turn = 0.6, along = [[1.05, 1.74], [1.3, 1.78], [1.5, 1.55], [1.54, 1.18], [1.4, 0.84], [1.18, 0.64], [1.02, 0.6]].map(([r, y]) => new Vector3(Math.cos(turn) * r, Math.sin(turn) * r, y));
  const paper = { uPaper: { value: new Vector4(9, 0, 1, 1) }, uTilt: { value: new Vector2(1, 0) } };
  const table = new Mesh(new PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), new ShaderMaterial({ uniforms: { ...light, ...paper, uHandle: { value: along } }, vertexShader: VERT, fragmentShader: TABLE })); table.position.y = -DEEP; table.renderOrder = 2; scene.add(table); // drawn last: covered wood costs nothing
  const clay = new ShaderMaterial({ uniforms: light, vertexShader: VERT, fragmentShader: CLAY, side: DoubleSide });
  const wall = new SplineCurve([[0.036, -DEEP + 0.0004], [0.0405, -DEEP + 0.003], [0.0438, -0.05], [0.045, -0.012], [0.0453, LIP - 0.0032], [0.0448, LIP - 0.0006], [0.0436, LIP], [0.0424, LIP - 0.0008], [0.0416, LIP - 0.003], [0.0412, -0.004]].map(([x, y]) => new Vector2(x, y)));
  scene.add(new Mesh(new LatheGeometry(wall.getPoints(72), 160), clay), new Mesh(new TubeGeometry(new CatmullRomCurve3(along.map((v) => new Vector3(v.x * R, v.z * R - DEEP, v.y * R))), 60, 0.0044, 18), clay));
  const foamU = { ...lake, ...light, uMap: { value: kit.picture(foamUrl) as Texture }, uSpan: { value: when.span }, uR: { value: DISC }, uBrew: { value: 0 }, uMilk: { value: 0 }, uWide: { value: 0 }, uSwirl: { value: 1 }, uGold: { value: 0 } };
  scene.add(new Mesh(new CircleGeometry(0.0415, 160).rotateX(-Math.PI / 2), new ShaderMaterial({ uniforms: foamU, vertexShader: VERT, fragmentShader: FOAM })));
  const shot = kit.target(), lid = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { uStill: { value: shot.texture }, uSun: { value: new Vector3() }, uRes: { value: kit.size.px } }, transparent: true, depthTest: false, depthWrite: false, vertexShader: `void main(){ gl_Position=vec4(position.xy,0.,1.); }`, fragmentShader: LID })); lid.frustumCulled = false; lid.renderOrder = 999; lid.visible = false; kit.world.add(lid);

  // Where the cup rests in the frame: middle and radius, in halves of the screen's height. The paper is exactly as big as the words on it.
  let rest = [0, 0, 1], where = new Vector3(), size = new Vector2(1, 1), pixel = 1, shape = ""; const LENS = 24, TILT = 1.7 * RAD;
  const plan = () => {
    const { w, h, tall } = kit.size, bw = bill?.offsetWidth || 400, bh = bill?.offsetHeight || 600, id = `${w}x${h}x${bw}x${bh}`; if (id === shape) return; shape = id; const half = h / 2, tan = Math.tan((LENS / 2) * RAD);
    const r = tall ? Math.max(50, Math.min(w * 0.31, h * 0.19, (h - bh - 112) / 2.24)) : Math.min(half * 0.7, w * 0.2), air = Math.max(16, (h - 57 - bh - 2.24 * r) / 3);
    let x = tall ? w * 0.5 : w * 0.315, px = tall ? w / 2 : (x + r * 1.14 + w) / 2; const y = tall ? 57 + air + r * 1.12 : h * 0.515, py = tall ? h - Math.max(air, 20) - bh / 2 : h * 0.52;
    // On a narrow laptop the two slide apart, so the handle never lies on the words.
    if (!tall && x + r * 1.38 + 28 > px - bw / 2) { px = Math.min(x + r * 1.38 + 28 + bw / 2, w - bw / 2 - 24); x = px - bw / 2 - 28 - r * 1.38; }
    rest = [(x - w / 2) / half, (half - y) / half, r / half]; const far = R / (rest[2] * tan); pixel = ((far + DEEP) * tan) / half;
    where.set(-rest[0] * far * tan + (px - w / 2) * pixel, 0, rest[1] * far * tan + (py - half) * pixel); size.set(((bw / 2) * pixel) / R, ((bh / 2) * pixel) / R);
  };
  const sun = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3();
  const look = (x: number, y: number, r: number, lens: number, sway: number) => { const tan = Math.tan((lens / 2) * RAD), far = R / (r * tan); kit.aim([-x * far * tan, far, y * far * tan, -x * far * tan, 0, y * far * tan, lens], { cam, up, near: 0.004, sway: far * sway }); return far; };
  const px = (v: Vector3) => { v.project(cam); v.x *= kit.size.w / 2; v.y *= -kit.size.h / 2; return v; };
  return {
    scene,
    /** Returns false once there is nothing left of it to see. home: points the other camera at the sunrise. */
    draw(t: number, home: (t: number) => void) {
      plan(); const { w, h, tall } = kit.size, { over, leave } = when, rise = ramp(t, over, over + 1.5), slide = ramp(t, over + 0.3, over + 1.55), off = ramp(t, leave, leave + 1.2), hold = ease(t, over + 1.5, leave);
      let x = rest[0] * slide, y = rest[1] * slide, r = Math.exp(mix(Math.log(R / (when.low * Math.tan(25 * RAD))), Math.log(rest[2]), rise)) * (1 + 0.018 * hold); const lens = mix(50, LENS, ramp(t, over + 0.05, over + 1.3));
      if (t > leave) { home(t); sun.set(-0.13, 0.055, 1).normalize().multiplyScalar(60).add(kit.cam.position).project(kit.cam); const sr = Math.tan(0.057) / Math.tan((kit.cam.fov / 2) * RAD); x = mix(x, (sun.x * w) / h, off); y = mix(y, sun.y, off); r = Math.exp(mix(Math.log(r), Math.log(sr), off)); }
      const far = look(x, y, r, lens, 0.03 * ease(t, over + 0.5, over + 1.5) * (1 - off));
      const milk = ease(t, over + 0.06, over + 0.75), wide = (far * Math.tan(DISC)) / R; foamU.uBrew.value = ease(t, over + 0.1, over + 0.7); foamU.uMilk.value = milk; foamU.uWide.value = mix(Math.min(wide, 1.1), 1.35, ramp(t, over + 0.3, over + 1.25)); foamU.uSwirl.value = Math.max(1 - ramp(t, over + 0.45, over + 1.75), 0.9 * ramp(t, leave + 0.05, leave + 1.1)); foamU.uGold.value = ease(t, leave + 0.45, leave + 1.15);
      light.uDusk.value = 0.5 * ease(t, leave + 0.35, leave + 1.2); if (tall) light.uBars.value.set(5, 6.3, 6.3, 7.3); else light.uBars.value.set(3.3 + 0.26 * hold, 4.6, 2.05 + 0.2 * hold, 3.2);
      // The sun creeps along while you read. The paper slides in under the light and comes to rest a little crooked.
      const come = ramp(t, when.bill, when.bill + 0.9), miss = 1 - come, tilt = (tall ? 1.1 * RAD : TILT) + miss * 0.16; paper.uTilt.value.set(Math.cos(tilt), Math.sin(tilt));
      a.copy(where); a.x += miss * (tall ? 0.2 * w : 0.52 * w) * pixel; a.z += miss * (tall ? 0.78 * h : 0.12 * h) * pixel; a.y = -DEEP; paper.uPaper.value.set(a.x / R, a.z / R, size.x, size.y);
      if (bill) { const k = 100 * pixel; b.set(a.x + Math.cos(tilt) * k, -DEEP, a.z + Math.sin(tilt) * k); c.set(a.x - Math.sin(tilt) * k, -DEEP, a.z + Math.cos(tilt) * k); px(a); px(b); px(c); bill.style.transform = `translate(-50%,-50%) matrix(${((b.x - a.x) / 100).toFixed(5)},${((b.y - a.y) / 100).toFixed(5)},${((c.x - a.x) / 100).toFixed(5)},${((c.y - a.y) / 100).toFixed(5)},${a.x.toFixed(2)},${a.y.toFixed(2)})`; }
      const open = ramp(t, leave + 0.95, leave + 1.95); lid.visible = false; if (open <= 0) return kit.show(scene, 0.26, cam);
      if (open < 1) { kit.film(scene, cam, shot); lid.visible = true; (lid.material as ShaderMaterial).uniforms.uRes.value.copy(kit.size.px); (lid.material as ShaderMaterial).uniforms.uSun.value.set(x, y, open * 6.5); }
      kit.show(kit.world, 0.26);
    },
    clear() { lid.visible = false; },
  };
}
