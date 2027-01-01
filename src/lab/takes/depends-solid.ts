import { AddEquation, BoxGeometry, CustomBlending, LatheGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, BackSide, DoubleSide, Vector2, Vector3, Vector4, type Texture } from "three";
import { BUST, BUSTFIELD, FIELD } from "./depends-words";

/**
 * One solid, cut from several sides at once. Each cut is a shape on a card, pushed through space towards the one spot it
 * is meant for. Seen from that spot, everything that is left lies exactly inside the shape.
 * Cuts come in two directions, a quarter turn apart. What is left is where both agree.
 */
export const LOW = -1.45, WALL = 5.6;
const v4 = () => new Vector4(0, 1, 15, 1);
export const makeUniforms = (words: Texture, bust: Texture, her: Texture) => ({
  uWords: { value: words }, uBust: { value: bust }, uHer: { value: her }, uPic: { value: null as Texture | null },
  /** Four cuts, two per direction. Where its spot is (x, z), how far, and how much it is squeezed from top to bottom. */ uV: { value: [v4(), v4(), v4(), v4()] },
  /** Which word. */ uM: { value: [v4(), v4(), v4(), v4()] }, /** 0 a word, 1 her, 2 a picture cut into blocks. */ uKind: { value: [0, 0, 0, 0] }, /** How far the cut has closed in on nothing: 0 is all there, 9 is gone. */ uGone: { value: [9, 9, 9, 9] },
  /** The blocks, one per cell of the picture: middle and half width across it, middle and half length along the way we look. */ uBlock: { value: Array.from({ length: 8 }, v4) }, /** How many cells, and half the width of all. */ uCells: { value: new Vector2(8, 1) },
  /** For each direction: the cut whose spot has a lamp on it, and the lamp. */ uSpot: { value: [0, 2] }, uLamp: { value: [new Vector3(), new Vector3()] }, /** Is there a picture on what faces that spot? */ uPaint: { value: [0, 0] },
  /** Half the picture's size, and how much of its texture is in use. */ uPicS: { value: new Vector3(1, 1, 1) }, uWrap: { value: 0.0001 }, uPicLit: { value: 0 },
  uBox: { value: new Vector3(3, 0.9, 1.5) }, /** Size of a pixel, one step away. */ uPx: { value: 0.001 }, uRound: { value: 0.02 }, uCalm: { value: 0 }, /** Per direction: 1 when we stand exactly in its spot. Then every side is edge-on, and edges must not flicker. */ uExact: { value: [0, 0] }, /** How tight the pool of light on the wall is, per direction. */ uPool: { value: [1, 1] },
});
export type Uniforms = ReturnType<typeof makeUniforms>;

const CUTS = /* glsl */ `
uniform sampler2D uWords,uBust; uniform vec4 uV[4],uM[4],uBlock[8]; uniform vec2 uCells; uniform float uKind[4],uGone[4],uPaint[2]; uniform int uSpot[2]; uniform vec3 uLamp[2];
vec2 onto(vec4 v, vec3 p, out float q){ q=v.z/(v.z-dot(p.xz,v.xy)); return vec2(dot(p.xz,vec2(v.y,-v.x)),p.y)*q; }
/** How far from the edge of one cut, and how far we may walk if it changes this slowly along our way. */
float cut(int i, vec3 p, float slow, out float go){
  vec4 v=uV[i]; float q, d, kind=uKind[i]; vec2 c=onto(v,p,q); c.y*=v.w; q=1./max(q,.5);
  if(kind<.5){ const vec2 h=vec2(${FIELD[0]}-.01,${FIELD[1]}-.01); vec2 e=clamp(c,-h,h); d=(dot(textureLod(uWords,e/(h+.01)*.5+.5,0.),uM[i])+length(c-e))*q; go=d/slow; }
  else if(kind<1.5){ const float h=${BUSTFIELD}-.01; vec2 e=clamp(c,-h,h); d=(textureLod(uBust,e/(h+.01)*.5+.5,0.).r+length(c-e))*q; go=d/slow; }
  else { // Blocks side by side: only the one we are in front of and its neighbours can be the nearest.
    float a=dot(p.xz,v.xy), cell=2.*uCells.y/uCells.x; int k=int(floor((c.x/uCells.y*.5+.5)*uCells.x)), n=int(uCells.x)-1; d=cell; go=cell/slow;
    for(int j=-1;j<2;j++){ vec4 s=uBlock[clamp(k+j,0,n)]; float x=abs(c.x-s.x)-s.y, y=abs(a-s.z)-s.w; d=min(d,max(x*q,y)); go=min(go,max(x*q/slow,y)); } float y=(abs(c.y)-.5)*q; d=max(d,y); go=max(go,y/slow); }
  return d; }
`;
const SOLID = /* glsl */ `
uniform sampler2D uPic,uHer; uniform vec3 uPicS; uniform vec3 uBox; uniform float uPx,uRound,uWrap,uPicLit,uCalm,uExact[2]; varying vec3 vP; float none;
float along(int e, vec3 p){ int i=e*2; float d=9.; if(uGone[i]<1.) d=cut(i,p,1.,none)+uGone[i]; if(uGone[i+1]<1.) d=min(d,cut(i+1,p,1.,none)+uGone[i+1]); return d; }
float both(float a, float b){ float h=max(uRound-abs(a-b),0.)/uRound; return max(a,b)+h*h*uRound*.25; }
float solid(vec3 p){ return both(along(0,p),along(1,p)); }
/**
 * The distance, and how far we may safely walk. Along its own line of sight a cut never changes, so a ray that runs nearly
 * along that line can take long steps; without this, rays that graze a side would crawl. We are inside only where both directions agree, so the longer step counts.
 */
vec4 slow; float ahead(vec3 p, out float go){
  vec2 d=vec2(9.), g=vec2(9.); for(int i=0;i<4;i++) if(uGone[i]<1.){ float w, x=cut(i,p,slow[i],w)+uGone[i]; w+=uGone[i]; if(i<2){ d.x=min(d.x,x); g.x=min(g.x,w); } else { d.y=min(d.y,x); g.y=min(g.y,w); } }
  float o=both(d.x,d.y); go=max(o,max(g.x,g.y)); return o; }
vec3 facing(vec3 p){ const vec2 k=vec2(1.,-1.)*.0095; return normalize(k.xyy*solid(p+k.xyy)+k.yyx*solid(p+k.yyx)+k.yxy*solid(p+k.yxy)+k.xxx*solid(p+k.xxx)); }
/** Can this point be seen from the spot of direction e? On the way there only the other direction can be in the way, and in a picture only as far as the block we are in. Also tells if it is in plain view, ignoring soft shadow. The point called deep is the same one a little under the skin, so that we ask the right block. */
vec3 deep; float seen(int e, vec3 p, vec3 l, out float plain){
  plain=0.; float s=.035, r=1., end=9.; int o=uSpot[e]; if(uKind[o]>1.5){ float q; vec4 v=uV[o]; vec2 c=onto(v,deep,q); vec4 b=uBlock[clamp(int(floor((c.x/uCells.y*.5+.5)*uCells.x)),0,int(uCells.x)-1)]; end=b.z+b.w-dot(p.xz,v.xy); }
  for(int i=0;i<16;i++){ vec3 q=p+l*s; if(s>end||any(greaterThan(abs(q),uBox))) break; float d=along(1-e,q); if(d<-.003) return 0.; r=min(r,.5+d*22./(s+.25)); s+=clamp(d*.95,.03+.004*float(i),.7); } plain=1.; return smoothstep(.45,1.,r); }
vec3 shade(vec3 p, vec3 rd){
  vec3 n=facing(p), bone=vec3(.80,.735,.64), c=vec3(0.), pic=vec3(0.); deep=p-n*.03; float cover=0.; float k[2]; vec3 way[2]; vec2 card[2];
  // Pictures first: where one covers this point completely, nothing else is needed.
  for(int e=0;e<2;e++){ vec4 v=uV[uSpot[e]]; float ex=uExact[e], q; vec3 l=normalize(vec3(v.x,0.,v.y)*v.z-p); way[e]=l; card[e]=onto(v,p,q); k[e]=-1.; if(uPaint[e]>0.){ float nl=dot(n,l), plain=1., soft=nl>0.&&ex<1.?seen(e,p,l,plain):1.; k[e]=mix(mix(1.,soft,smoothstep(0.,.05,nl)),1.,ex); float w=mix(plain*smoothstep(0.,e==0?uWrap:.16,nl),1.,ex); if(w>cover){ nl=max(nl,0.); cover=w; if(e==0) pic=textureLod(uPic,clamp(card[0]/uPicS.xy*.5+.5,.001,.999)*uPicS.z,0.).rgb*mix(1.,.20+.80*nl,uPicLit); else pic=textureLod(uHer,clamp(card[1]/vec2(${BUST},1.)+.5,.002,.998),0.).rgb*(uLamp[1]*mix(1.,nl,.35)+.03); } } }
  if(cover>.995) return pic;
  float ao=0., g=1.; for(int i=1;i<4;i++){ float h=.06*float(i*i)+.01; ao+=max(0.,h-solid(p+n*h))*g/h; g*=.55; } ao=clamp(1.-ao*.66,0.,1.); ao=mix(.2,1.,mix(ao*ao,ao,.35));
  // What comes from everywhere: a little violet from above, next to nothing from below.
  c=bone*mix(vec3(.034,.022,.080),vec3(.135,.105,.265),smoothstep(-.6,1.,n.y))*ao;
  for(int e=0;e<2;e++){ if(dot(uLamp[e],vec3(1.))<.004) continue; vec3 l=way[e]; float ex=uExact[e], nl=dot(n,l), flatTop=smoothstep(-.07,.07,nl)*n.y*n.y, plain; if(k[e]<0.) k[e]=nl>0.&&ex<1.?mix(1.,seen(e,p,l,plain),smoothstep(0.,.05,nl)*(1.-ex)):1.; nl=max(nl,0.); vec3 h=normalize(l-rd); vec2 at=card[e]*vec2(.32,.7);
    // From its own spot a word is lit straight on, so it reads like print and the steps inside it are only a whisper.
    float lay=mix(nl*mix(.45,1.,ao),mix(max(smoothstep(0.,.4,nl),flatTop),1.,ex)*(.84+.16*mix(nl,1.,ex*.5)*ao),uCalm), sheen=pow(max(dot(n,h),0.),60.)*.10*nl; vec3 glow=mix(vec3(1.,.72,.55),vec3(1.),max(smoothstep(0.,.35,nl),uCalm));
    c+=uLamp[e]*mix(mix(.62,1.08,smoothstep(-2.4,2.2,dot(p.xz,uV[uSpot[e]].xy))),1.,uCalm)*(bone*glow*lay+sheen)*mix(k[e],1.,uCalm*.85)*(1.-.10*dot(at,at)*uCalm); }
  float rim=pow(min(1.-max(dot(n,-rd),0.),.8),3.); c+=vec3(.16,.11,.42)*rim*.16*ao*(1.-uCalm*.7); return mix(c,pic,cover);
}
void main(){
  vec3 ro=cameraPosition, rd=normalize(vP-ro), m=1./rd, k0=(-uBox-ro)*m, k1=(uBox-ro)*m, lo=min(k0,k1), hi=max(k0,k1); float t=max(max(lo.x,lo.y),max(lo.z,0.)), far=min(hi.x,min(hi.y,hi.z)); if(far<=t) discard;
  for(int i=0;i<4;i++){ vec3 eye=vec3(uV[i].x,0.,uV[i].y)*uV[i].z; slow[i]=max(length(cross(normalize(eye-ro-rd*t),rd)),length(cross(normalize(eye-ro-rd*far),rd)))+.004; }
  // Walk in. Keep the first edge that only just missed, so every outline is smooth, also where one block stands before another.
  float nearT=-1., nearD=1., hit=-1., last=t; bool past=false;
  for(int i=0;i<64;i++){ float go, d=ahead(ro+rd*t,go), w=uPx*t; if(d<w*.12){ hit=t; if(d<-w*.4) for(int j=0;j<5;j++){ float m=(last+hit)*.5, x=ahead(ro+rd*m,go); if(x<w*.12) hit=m; else last=m; } break; } last=t; float r=d/w; if(!past){ if(r<1.&&r<nearD){ nearD=r; nearT=t; } else if(nearT>0.&&r>1.6) past=true; } t+=max(go*.94,w*(1.+.3*float(i))); if(t>far) break; }
  vec4 o=vec4(0.); if(hit>0.) o=vec4(shade(ro+rd*hit,rd),1.); if(nearT>0.&&(past||hit<0.)){ float a=1.-nearD; if(a>.04) o=mix(o,vec4(shade(ro+rd*nearT,rd),1.),a); }
  if(o.a<.004) discard; gl_FragColor=o; }`;
const HALL = /* glsl */ `varying vec3 vP,vN; uniform float uPool[2];
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n1(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
void main(){ vec3 n=normalize(vN); float high=vP.y-(${LOW.toFixed(2)}), r=length(vP.xz), dust=n1(vP.xz*7.+vP.y*5.); vec3 wall=vec3(.060,.044,.196)*(.965+.07*dust);
  vec3 c=wall*mix(vec3(.085,.070,.150),vec3(.022,.016,.055),smoothstep(0.,6.,high))*mix(1.,.2,smoothstep(7.,18.,r)); c*=1.-.5*exp(-r*r*.22)*(1.-smoothstep(0.,.6,high));
  for(int e=0;e<2;e++){ int i=uSpot[e]; vec4 v=uV[i]; if(uLamp[e].x+uLamp[e].z<.001) continue; float a=dot(vP.xz,v.xy); if(a>v.z*.9) continue; vec3 l=normalize(vec3(v.x,0.,v.y)*v.z-vP); float q; vec2 at=onto(v,vP,q); vec2 o=at*vec2(.25,.46)*uPool[e]; float pool=exp(-dot(o,o))+.05;
    float nl=max(dot(n,l),0.), lit=1.; nl=mix(nl,sqrt(nl),.35); if(a<0.){ /* The lamp hangs a little above our eyes, so the shadow sits a little lower than what throws it. */ float go, d=cut(i,vP+vec3(0.,.030*(-a),0.),1.,go), w=.03+.016*(-a); lit=mix(1.,smoothstep(-w*1.1,w*.35,d),.94); } c+=wall*uLamp[e]*nl*pool*lit*1.15; }
  gl_FragColor=vec4(c,1.); }`;

export function makeSolid(u: Uniforms) {
  const m = new Mesh(new BoxGeometry(2, 2, 2), new ShaderMaterial({ uniforms: u, vertexShader: `uniform vec3 uBox; varying vec3 vP; void main(){ vP=position*uBox; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, fragmentShader: CUTS + SOLID, transparent: true, depthWrite: false, side: BackSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }));
  m.frustumCulled = false; m.renderOrder = 2; return m;
}
/** A quiet round room without corners: the floor runs up into the wall. On the side nearest to us the wall lies down and becomes floor, so we can look in from anywhere. */
export function makeHall(u: Uniforms) {
  const R = 2.7, line = [new Vector2(0.01, LOW)]; for (let i = 1; i < 8; i++) line.push(new Vector2(((WALL - R) * i) / 8, LOW)); for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI / 2; line.push(new Vector2(WALL - R + Math.sin(a) * R, LOW + R - Math.cos(a) * R)); } line.push(new Vector2(WALL, 8), new Vector2(WALL, 24));
  const bowl = new Mesh(new LatheGeometry(line, 160), new ShaderMaterial({ uniforms: u, side: DoubleSide, fragmentShader: CUTS + HALL, vertexShader: `varying vec3 vP,vN; void main(){ vP=position; float r=length(vP.xz), to=dot(vP.xz/r,normalize(cameraPosition.xz)), down=smoothstep(.15,.55,to); vec2 out_=vP.xz/r;
    vN=vec3(0.,1.,0.); if(r>${(WALL - R - 0.01).toFixed(2)}){ float a=clamp((r-${(WALL - R).toFixed(2)})/${R.toFixed(2)},0.,1.); a=vP.y>${(LOW + R - 0.001).toFixed(3)}?1.:a; vN=normalize(mix(vec3(-out_.x*a,sqrt(max(0.,1.-a*a)),-out_.y*a),vec3(0.,1.,0.),down)); float far=r+max(0.,vP.y-(${LOW.toFixed(2)}))*6.; vP.xz=mix(vP.xz,out_*far,down); vP.y=mix(vP.y,${LOW.toFixed(2)},down); }
    gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }` }));
  bowl.frustumCulled = false; return bowl;
}
