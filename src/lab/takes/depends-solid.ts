import { AddEquation, BoxGeometry, CustomBlending, LatheGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, BackSide, DoubleSide, Vector2, Vector3, Vector4, type Texture } from "three";
import { BUST, BUSTFIELD, FIELD } from "./depends-words";

/**
 * One solid, cut from several sides at once. Each cut is a shape on a card, pushed through space towards the one spot it
 * is meant for. Seen from that spot, everything that is left lies exactly inside the shape.
 * Cuts come in two directions, a quarter turn apart. What is left is where both agree.
 */
export const LOW = -1.25, WALL = 5.6;
const v4 = () => new Vector4(0, 1, 15, 1);
export const makeUniforms = (words: Texture, bust: Texture, her: Texture) => ({
  uWords: { value: words }, uBust: { value: bust }, uHer: { value: her }, uPic: { value: null as Texture | null },
  /** Four cuts, two per direction. Where its spot is (x, z), how far, and how much it is squeezed from top to bottom. */ uV: { value: [v4(), v4(), v4(), v4()] },
  /** Which word. */ uM: { value: [v4(), v4(), v4(), v4()] }, /** 0 a word, 1 her, 2 a picture cut into blocks. */ uKind: { value: [0, 0, 0, 0] }, /** How far the cut has closed in on nothing: 0 is all there, 9 is gone. */ uGone: { value: [9, 9, 9, 9] },
  /** The blocks, one per cell of the picture: middle and half width across it, middle and half length along the way we look. */ uBlock: { value: Array.from({ length: 8 }, v4) }, /** How many cells, and half the width of all. */ uCells: { value: new Vector2(8, 1) },
  /** For each direction: the cut whose spot has a lamp on it, and what that lamp puts on the wall. */ uSpot: { value: [0, 2] }, uLamp: { value: [new Vector3(), new Vector3()] }, /** The same lamp for the stone stands off to one side, so that it rakes: where, and its colour. */ uKey: { value: [new Vector3(0, 0, 9), new Vector3(0, 0, 9)] }, uKeyC: { value: [new Vector3(), new Vector3()] }, /** The light on her photo. */ uFace: { value: new Vector3() }, /** How much of that lamp may also fall on what faces elsewhere. In a turn next to nothing, so that the two words keep their own light. */ uAll: { value: [0.1, 0.1] },
  /** Its shadow on the wall, per direction: how far it slides sideways and down for each step behind, and how long it is drawn. */ uThrow: { value: [new Vector3(0, 0.03, 1), new Vector3(0, 0.03, 1)] }, /** The first light along the floor, per direction: from which side, and how much. */ uDawn: { value: [new Vector2(), new Vector2()] }, /** Half the room it takes up on the floor. */ uFoot: { value: new Vector2(3, 1) }, /** 0 is night, 1 is nearly morning. */ uDay: { value: 0 }, /** Is there a picture on what faces that spot? */ uPaint: { value: [0, 0] },
  /** Half the picture's size, and how much of its texture is in use, across and up. */ uPicS: { value: new Vector4(1, 1, 1, 1) }, uWrap: { value: 0.0001 }, uPicLit: { value: 0 },
  uBox: { value: new Vector3(3, 0.9, 1.5) }, /** Size of a pixel, one step away. */ uPx: { value: 0.001 }, uRound: { value: 0.02 }, uCalm: { value: 0 }, /** Per direction: 1 when we stand exactly in its spot. Then every side is edge-on, and edges must not flicker. */ uExact: { value: [0, 0] }, /** How tight the pool of light on the wall is, per direction. */ uPool: { value: [1, 1] },
});
export type Uniforms = ReturnType<typeof makeUniforms>;

const CUTS = /* glsl */ `
uniform sampler2D uWords,uBust; uniform vec4 uV[4],uM[4],uBlock[8]; uniform vec2 uCells; uniform float uKind[4],uGone[4],uPaint[2]; uniform int uSpot[2]; uniform vec3 uLamp[2]; uniform float uDay;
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
uniform sampler2D uPic,uHer; uniform vec4 uPicS; uniform vec3 uBox; uniform float uPx,uRound,uWrap,uPicLit,uCalm,uExact[2]; uniform vec3 uKey[2],uKeyC[2],uFace; uniform vec2 uFoot; uniform float uAll[2]; varying vec3 vP; float none;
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
/** Is this point in plain view from the spot of direction e? On the way there only the other direction can be in the way, and in a picture only as far as the block we are in. The point called deep is the same one a little under the skin, so that we ask the right block. The edge is w wide: one pixel. */
vec3 deep; float seen(int e, vec3 p, vec3 l, float w){
  float s=.035, end=9., low=1.; int o=uSpot[e]; if(uKind[o]>1.5){ float q; vec4 v=uV[o]; vec2 c=onto(v,deep,q); vec4 b=uBlock[clamp(int(floor((c.x/uCells.y*.5+.5)*uCells.x)),0,int(uCells.x)-1)]; end=b.z+b.w-dot(p.xz,v.xy); }
  for(int i=0;i<16;i++){ vec3 q=p+l*s; if(s>end||any(greaterThan(abs(q),uBox))) break; float d=along(1-e,q); low=min(low,d); if(d<-w) return 0.; s+=clamp(d*.95,.03+.004*float(i),.7); } return smoothstep(-w,w*.4,low); }
/** Shadow on the stone from its own steps and ledges. The lamp is wide, so the shadow is soft further away. While the lamp stands in its own spot, only the other direction can be in the way. */
float shadow(int e, vec3 p, vec3 l){ float s=.02, r=1.; for(int i=0;i<12;i++){ vec3 q=p+l*s; if(r<.3||any(greaterThan(abs(q),uBox))) break; float d=uAll[e]<.081?along(1-e,q):solid(q); r=min(r,.5+d*7./(s+.14)); s+=clamp(d*.95,.03+.010*float(i),.6); } return smoothstep(.34,1.,r); }
float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); const vec2 o=vec2(0.,1.); return mix(mix(mix(h3(i),h3(i+o.yxx),f.x),mix(h3(i+o.xyx),h3(i+o.yyx),f.x),f.y),mix(mix(h3(i+o.xxy),h3(i+o.yxy),f.x),mix(h3(i+o.xyy),h3(i+o.yyy),f.x),f.y),f.z); }
vec3 shade(vec3 p, vec3 rd){
  vec3 n=facing(p), c=vec3(0.), pic=vec3(0.); deep=p-n*.03; float cover=0.; vec3 way[2]; float w=uPx*length(p-cameraPosition);
  // Where the room or she is painted on, we stand exactly in the spot, and every side is edge-on and only a hair wide: there it counts as front, or the outline would flicker.
  for(int e=0;e<2;e++){ vec4 v=uV[uSpot[e]]; way[e]=normalize(vec3(v.x,0.,v.y)*v.z-p); if(uKind[uSpot[e]]>.5) n=normalize(mix(n,way[e],uExact[e]*smoothstep(.4,0.,dot(n,way[e])))); }
  // Pictures first: where one covers this point completely, nothing else is needed.
  for(int e=0;e<2;e++) if(uPaint[e]>0.){ vec4 v=uV[uSpot[e]]; float ex=uExact[e], q, nl=dot(n,way[e]), plain=1.; vec2 card=onto(v,p,q); if(nl>0.&&ex<1.) plain=seen(e,p,way[e],w); float much=mix(plain*smoothstep(0.,e==0?uWrap:.16,nl),1.,ex); if(much>cover){ nl=max(nl,0.); cover=much; if(e==0){ /* Seen at a slant, one pixel covers a wide strip of the picture: take the mean of it, or it sparkles. */ float strip=min(w/max(abs(dot(n,rd)),.02)-w,.5); pic=vec3(0.); int many=strip>w*.5?7:1; for(int j=0;j<many;j++) pic+=textureLod(uPic,clamp((card+vec2((float(j)-float(many/2))/float(many)*strip,0.))/uPicS.xy*.5+.5,.001,.999)*uPicS.zw,0.).rgb; pic*=mix(1.,.20+.80*nl,uPicLit)/float(many); } else pic=textureLod(uHer,clamp(card/vec2(${BUST},1.)+.5,.002,.998),0.).rgb*(uFace*mix(1.,nl,.35)+.03); } }
  if(cover>.995) return pic;
  // The stone: pale, with slow layers running through the whole block and a fine tooth that only shows up close.
  vec3 g3=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6)*p; float layers=n3(p*vec3(1.3,3.1,1.3)+n3(p*2.3)*1.5+7.), vein=1.-smoothstep(0.,.05,abs(layers-.52)), a3=n3(g3.yzx*17.), b3=n3(g3.zxy*6.), fine=smoothstep(.55,.2,w*36.), tooth=(a3-.5)*.4+(b3-.5)*.3; if(fine>0.) tooth+=(n3(g3*36.)-.5)*fine;
  vec3 stone=mix(vec3(.73,.655,.58),vec3(.84,.785,.715),smoothstep(.22,.72,layers))*(1.-.09*vein+.24*tooth); vec3 m=normalize(n+(vec3(a3,b3,layers)-.5)*.075+tooth*.07);
  float ao=0., g=1.; for(int i=1;i<4;i++){ float h=.06*float(i*i)+.01; ao+=max(0.,h-solid(p+n*h))*g/h; g*=.55; } ao=clamp(1.-ao*.66,0.,1.); ao=mix(.10,1.,mix(ao*ao,ao,.2));
  // What comes from everywhere: violet from above, and from below next to nothing at night, a little rose when morning is near.
  c=stone*mix(mix(vec3(.030,.022,.085),vec3(.105,.046,.085),uDay),mix(vec3(.085,.075,.215),vec3(.130,.082,.190),uDay),smoothstep(-.7,1.,n.y))*ao;
  for(int e=0;e<2;e++){ if(dot(uKeyC[e],vec3(1.))<.004) continue; vec3 to=uKey[e]-p, l=normalize(to); /* While we stand still, the bulge the other word leaves on a face is only half as strong: stone, not chrome. In the perfect spot the face is quite even, so nobody sees that the other word is being exchanged behind it; the relief comes up as we drift on. */ float fore=smoothstep(.3,.7,dot(n,way[e])), ahead_=dot(p.xz,uV[uSpot[e]].xy)/dot(abs(uV[uSpot[e]].xy),uFoot), even=uExact[e]*fore*smoothstep(-.35,.25,ahead_), open=mix(ao,1.,even*.85); vec3 f=normalize(mix(m,way[e],max(uCalm*.78*fore,even*.96))); float d2=dot(to,to), near=min(pow(dot(uKey[e],uKey[e])/d2,.8),mix(1.3,1.08,uCalm)), nl=dot(f,l)*(1.-.14*even), k, front=max(dot(n,way[e]),0.), own=mix(uAll[e],1.,smoothstep(.08,.62,dot(n,way[e])+.3*abs(n.y)))*mix(1.,.22,smoothstep(.12,.85,f.y))*mix(.34,1.,smoothstep(-.75,.55,ahead_+even*2.)); k=nl<-.1?0.:own<.14?.4:even>.99?1.:mix(.4,mix(shadow(e,p+n*.012,l),1.,even),smoothstep(.14,.26,own)); vec3 h=normalize(l-rd);
    // Light goes a little way into the stone, so its edge of shade is warm. A faint light from the front keeps the word readable in its own shade.
    vec3 into=vec3(.16,.10,.07), lay=max((vec3(nl)+into)/(1.+into),0.)*mix(vec3(k),vec3(1.),into*.5*open); float sheen=pow(max(dot(m,h),0.),22.)*.13*(1.-uCalm)*k*max(nl,0.)+pow(1.-max(dot(n,-rd),0.),4.)*.10*(1.-.7*uCalm)*k;
    vec3 cool=mix(uKeyC[e],vec3(.95,.90,1.30)*dot(uKeyC[e],vec3(.33)),.65);
    c+=uKeyC[e]*stone*lay*near*own*mix(.72,1.,open)+cool*stone*(front*mix(.15*front,mix(.42,.32,uDay),uCalm)*mix(mix(.3,.75,uCalm),1.,k)*mix(open,1.,uCalm*.4)*own)+uKeyC[e]*sheen*near; }
  float rim=pow(min(1.-max(dot(n,-rd),0.),.8),3.); c+=mix(vec3(.16,.11,.42),vec3(.34,.15,.20),uDay)*rim*.16*ao*(1.-uCalm*.7); return mix(c,pic,cover);
}
void main(){
  vec3 ro=cameraPosition, rd=normalize(vP-ro), m=1./rd, k0=(-uBox-ro)*m, k1=(uBox-ro)*m, lo=min(k0,k1), hi=max(k0,k1); float t=max(max(lo.x,lo.y),max(lo.z,0.)), far=min(hi.x,min(hi.y,hi.z)); if(far<=t) discard;
  for(int i=0;i<4;i++){ vec3 eye=vec3(uV[i].x,0.,uV[i].y)*uV[i].z; slow[i]=max(length(cross(normalize(eye-ro-rd*t),rd)),length(cross(normalize(eye-ro-rd*far),rd)))+.004; }
  // Walk in. Wherever the ray only just misses an edge, find the closest point and remember it: the edge is laid over what lies behind, as strong as it is near. That keeps every outline smooth, also where one step stands before another.
  float hit=-1., t0=t, t1=t, r0=9., r1=9.; vec2 a=vec2(-1.,0.), b=vec2(-1.,0.);
  for(int i=0;i<72;i++){ float go, r=ahead(ro+rd*t,go)/(uPx*t);
    if(r<.1){ hit=t; if(r<-.4) for(int j=0;j<5;j++){ float x=(t1+hit)*.5; if(ahead(ro+rd*x,go)<uPx*x*.1) hit=x; else t1=x; } break; }
    if(r1<1.4&&r1<r&&r1<=r0){ float lo_=t0, hi_=t, x=t1, rx=r1, no; for(int j=0;j<3;j++){ float u=(lo_+x)*.5, ru=ahead(ro+rd*u,no)/(uPx*u); if(ru<rx){ hi_=x; x=u; rx=ru; } else { lo_=u; u=(x+hi_)*.5; ru=ahead(ro+rd*u,no)/(uPx*u); if(ru<rx){ lo_=x; x=u; rx=ru; } else hi_=u; } }
      if(rx<.1){ hit=x; break; } if(rx<.96){ if(a.y==0.) a=vec2(x,1.-rx); else if(1.-rx>b.y) b=vec2(x,1.-rx); } }
    t0=t1; r0=r1; t1=t; r1=r; t+=max(go*.94,uPx*t*(1.+.3*float(i))); if(t>far) break; }
  vec4 o=vec4(0.); if(hit>0.) o=vec4(shade(ro+rd*hit,rd),1.); if(b.y>0.) o=mix(o,vec4(shade(ro+rd*b.x,rd),1.),b.y); if(a.y>0.) o=mix(o,vec4(shade(ro+rd*a.x,rd),1.),a.y);
  if(o.a<.004) discard; gl_FragColor=o; }`;
const HALL = /* glsl */ `varying vec3 vP,vN; uniform float uPool[2]; uniform vec3 uThrow[2]; uniform vec2 uDawn[2],uFoot;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n1(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
void main(){ vec3 n=normalize(vN); float high=vP.y-(${LOW.toFixed(2)}), r=length(vP.xz), dust=n1(vP.xz*7.+vP.y*5.), flat_=1.-smoothstep(0.,.5,high); vec3 wall=vec3(.060,.044,.196)*(.965+.07*dust);
  vec3 c=wall*mix(mix(vec3(.075,.070,.160),vec3(.100,.070,.140),uDay),vec3(.020,.016,.055),smoothstep(0.,6.,high))*mix(1.,.2,smoothstep(7.,18.,r));
  for(int e=0;e<2;e++){ int i=uSpot[e]; vec4 v=uV[i]; vec3 side=vec3(v.y,0.,-v.x), th=uThrow[e]; float a=dot(vP.xz,v.xy), q; vec2 at=onto(v,vP,q);
    if(uDawn[e].y>.001&&a<2.){ vec2 o=vec2(at.x-uDawn[e].x,at.y+1.5)*vec2(.17,at.y>-1.5?.62:.30); c+=vec3(.40,.130,.155)*uDawn[e].y*exp(-dot(o,o))*smoothstep(2.,-2.,a); }
    if(uLamp[e].x+uLamp[e].z<.001||a>v.z*.9) continue; vec3 l=normalize(vec3(v.x,0.,v.y)*v.z-vP); vec2 o=(at+vec2(th.x*3.,0.))*vec2(.27,.46)*uPool[e]; float pool=exp(-dot(o,o))+.04;
    float nl=max(dot(n,l),0.), lit=1.; nl=mix(nl,sqrt(nl),.35); if(a<0.){ float go, x=dot(vP,side), d=cut(i,vP+side*(x/th.z-x+th.x*a)+vec3(0.,-th.y*a,0.),1.,go), w=.03+.016*(-a)*th.z; lit=mix(1.,smoothstep(-w*1.1,w*.35,d),.94); } c+=wall*uLamp[e]*nl*pool*lit*1.15; }
  // Under it the floor is dark, in the shape of what hangs above: that gives it weight.
  if(flat_>0.) c*=1.-.72*flat_*exp(-1.5*length(max(abs(vP.xz)-uFoot*.8,0.)));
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
