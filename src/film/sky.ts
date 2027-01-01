import { ShaderMaterial } from "three";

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
export const uSky = { uT: { value: 0 }, uDawn: { value: 0 } };
const TAIL = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`;
export const steamMaterial = () => new ShaderMaterial({
  uniforms: { uT: uSky.uT, uA: { value: 1 } }, transparent: true, depthWrite: false, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform float uT,uA; varying vec2 vU; ${NOISE} void main(){ float y=vU.y, x=(vU.x-.5)*2.; x+=(noise(vec2(y*2.6-uT*.55,3.))-.5)*1.1*y; float w=.16+.5*y; float n=fbm(vec2(x*1.8,y*2.8-uT*.6)); float a=smoothstep(w,0.,abs(x))*smoothstep(.0,.12,y)*smoothstep(1.,.35,y)*smoothstep(.28,.7,n); gl_FragColor=vec4(vec3(.86,.80,1.),a*.55*uA);${TAIL}}`,
});
