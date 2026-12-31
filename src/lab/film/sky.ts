import { AlwaysDepth, BackSide, CubeCamera, HalfFloatType, LinearFilter, Mesh, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3, WebGLCubeRenderTarget, type Texture, type WebGLRenderer } from "three";

export const NOISE = /* glsl */ `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float hash3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float noise3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0,1);
  return mix(mix(mix(hash3(i),hash3(i+e.yxx),f.x),mix(hash3(i+e.xyx),hash3(i+e.yyx),f.x),f.y),mix(mix(hash3(i+e.xxy),hash3(i+e.yxy),f.x),mix(hash3(i+e.xyy),hash3(i+e.yyy),f.x),f.y),f.z); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+17.; a*=.5; } return s; }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise3(p); p=p*2.03+7.; a*=.5; } return s; }
float stars(vec3 d, float n){ vec3 p=d*n, i=floor(p); float h=hash3(i+3.); vec3 c=i+.5+.6*(vec3(hash3(i+11.),hash3(i+23.),hash3(i+37.))-.5); return h>.9 ? smoothstep(.16,.0,length(p-c))*(h-.9)*10. : 0.; }
`;
/** Night above the clouds, with a big moon; uDawn turns it into sunrise. */
const WORLD = /* glsl */ `
vec3 worldSky(vec3 d, float t, float dawn){
  float h=d.y;
  vec3 night=mix(vec3(.026,.016,.085),vec3(.008,.007,.03),smoothstep(-.05,.65,h));
  night+=vec3(.13,.06,.32)*exp(-abs(h+.02)*8.)*.26;
  vec3 day=mix(vec3(.92,.30,.10),vec3(.30,.13,.42),smoothstep(-.02,.30,h)); day=mix(day,vec3(.05,.04,.2),smoothstep(.22,.9,h));
  vec3 md=normalize(vec3(-.50,.30,-1.)); float m=acos(clamp(dot(d,md),-1.,1.));
  vec3 q=normalize(d-md*dot(d,md)+1e-5)*m; float crater=m<.175?fbm(q.xy*16.+3.):0.;
  float moon=smoothstep(.172,.169,m);
  night+=stars(d,95.)*(1.-moon)*smoothstep(-.02,.2,h)*vec3(.9,.9,1.2)+stars(d,45.)*.5*(1.-moon)*smoothstep(.0,.2,h);
  night=mix(night,vec3(.80,.74,1.)*(.52+.62*smoothstep(.3,.72,crater))*(1.-.5*smoothstep(.06,.17,m)),moon);
  night+=vec3(.34,.24,.85)*exp(-max(m-.17,0.)*8.)*.13*(1.-moon);
  vec3 sd=normalize(vec3(-.13,.055,1.)); float s=acos(clamp(dot(d,sd),-1.,1.));
  day+=vec3(1.,.42,.12)*exp(-s*5.)*.6+vec3(1.4,1.,.6)*smoothstep(.062,.052,s)*1.5;
  vec3 c=mix(night,day,dawn);
  // cloud sea
  float edge=h<.08?.012+.05*(fbm(vec2(atan(d.x,d.z)*5.,t*.01))-.45):-1.;
  if(h<edge+.02){ float dep=max(.02,.10-h); vec2 p=d.xz/dep; float f=fbm(p*.75+vec2(t*.016,0.)), f2=fbm(p*.75+vec2(t*.016,0.)+vec2(.16,-.22));
    float lit=clamp((f-f2)*3.2+.42,0.,1.); vec3 cn=mix(vec3(.012,.009,.045),vec3(.15,.11,.38),lit*smoothstep(.2,.7,f)); vec3 cd=mix(vec3(.13,.05,.20),vec3(.78,.30,.17),lit);
    vec3 cl=mix(cn,cd,dawn); cl=mix(mix(vec3(.075,.045,.19),vec3(.85,.32,.14),dawn),cl,smoothstep(.0,.22,-h+.02)); c=mix(c,cl,smoothstep(edge+.02,edge-.01,h)); }
  return c;
}`;
export const uSky = { uT: { value: 0 }, uDawn: { value: 0 } };
const VERT = `varying vec3 vD; void main(){ vD=(modelMatrix*vec4(position,0.)).xyz; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(vD,1.); gl_Position=p.xyww; }`;
const TAIL = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`;
export function dome() {
  const m = new Mesh(new SphereGeometry(1, 32, 20), new ShaderMaterial({
    uniforms: uSky, side: BackSide, depthWrite: false, vertexShader: VERT,
    fragmentShader: `uniform float uT,uDawn; varying vec3 vD; ${NOISE}${WORLD} void main(){ gl_FragColor=vec4(worldSky(normalize(vD),uT,uDawn),1.);${TAIL}}`,
  }));
  m.frustumCulled = false; m.renderOrder = 5; return m; // after the solid things, so hidden sky costs nothing
}
/** Deep violet space. Painted once into a cube, because it is far too heavy to work out every frame. */
const NEBULA = /* glsl */ `vec3 nebula(vec3 d){ float t=0.;
  vec3 w=d*2.1+vec3(0.,t*.012,t*.02); float a=fbm3(w), b=fbm3(w*1.7+a*2.6+4.); float v=smoothstep(.38,.86,b);
  vec3 c=mix(vec3(.012,.008,.04),vec3(.17,.05,.46),v); c+=vec3(.42,.17,.95)*pow(v,3.)*.75; c+=vec3(.75,.30,.10)*pow(smoothstep(.45,.8,fbm3(w*1.3+11.)),2.)*.5;
  return c; }
`;
export function makeSpace(renderer: WebGLRenderer, size: number) {
  const target = new WebGLCubeRenderTarget(size, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter }), s = new Scene();
  const m = new Mesh(new SphereGeometry(1, 32, 20), new ShaderMaterial({ side: BackSide, depthWrite: false, vertexShader: VERT, fragmentShader: `varying vec3 vD; ${NOISE}${NEBULA} void main(){ gl_FragColor=vec4(nebula(normalize(vD)),1.); }` }));
  m.frustumCulled = false; s.add(m); new CubeCamera(0.1, 10, target).update(renderer, s); m.geometry.dispose(); m.material.dispose();
  // Laid over the room: it burns through from `uF` outwards on the way in, and closes towards it on the way back.
  const u = { uT: uSky.uT, uK: { value: 0 }, uBack: { value: 0 }, uF: { value: new Vector3(0, 0, -1) }, uNeb: { value: target.texture } };
  const veil = new Mesh(new SphereGeometry(1, 48, 32), new ShaderMaterial({ uniforms: u, side: BackSide, transparent: true, depthFunc: AlwaysDepth, depthWrite: true, vertexShader: VERT.replace("p.xyww", "vec4(p.xy,p.w*.99999,p.w)"),
    fragmentShader: `uniform float uT,uK,uBack; uniform vec3 uF; uniform samplerCube uNeb; varying vec3 vD; ${NOISE} void main(){ vec3 d=normalize(vD); float m=acos(clamp(dot(d,uF),-1.,1.))/1.4; m=min(1.,mix(m,1.-m,uBack)); float e=uK*1.75-max(0.,m)*.85-fbm3(d*5.)*.75; float a=smoothstep(0.,.16,e); if(a<.004) discard;
      float w=uT*.006; vec3 r=vec3(cos(w)*d.x-sin(w)*d.z,d.y,sin(w)*d.x+cos(w)*d.z); vec3 c=textureCube(uNeb,vec3(-r.x,r.yz)).rgb; c+=(stars(d,60.)+stars(d,110.)*.7)*vec3(1.,.93,1.25)*.9;
      float rim=(1.-smoothstep(.02,.24,e))*step(uK,.999); c+=mix(vec3(.45,.16,1.5),vec3(1.8,.75,.25),smoothstep(.1,.0,e))*rim*.9; gl_FragColor=vec4(c,a);${TAIL}}` })); veil.frustumCulled = false; veil.renderOrder = 2; veil.visible = false;
  return { veil, u, dispose: () => target.dispose() };
}
/** Coffee with a spiral of cream, shared by the whirlpool and the mug. */
export const coffeeMaterial = (radius: number, twist: number) => new ShaderMaterial({
  uniforms: { uT: uSky.uT, uR: { value: radius }, uTw: { value: twist }, uFade: { value: 1 } }, transparent: twist > 3,
  vertexShader: `varying vec3 vP,vW,vN; void main(){ vP=position; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform float uT,uR,uTw,uFade; varying vec3 vP,vW,vN; ${NOISE} void main(){
    float r=length(vP.xz)/uR, a=atan(vP.z,vP.x); float s=a+log(r+.02)*uTw-uT*(.35+.12/(r+.12)); vec2 q=vec2(cos(s),sin(s));
    float n=fbm(q*2.2+vec2(r*3.5,0.)), arm=.5+.5*sin(s*2.+n*4.5+r*2.); float cream=smoothstep(.55,.95,arm*(.55+n*.95));
    float fine=fbm(q*7.+r*14.); cream*=.55+.75*fine; vec3 c=mix(vec3(.030,.011,.006),vec3(.21,.080,.030),smoothstep(.2,.8,n)); c=mix(c,vec3(.86,.55,.30),clamp(cream,0.,1.)*smoothstep(1.05,.55,r));
    vec3 v=normalize(cameraPosition-vW); vec3 nn=normalize(vN+vec3(fine-.5,0.,n-.5)*.5); float f=pow(max(0.,1.-abs(dot(nn,v))),4.); c+=vec3(.30,.13,.75)*f*.35; c+=vec3(1.,.75,.5)*pow(max(0.,dot(reflect(-v,nn),normalize(vec3(.3,1.,.2)))),30.)*.35;
    gl_FragColor=vec4(c,uTw>3.?smoothstep(1.,.72,r)*uFade:1.);${TAIL}}`,
});
export const steamMaterial = () => new ShaderMaterial({
  uniforms: { uT: uSky.uT, uA: { value: 1 } }, transparent: true, depthWrite: false, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform float uT,uA; varying vec2 vU; ${NOISE} void main(){ float y=vU.y, x=(vU.x-.5)*2.; x+=(noise(vec2(y*2.6-uT*.55,3.))-.5)*1.1*y; float w=.16+.5*y; float n=fbm(vec2(x*1.8,y*2.8-uT*.6)); float a=smoothstep(w,0.,abs(x))*smoothstep(.0,.12,y)*smoothstep(1.,.35,y)*smoothstep(.28,.7,n); gl_FragColor=vec4(vec3(.86,.80,1.),a*.55*uA);${TAIL}}`,
});

/** Laid over a finished shot: opens a soft circle onto the next one, so scenes melt into each other. */
export function dissolve() {
  const u = { uNext: { value: null as Texture | null }, uRes: { value: new Vector2(1, 1) }, uK: { value: 0 } };
  const m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, vertexShader: `void main(){ gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `uniform sampler2D uNext; uniform vec2 uRes; uniform float uK; void main(){ vec2 s=gl_FragCoord.xy/uRes, d=(s-.5)*vec2(uRes.x/uRes.y,1.); float r=length(d)/length(vec2(uRes.x/uRes.y,1.)*.5); float a=1.-smoothstep(uK*1.9-.9,uK*1.9,r); a*=smoothstep(0.,.25,uK); if(a<.004) discard; gl_FragColor=vec4(texture2D(uNext,s).rgb,a);${TAIL}}` }));
  m.frustumCulled = false; m.renderOrder = 999; m.visible = false; return { mesh: m, u };
}
