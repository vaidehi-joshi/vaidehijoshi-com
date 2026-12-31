import { Vector2 } from "three";
import { fullscreen, trackPointer, type Ctx, type Option } from "./shared";

const frag = /* glsl */ `
precision highp float;
uniform vec2 uRes, uMouse; uniform float uTime, uBurst, uReach;
vec3 blob(int i){
  float f=float(i), t=uTime*.45;
  vec3 d=vec3(sin(t*(.7+f*.13)+f*2.1), cos(t*(.9-f*.07)+f*1.3)*.62, sin(t*(.6+f*.11)+f*4.2)*.6);
  return d*(1.05+uBurst*1.5);
}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*h*k/6.;}
vec3 B[7];
float map(vec3 p){
  float d=length(p-B[0])-(.98-uBurst*.35);
  for(int i=1;i<6;i++) d=smin(d,length(p-B[i])-(.62-float(i)*.055),.95);
  d=smin(d,length(p-B[6])-.36*uReach,1.15);
  d+=.028*sin(p.x*5.+uTime*1.3)*sin(p.y*4.6-uTime)*sin(p.z*5.2+uTime*.8);
  return d;
}
vec3 nrm(vec3 p){vec2 e=vec2(.002,0.);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}
vec3 film(float x){return .5+.5*cos(6.2831*(x+vec3(0.,.36,.62)));}
vec3 env(vec3 r){
  float w=r.y*2.1+sin(r.x*3.1+uTime*.25)*.42+sin(r.x*7.+r.z*4.)*.08+r.z*.4;
  float band=smoothstep(.045,-.01,abs(fract(w*1.05)-.5)-.15);
  vec3 c=mix(vec3(.02,.012,.035),vec3(1.25),band*smoothstep(-1.1,.5,r.y+.25));
  c+=vec3(1.,.12,.48)*pow(max(dot(r,normalize(vec3(-.9,-.1,.3))),0.),3.)*1.3;
  c+=vec3(.1,.55,1.)*pow(max(dot(r,normalize(vec3(.9,-.35,.25))),0.),3.)*1.2;
  c+=vec3(1.)*pow(max(dot(r,normalize(vec3(-.3,.9,.4))),0.),40.)*3.;
  return c;
}
void main(){
  vec2 uv=(gl_FragCoord.xy*2.-uRes)/min(uRes.y,uRes.x*1.05); uv.y-=.34;
  vec3 ro=vec3(0.,0.,5.4), rd=normalize(vec3(uv,-2.35));
  vec2 m=uMouse;
  for(int i=0;i<6;i++) B[i]=blob(i);
  B[0]*=.3; B[6]=vec3(m,.5);
  vec3 bg=vec3(.03,.022,.045)+vec3(.32,.03,.17)*exp(-dot(uv,uv)*.8)*.55;
  vec3 col=bg; float t=2.6; bool hit=false; float near=9.;
  for(int i=0;i<72;i++){ vec3 p=ro+rd*t; float d=map(p); near=min(near,d); if(d<.0025){hit=true;break;} t+=d*.86; if(t>9.)break; }
  if(hit){
    vec3 p=ro+rd*t,n=nrm(p),r=reflect(rd,n); float fr=pow(1.-max(dot(n,-rd),0.),3.);
    vec3 e=env(r); vec3 irid=film(dot(n,-rd)*1.15+p.y*.16+p.x*.08+uTime*.03);
    col=e*mix(vec3(1.),irid*1.7,.42)+irid*(.07+fr*.85);
    col*=.72+.28*smoothstep(-1.4,1.,p.y);
  } else col+=vec3(1.,.2,.55)*exp(-near*7.)*.18;
  col=col/(1.+col*.28); col=pow(col,vec3(.86));
  gl_FragColor=vec4(col,1.);
}`;

export default function chrome({ host, still, say }: Ctx): Option {
  const u = { uTime: { value: 4 }, uMouse: { value: new Vector2(1.5, 0.3) }, uBurst: { value: 0 }, uReach: { value: 1 } };
  const ptr = trackPointer(host);
  let v = 0;
  const stop = fullscreen(host, still, frag, u, (dt) => {
    u.uTime.value += dt;
    const k = Math.min(host.clientHeight, host.clientWidth * 1.05) || 1;
    if (ptr.state.inside) {
      const x = (ptr.state.p.x * host.clientWidth) / k * 2.1, y = ((ptr.state.p.y * host.clientHeight) / k - 0.34) * 2.1;
      u.uMouse.value.lerp(new Vector2(x, y), 1 - Math.exp(-dt * 5));
    }
    v += (-u.uBurst.value * 26 - v * 3.2) * dt;
    u.uBurst.value = Math.max(-0.45, u.uBurst.value + v * dt);
  });
  const lines = ["Ow.", "It liked that.", "Still not fixed, but prettier."];
  let n = 0;
  return { poke() { v += 7.5; say(lines[n++ % lines.length]); }, destroy() { ptr.stop(); stop(); } };
}
