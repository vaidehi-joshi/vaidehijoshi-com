import { BackSide, Color, CustomBlending, HalfFloatType, LinearMipmapLinearFilter, Matrix3, Matrix4, Mesh, NoBlending, OneFactor, OneMinusSrcAlphaFactor, type PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry, type Texture, Vector2, Vector3, Vector4, WebGLRenderTarget } from "three";
import { NOISE } from "../film/sky";
import { AIR, STIR, TAIL, uAir, uLump } from "./clouds";
import type { Kit } from "./kit";
import { word } from "./letters";

// Colours are written the way they should look on the screen. `ink` undoes the film's tone curve, so that is how they come out.
const curve1 = (y: number) => { let lo = 0, hi = 12; for (let i = 0; i < 40; i++) { const x = (lo + hi) / 2; if ((x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081) < y) lo = x; else hi = x; } return lo; };
const ACES_IN = new Matrix3().set(0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777).invert(), ACES_OUT = new Matrix3().set(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602).invert();
const ink = (hex: string) => { const c = new Color(hex), v = new Vector3(c.r, c.g, c.b).applyMatrix3(ACES_OUT); v.set(curve1(v.x), curve1(v.y), curve1(v.z)).applyMatrix3(ACES_IN).multiplyScalar(0.6 / 1.12); return `vec3(${v.toArray().map((x) => x.toFixed(4))})`; };
/** One colour for each hour: moonlight, a low yellow moon, ember, sun. */
const hours = (...c: [string, string, string, string]) => `dusk(${c.map(ink)})`;

/** Everything here stands in a long row, seen from far away through a long lens. The figures stand at z = 0. */
export const uRow = {
  /** Banks behind the figures, nearest first: z, how high they reach, how coarse, and which cloud. */ uRank: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] },
  /** The bank in front of them: z of its crest and of its end near us, the slope of sight it stays under (so it never hides the figures' feet), and how far it drops towards us. */ uNear: { value: new Vector4(40, 78, 0, 5) },
  /** Half the width of the picture at the figures, the x of its middle, and how many times bigger than in the coffee the ball is. */ uView: { value: new Vector4(20, 0, 0, 0) },
  /** The moon's face, painted once, see FACE. */ tFace: { value: null as Texture | null },
  /** The circle of light the sun leaves behind, like the rim of a cup: how big (as the ball is measured), and how bright. */ uRim: { value: new Vector2(1, 0) },
  /** 1: the sky is the wide open one from clouds.ts instead of the close-up one. */ uWideSky: { value: 0 },
};
const COMMON = /* glsl */ `${AIR} uniform vec4 uView; uniform sampler2D tFace; uniform float uWideSky;
vec3 dusk(vec3 a, vec3 b, vec3 c, vec3 d){ return mix(mix(mix(a,b,smoothstep(0.,.27,uDawn)),c,smoothstep(.24,.57,uDawn)),d,smoothstep(.5,1.,uDawn)); }
/** Seen this close, the ball has its own colours. */
vec3 discHi(){ return ${hours("#e9e5f8", "#f6e5c8", "#ffa764", "#ffd984")}; }
vec3 discLo(){ return ${hours("#cec7ef", "#efc59c", "#e2502f", "#f58a3a")}; }
/** How close to the ball, measured on the picture: 1 at its edge and inside, fading out over a picture's height or so. */
float near1(vec2 q, float fall){ return exp(-max(length(q)-1.,0.)*uView.z*fall); }
/** Mist, lit by the ball behind it: bright under the ball, deep out at the sides. */
vec3 mist(vec3 d){ vec2 q=onBall(d)/uMoon.w; float k=exp(-q.x*q.x*1.1); vec3 c=mix(${hours("#1f1862", "#2f1a60", "#4a1850", "#64284f")},${hours("#6a5fc4", "#8a66b4", "#c45c44", "#ea9a50")},k); return uWideSky>0.?mix(c,haze(d),uWideSky):c; }
vec3 heavens(vec3 d){
  vec2 q=onBall(d)/uMoon.w; float m=length(q), h=max(d.y,0.), g=near1(q,.75);
  vec3 c=mix(${hours("#0c0a30", "#150b36", "#1c0a36", "#2a0f46")},${ink("#06051c")},smoothstep(.15,.85,h)); c=mix(c,${hours("#40369c", "#593488", "#832a55", "#a8463c")},g*.85); c=mix(c,${hours("#8b82e0", "#d0a3bc", "#ff7f52", "#ffb25c")},near1(q,5.)*.34);
  if(m<1.01){ float big=smoothstep(1.,2.1,uView.z); vec3 face=texture2D(tFace,q*.48+.5).rgb, disc=mix(discLo(),discHi(),smoothstep(-.9,.8,q.y));
    disc=mix(disc,disc*vec3(.25,.255,.30),(1.-mix(face.b,face.r,big))*uPale)*(1.+(face.g-.5)*big*uPale*2.1)*(1.-.16*pow(clamp(m,0.,1.),5.)); c=mix(c,disc,smoothstep(1.005,.995,m)); }
  return mix(c,mist(d),.8*exp(-max(d.y+.005,0.)*48.));
}
`;

/** The moon from close by, painted once. Blue is the face the coffee shows; red is the same seas with sharper shores, and green is everything small: craters with bright rims, and a young one with pale streaks around it. */
const FACE = /* glsl */ `varying vec2 vQ; ${NOISE}
vec2 pits(vec2 p, float n, float few){ p*=n; vec2 i=floor(p), c=fract(p), s=vec2(0.); for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(x,y), k=i+g+n; if(hash(k+11.9)<few) continue; float a=hash(k+5.3), r=mix(.07,.42,a*a*a); vec2 o=c-g-.15-.7*vec2(hash(k+3.1),hash(k+7.7)); float m=length(o)/r, e=(m-1.)*4.2, rim=exp(-e*e);
  s.x+=rim*.55-.42*smoothstep(1.,.55,m)+.18*exp(-max(m-1.,0.)*2.5)+rim*.55*dot(o/max(length(o),1e-4),vec2(.64,-.77)); s.y+=hash(k+2.2)>.86?exp(-m*m*.55):0.; } return s; }
float rays(vec2 q, vec2 at, float size){ vec2 o=(q-at)/size; float r=length(o)+1e-4; vec2 w=o/r; float a=noise(w*3.1+at*91.)*.65+noise(w*9.+at*37.)*.35, torn=.35+1.1*fbm(q*9.+at*11.); return smoothstep(.34,.80,a)*exp(-r*1.15)*smoothstep(.06,.22,r)*torn+smoothstep(.12,.05,r)*.55+exp(-r*3.2)*.5; }
void main(){ vec2 q=vQ; float r=min(length(q),.999), n=fbm(vec2(q.x,-q.y)*2.75+3.); vec2 u=q*asin(r)/max(r,1e-3); // craters near the edge are seen from the side
  float fine=fbm(u*7.+20.)-.47, finer=fbm(u*26.+5.)-.47, land=smoothstep(.37,.61,n+fine*.20+finer*.05); vec2 a=pits(u,2.6,.62), b=pits(u+3.,5.5,.45), c=pits(u+7.,12.,.35), d=pits(u+1.,26.,.3);
  float small=a.x*.20+b.x*.24+c.x*.22+d.x*.16, young=a.y*.1+b.y*.25+c.y*.30, ray=rays(q,vec2(-.36,.40),.36);
  gl_FragColor=vec4(clamp(land+young*.5*(1.-land)+ray*.30*(1.-land),0.,1.),.5+(small*mix(.75,1.,land)+fine*.55+finer*.6+young*.15+ray*.08)*.46,smoothstep(.3,.72,n),1.); }`;

/** The clouds, walked through ray by ray like the ones in clouds.ts, but in ranks: first the long bank in front of the figures, or the four behind them. Each is dark at its crest with a lit edge, and sinks into bright mist, so the next one stands off against it. Premultiplied, to be laid over the picture. */
const BANKS = (near: boolean, steps: number) => /* glsl */ `precision highp sampler3D; varying vec3 vD; uniform vec3 uEye; uniform sampler3D uLump; uniform sampler2D tNear; uniform vec2 uRes; uniform vec4 uRank[4],uNear; uniform mat4 projectionMatrix; ${COMMON} ${STIR}
/** Every bank moves on its own, very slowly. */
vec2 drift(vec2 p, float id){ return p+vec2(uT*(.16+.05*id)+id*57.,id*31.); }
/** How high the cloud stands over this spot. g: how coarse. */
float heads(vec2 q, float g, float l){ float a=textureLod(uN,q*.0105/g+.37,l+1.).r, w=textureLod(uN,q*.0042/g,l).g; return -(1.-clamp(w*.62+a*.72,0.,1.))*16.*g; }
/** Metres of cloud above this point's skin; below zero is open air. */
float inside(vec3 q, float h, float g, float l, out float big){ vec3 r=q/g; r.y+=uT*.02; big=textureLod(uLump,r*.024,l).r; float small=textureLod(uLump,r*.09+.3,l+.5).r; big=big*.70+small*.30; return h-q.y+(big-.55)*8.*g; }
/** Never higher than the roof, however high the heads want to go: the figures' feet stay in the open. */
float under(float roof, float over){ return roof-log(1.+exp(-over*.7))/.7; }
/** Clouds rise towards both sides of the picture and leave the middle free. */
float aisle(float x){ return smoothstep(.45,1.15,abs(x-uView.y)/uView.x); }
void main(){
  vec3 d=normalize(vD), L=normalize(vec3(MOON.x,max(MOON.y,0.)+.28,MOON.z)), M=mist(d); vec4 sum=vec4(0.); stir(); float left=1., jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 shadeC=${hours("#110c38", "#1e0d3c", "#230a35", "#2e0f3a")}, lightC=${hours("#4a40a4", "#6a4090", "#9a3850", "#b55c36")}, rimC=${hours("#c9c2f6", "#f0d0bc", "#ffa468", "#ffd080")}; vec2 qb=onBall(d)/uMoon.w; float road=exp(-qb.x*qb.x*.9);
${near ? /* glsl */ `
  float s=(uEye.z-uNear.y)/-d.z, e=(uEye.z-uNear.x)/-d.z; // from our end to the crest
  if(uEye.y+d.y*e>uNear.z*70.+5.){ gl_FragColor=vec4(0.); return; } s=max(s,0.); s+=jit*.9;
  for(int i=0;i<${steps};i++){
    if(s>e+9.||left<.02) break; vec3 p=uEye+d*s, q=p-carried*s; q.xz=drift(q.xz,0.); float k=clamp((e-s)/(e-max((uEye.z-uNear.y)/-d.z,0.)),0.,1.), back=max(0.,s-e), big, side=aisle(p.x), roof=uNear.z*(uEye.z-p.z)+side*2.2-1.2-back*back*.06, h=under(roof,1.5+heads(q.xz,1.,0.)-k*uNear.w)-opened*s, in1=min(inside(q,h,1.,0.,big),roof+.6-p.y+(big-.75)*3.6);
    if(uWideSky>0.) in1=mix(in1,max(in1,roof+.35-k*uNear.w-p.y+max(-.25,(big-.5)*3.2)),smoothstep(0.,.4,uWideSky)); // from further back you look down into the folds, so there they are only so deep: no holes
    float a0=smoothstep(0.,1.3,in1), st=max(.55+s*.004,-in1*.55);
    if(a0>0.){ float b2; vec3 q2=q+L*3.; float to=inside(q2,under(roof,1.5+heads(q2.xz,1.,0.)-k*uNear.w)-opened*s,1.,0.,b2), open=exp(-max(0.,to)*.62), a=1.-exp(-a0*st*1.3), sky=clamp(1.+(p.y-h)*.2,0.,1.);
      float far=1.-smoothstep(0.,.62,k); vec3 c=mix(shadeC*(.65+.7*big),lightC,clamp(open*(.08+.3*far)+sky*.08*big,0.,1.)); c=mix(c,rimC,road*open*open*(1.-a0*.6)*(.06+.5*far)); c=mix(c,M,.15*far*far);
      sum.rgb+=c*a*left; left*=1.-a; }
    s+=st; }
  if(left<.03) left=0.; sum.a=1.-left; gl_FragColor=sum; }` : /* glsl */ `
  if(texture2D(tNear,gl_FragCoord.xy/uRes).a>.985){ gl_FragColor=vec4(0.); return; }
  for(int r=0;r<4;r++){ vec4 R=uRank[r]; float id=float(r)+1., g=R.z, T=9.*g, e=(uEye.z-R.x+T)/-d.z, s=(uEye.z-R.x-T)/-d.z; if(left<.02) break; if(uEye.y+d.y*s>R.y+6.*g) continue; s+=jit*1.2*g; float deep=1.-exp(-(uEye.z-R.x-100.)*.0042);
    for(int i=0;i<${steps};i++){
      if(s>e||left<.02) break; vec3 p=uEye+d*s, q=p-carried*s; q.xz=drift(q.xz,id+R.w); float z=(p.z-R.x)/T, big, nest=aisle(mix(uView.y,p.x,110./s))*2.4*g, h=R.y+heads(q.xz,g,0.)+nest-z*z*5.*g-opened*s, in1=inside(q,h,g,0.,big), a0=smoothstep(0.,1.3*g,in1), st=max(1.3*g,-in1*.6);
      if(a0>0.){ float b2; vec3 q2=q+L*3.*g; float to=inside(q2,R.y+heads(q2.xz,g,0.)+nest-z*z*5.*g-opened*s,g,0.,b2)/g, open=exp(-max(0.,to)*.62), a=1.-exp(-a0*st*1.3/g), sink=1.-exp(-max(0.,R.y+nest-1.5*g-p.y)*.3/g);
        vec3 c=mix(shadeC*(.6+.8*big),lightC,clamp(open*.35+.12*big,0.,1.)); c=mix(c,rimC,road*open*open*(1.-a0*.6)); c=mix(c,M,1.-(1.-deep)*(1.-sink*.85)); sum.rgb+=c*a*left; left*=1.-a; }
      s+=st; } }
  if(left<.03) left=0.; sum.a=1.-left; gl_FragColor=sum; }`}`;

/** Sky and ball, and on the way out the circle the sun leaves behind, lit from the left like the cup on her table. */
const DOME = /* glsl */ `varying vec3 vD; uniform vec2 uRim; ${COMMON} void main(){ vec3 d=normalize(vD), c=vec3(0.);
  // While the sky is turning into coffee, or back, the same ripple runs through both, so there is only ever one ball.
  if(uCup<1.){ vec3 e=d; if(uCup>0.){ vec2 q=onBall(d), s=slope(vec2(q.x,-q.y)*4.,4.,.16)*2.*(1.-uWideSky); e=normalize(d/dot(d,-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]))-vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*s.x+vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*s.y); } c=uWideSky<1.?heavens(e):air(d); if(uWideSky>0.&&uWideSky<1.) c=mix(c,air(d),uWideSky); }
  if(uCup>0.) c=mix(c,inCup(d),uCup);
  if(uRim.y>0.){ vec2 q=onBall(d)/uRim.x; float m=length(q)-1., lit=pow(.5+.5*dot(normalize(q+1e-5),vec2(-.86,.51)),1.7); c=mix(c,${ink("#f7cfa0")},(smoothstep(-.085,-.012,m)*smoothstep(.016,-.006,m)*(.05+.62*lit)+smoothstep(.10,.0,abs(m+.01))*.05)*uRim.y); }
  gl_FragColor=vec4(c,1.);${TAIL}}`;

/** Nearly a silhouette: deep violet faces, and light from behind catching every edge. */
const DARK = /* glsl */ `varying vec3 vN,vW; uniform float uFoot,uTall,uTurn; ${COMMON} void main(){
  vec3 n=normalize(vN), d=normalize(vW-cameraPosition); float up=clamp((vW.y-uFoot)/uTall,0.,1.), edge=1.-smoothstep(.35,.97,dot(n,-d)); vec2 to=vec2(cos(uTurn),sin(uTurn));
  vec3 c=mix(${hours("#1c1450", "#24114a", "#2c0c3e", "#380f34")},${hours("#0b072c", "#10062a", "#160423", "#1e0728")},smoothstep(0.,.55,up));
  float around=.5+.5*dot(normalize(n.xy+1e-4),to); c=mix(c,${hours("#e9e5ff", "#fff0dc", "#ffb984", "#ffe8b4")},edge*mix(.05,.9,pow(around,3.)));
  gl_FragColor=vec4(c,1.);${TAIL}}`;

/** The whole picture between the two cups. `render` has to run before it is shown. */
export function makeRow(kit: Kit) {
  const scene = new Scene(), uniforms = { ...uAir, ...uRow }, back = kit.target(0.5), front = kit.target(0.5), view = { uInv: { value: new Matrix4() }, uCam: { value: new Matrix4() }, uEye: { value: new Vector3() }, uLump, tNear: { value: front.texture }, uRes: { value: kit.size.px.clone() } };
  const RAY = `uniform mat4 uInv,uCam; varying vec3 vD; varying vec2 vS; void main(){ vS=position.xy*.5+.5; vec4 v=uInv*vec4(position.xy,1.,1.); vD=(uCam*vec4(v.xyz/v.w,0.)).xyz; gl_Position=vec4(position.xy,1.,1.); }`;
  const march = (near: boolean) => { const s = new Scene(), m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { ...uniforms, ...view }, blending: NoBlending, depthTest: false, depthWrite: false, vertexShader: RAY, fragmentShader: BANKS(near, near ? (kit.phone ? 26 : 34) : kit.phone ? 8 : 11) })); m.frustumCulled = false; s.add(m); return s; }, one = march(true), two = march(false);
  /** Lays what was drawn at half size over the picture. Four taps smooth out the grain of the ray steps. */
  const sheet = (t: typeof back, order: number) => { const m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { t: { value: t.texture }, uRes: { value: kit.size.px } }, transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, vertexShader: `void main(){ gl_Position=vec4(position.xy,0.,1.); }`, fragmentShader: `uniform sampler2D t; uniform vec2 uRes; void main(){ vec2 p=gl_FragCoord.xy, e=vec2(1.2,-1.2); vec4 c=texture2D(t,(p+e.xx)/uRes)+texture2D(t,(p+e.xy)/uRes)+texture2D(t,(p+e.yx)/uRes)+texture2D(t,(p+e.yy)/uRes); gl_FragColor=c*.25; }` })); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
  const face = new WebGLRenderTarget(1536, 1536, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, depthBuffer: false }), paint = new Scene(), page = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ depthTest: false, vertexShader: `varying vec2 vQ; void main(){ vQ=position.xy/.96; gl_Position=vec4(position.xy,0.,1.); }`, fragmentShader: FACE })); face.texture.anisotropy = 4; page.frustumCulled = false; paint.add(page); kit.film(paint, kit.cam, face); uRow.tFace.value = face.texture;
  const far = sheet(back, 1), close = sheet(front, 3);
  const sky = new Mesh(new SphereGeometry(1, 32, 20), new ShaderMaterial({ uniforms, side: BackSide, depthWrite: false, vertexShader: `varying vec3 vD; void main(){ vD=(modelMatrix*vec4(position,0.)).xyz; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(vD,1.); gl_Position=p.xyww; }`, fragmentShader: DOME })); sky.frustumCulled = false; sky.renderOrder = 0; scene.add(sky);
  return { scene, scenes: [one, two], /** Draw the clouds for where the camera is. on: false while none are in the picture. */ render(cam: PerspectiveCamera, on: boolean) { far.visible = close.visible = on; if (!on) return; view.uInv.value.copy(cam.projectionMatrixInverse); view.uCam.value.copy(cam.matrixWorld); view.uEye.value.copy(cam.position); view.uRes.value.set(back.width, back.height); kit.film(one, cam, front); kit.film(two, cam, back); } };
}

/** One figure. Capitals are 1 tall before scaling. */
export function silhouette(text: string) {
  const { geometry, width } = word(text, { depth: 0.24, bevel: 0.024, round: 5, tidy: 0.0075 }), u = { uFoot: { value: 0 }, uTall: { value: 1 }, uTurn: { value: 2 } };
  const solid = new Mesh(geometry, new ShaderMaterial({ uniforms: { ...uAir, ...uRow, ...u }, /* so that it comes after the banks behind it */ transparent: true, vertexShader: `varying vec3 vN,vW; void main(){ vN=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: DARK })); solid.renderOrder = 2;
  return { solid, width, /** x and y of its foot, k: how tall, turn: around its own middle, light: where along its edges the light is (an angle), up: 0 hides it. */ put(x: number, y: number, k: number, turn: number, light: number, up: number) { solid.visible = up > 0.002; if (!solid.visible) return; solid.position.set(x, y, 0); solid.rotation.y = turn; solid.scale.setScalar(k); u.uFoot.value = y; u.uTall.value = k; u.uTurn.value = light; } };
}
