import { Vector2 } from "three";
import { fullscreen, trackPointer, type Ctx, type Option } from "./shared";

const frag = /* glsl */ `
precision highp float;
uniform vec2 uRes, uLook; uniform float uTime, uFeed, uFlash;
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float streaks(float r,float a,float t){float b=a+t*4.2*pow(r,-1.5);vec3 q=vec3(cos(b)*1.6,sin(b)*1.6,r*5.);return noise(q)*.55+noise(q*vec3(2.,2.,2.7))*.3+noise(q*vec3(4.,4.,6.))*.2;}
vec3 stars(vec3 d){
  vec3 c=vec3(0.);
  for(int k=0;k<2;k++){float s=k==0?70.:130.;vec3 q=d*s,i=floor(q);float n=h31(i+float(k)*9.);
    if(n>.986){vec3 o=fract(q)-.5;c+=smoothstep(.32,0.,length(o))*mix(vec3(1.,.75,.88),vec3(.7,.85,1.),h31(i+3.))*(n-.986)*75.;}}
  float neb=noise(d*2.6+4.)*noise(d*5.+1.);
  return c+vec3(.20,.03,.17)*neb*neb*2.2+vec3(.04,.02,.09)*noise(d*1.7);
}
void main(){
  vec2 uv=(gl_FragCoord.xy*2.-uRes)/min(uRes.y,uRes.x*1.12); uv.y-=.34;
  float roll=-.22; uv=mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*uv;
  float az=uTime*.03+uLook.x*.7, el=.16+uLook.y*.32; float D=11.;
  vec3 ro=D*vec3(cos(el)*sin(az),sin(el),cos(el)*cos(az));
  vec3 f=normalize(-ro),s=normalize(cross(f,vec3(0,1,0))),up=cross(s,f);
  vec3 v=normalize(f*1.78+s*uv.x+up*uv.y),p=ro;
  vec3 hv=cross(p,v);float h2=dot(hv,hv);
  vec3 col=vec3(0.);float trans=1.;bool gone=false;float closest=99.;
  float ph=uTime/14.,p1=fract(ph),p2=fract(ph+.5),bl=abs(p1*2.-1.);
  p+=v*(h31(vec3(gl_FragCoord.xy,1.))*.1);
  for(int i=0;i<190;i++){
    float r=length(p);closest=min(closest,r);
    if(r<1.){gone=true;break;}
    if(r>13.&&dot(p,v)>0.)break;
    float dt=clamp(r*.085,.03,.75);
    v+=-1.5*h2*p/pow(r,5.)*dt; vec3 n=p+v*dt;
    if(p.y*n.y<0.){
      vec3 q=mix(p,n,p.y/(p.y-n.y));float rr=length(q.xz);
      if(rr>2.1&&rr<7.2){
        float a=atan(q.z,q.x);
        float d=mix(streaks(rr,a,p1*14.),streaks(rr,a+2.,p2*14.),bl);
        float edge=smoothstep(2.1,2.75,rr)*smoothstep(7.2,3.6,rr);
        float dens=edge*smoothstep(.22,.85,d+.12);
        vec3 vel=normalize(vec3(q.z,0.,-q.x));
        float beam=pow(1./(1.-.52*dot(vel,normalize(-v))*inversesqrt(rr*.42)),3.);
        float heat=smoothstep(6.4,2.2,rr);
        vec3 c=mix(vec3(.28,.05,.62),vec3(1.,.13,.46),smoothstep(0.,.45,heat));
        c=mix(c,vec3(1.,.72,.62),smoothstep(.45,.85,heat));c=mix(c,vec3(1.,.97,.95),smoothstep(.85,1.,heat));
        float glow=1.+uFlash*3.;
        if(uFeed>0.){float fr=mix(7.,2.2,pow(uFeed,1.4)),fa=uFeed*uFeed*17.;float da=mod(a+fa+3.14159,6.28318)-3.14159;
          float tail=da>0.?exp(-da*1.5):exp(da*14.);float g=exp(-pow((rr-fr-max(da,0.)*.32)*3.2,2.))*tail;col+=trans*vec3(.35,1.,.8)*g*5.;}
        col+=trans*c*dens*beam*glow*(.5+heat*1.9);
        trans*=1.-dens*.75;
      }
    }
    p=n; if(trans<.02)break;
  }
  if(!gone)col+=trans*stars(normalize(v));
  col+=vec3(1.,.62,.74)*exp(-abs(closest-1.52)*16.)*.35*(gone?0.:1.);
  col+=vec3(.7,.08,.34)*exp(-dot(uv,uv)*1.9)*.10*(1.+uFlash*5.);
  col=1.-exp(-col*.95); col=pow(col,vec3(.9));
  gl_FragColor=vec4(col,1.);
}`;

export default function blackhole({ host, still, say }: Ctx): Option {
  const u = { uTime: { value: 9 }, uLook: { value: new Vector2() }, uFeed: { value: 0 }, uFlash: { value: 0 } };
  const ptr = trackPointer(host);
  const stop = fullscreen(host, still, frag, u, (dt) => {
    u.uTime.value += dt;
    if (ptr.state.inside) u.uLook.value.lerp(ptr.state.p, 1 - Math.exp(-dt * 1.8));
    if (u.uFeed.value > 0) {
      u.uFeed.value += dt / 3.4;
      if (u.uFeed.value >= 1) { u.uFeed.value = 0; u.uFlash.value = 1; say("Gone. No stack trace, no witnesses."); }
    }
    u.uFlash.value *= Math.exp(-dt * 2.2);
  });
  return { poke() { if (u.uFeed.value === 0) { u.uFeed.value = 0.001; say(still ? "Gone. No stack trace, no witnesses." : "Bye, little bug."); } }, destroy() { ptr.stop(); stop(); } };
}
