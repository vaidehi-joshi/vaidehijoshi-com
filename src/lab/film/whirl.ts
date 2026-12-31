import { BoxGeometry, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, Mesh, Scene, ShaderMaterial, Vector2 } from "three";
import { seeded } from "./sdf";
import { coffeeMaterial, uSky } from "./sky";

/** The way down: a whirlpool of coffee with porcelain and sugar caught in it. */
export function makeWhirl(phone: boolean) {
  const scene = new Scene(), rnd = seeded(3), N = phone ? 1500 : 3200; scene.background = new Color("#4a2614");
  const prof: Vector2[] = []; for (let i = 0; i <= 80; i++) { const r = 0.02 + 19 * (i / 80) ** 2; prof.push(new Vector2(r, -12 / (1 + (r / 2.1) ** 2))); }
  const cm = coffeeMaterial(19, 4.2); cm.side = DoubleSide; cm.transparent = false; scene.add(new Mesh(new LatheGeometry(prof, 96), cm));
  const box = new BoxGeometry(1, 0.62, 0.2), g = new InstancedBufferGeometry(); g.setIndex(box.index); g.setAttribute("position", box.getAttribute("position")); g.setAttribute("normal", box.getAttribute("normal")); g.instanceCount = N;
  const a = new Float32Array(N * 3), r = new Float32Array(N * 4); for (let i = 0; i < N; i++) { a.set([rnd() * 6.283, 0.9 + 15 * rnd() ** 0.8, 0.12 + rnd() ** 3 * 2.6], i * 3); r.set([rnd(), rnd(), rnd(), rnd()], i * 4); }
  g.setAttribute("aP", new InstancedBufferAttribute(a, 3)); g.setAttribute("aR", new InstancedBufferAttribute(r, 4));
  const bits = new Mesh(g, new ShaderMaterial({ uniforms: { uT: uSky.uT },
    vertexShader: `attribute vec3 aP; attribute vec4 aR; uniform float uT; varying vec3 vN,vW; varying float vH; vec3 turn(vec3 v, vec3 k, float a){ return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.-cos(a)); }
      void main(){ float r=aP.y, a=aP.x+uT*(.25+1.6/(r+1.)); vec3 p=vec3(cos(a)*r,-12./(1.+(r/2.1)*(r/2.1))+aP.z,sin(a)*r), ax=normalize(aR.xyz-.5+.001); float an=aR.z*6.28+uT*(.3+aR.x*.7), sz=.15*(.5+aR.y)*smoothstep(.4,2.4,distance(p,cameraPosition)); vN=turn(normal,ax,an); vW=p+turn(position*sz,ax,an); vH=aR.w; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `varying vec3 vN,vW; varying float vH; void main(){ vec3 n=normalize(vN),v=normalize(cameraPosition-vW),l=normalize(vec3(-.4,.8,.5)); float d=max(0.,dot(n,l)),s=pow(max(0.,dot(reflect(-v,n),l)),18.); vec3 c=vH<.5?vec3(.86,.78,.66):vH<.8?mix(vec3(.24,.10,.85),vec3(.62,.44,1.),vH*3.-1.5):vec3(1.,.5,.18); gl_FragColor=vec4(c*(.22+d)+s*.7,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); bits.frustumCulled = false; scene.add(bits);
  return scene;
}
