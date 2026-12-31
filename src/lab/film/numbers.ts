import { BoxGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from "three";
import { seeded } from "./sdf";
import { uSky } from "./sky";

/** Points filling a word, in units where the letters are about 3.3 tall. */
function textPoints(text: string, n: number, rnd: () => number) {
  const c = document.createElement("canvas"); c.width = 900; c.height = 300; const x = c.getContext("2d", { willReadFrequently: true })!;
  x.font = "850 250px 'Archivo Variable', 'Arial Black', sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 450, 160);
  const d = x.getImageData(0, 0, 900, 300).data, hit: number[] = []; for (let i = 0; i < 270000; i++) if (d[i * 4 + 3] > 130) hit.push(i);
  const out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const p = hit[Math.floor(((i + rnd()) / n) * hit.length)]; out.set([((p % 900) + rnd() - 450) / 55, (150 - Math.floor(p / 900) - rnd()) / 55, (rnd() - 0.5) * 0.7], i * 3); }
  // Shuffle so neighbours in one word are not neighbours in the next.
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); for (let k = 0; k < 3; k++) { const t = out[i * 3 + k]; out[i * 3 + k] = out[j * 3 + k]; out[j * 3 + k] = t; } }
  return out;
}

/** The bits from the whirlpool, orbiting under the ceiling until they are asked to spell something. */
export function makeNumbers(words: string[], phone: boolean) {
  const rnd = seeded(3), N = phone ? 5000 : 9500, W = words.length, scale = phone ? 0.235 : 0.47, root = new Group();
  const box = new BoxGeometry(1, 0.62, 0.2), g = new InstancedBufferGeometry(); g.setIndex(box.index); g.setAttribute("position", box.getAttribute("position")); g.setAttribute("normal", box.getAttribute("normal")); g.instanceCount = N;
  const orbit = new Float32Array(N * 3), rand = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { orbit.set([rnd() * 6.283, (1.3 + 3.5 * rnd() ** 0.8) / scale, (3.6 + rnd() * 3.4 - 2.45) / scale], i * 3); rand.set([rnd(), rnd(), rnd(), rnd()], i * 4); }
  g.setAttribute("aO", new InstancedBufferAttribute(orbit, 3)); g.setAttribute("aR", new InstancedBufferAttribute(rand, 4)); words.forEach((w, i) => g.setAttribute(`w${i}`, new InstancedBufferAttribute(textPoints(w, N, rnd), 3)));
  const u = { uT: uSky.uT, uS: { value: 0 } };
  // Stage 0 and W+1 are the orbit; 1..W are the words.
  const m = new ShaderMaterial({ uniforms: u, side: DoubleSide,
    vertexShader: `attribute vec3 aO,${words.map((_, i) => `w${i}`).join(",")}; attribute vec4 aR; uniform float uT,uS; varying vec3 vN,vW; varying float vK,vH;
      vec3 turn(vec3 v, vec3 k, float a){ return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.-cos(a)); }
      vec3 target(float i){ ${words.map((_, i) => `if(i>${i}.5&&i<${i + 1}.5) return w${i};`).join(" ")} float a=aO.x+uT*(.06+.35/(aO.y*${scale}+1.)); return vec3(cos(a)*aO.y,aO.z+sin(uT*.5+aR.x*40.)*.3,sin(a)*aO.y); }
      void main(){
        float i=min(floor(uS),${W}.), f=clamp((uS-i)*1.65-aR.x*.65,0.,1.); f=f*f*(3.-2.*f); vec3 p=mix(target(i),target(i+1.),f); float mid=sin(f*3.14159);
        vec3 ax=normalize(aR.xyz-.5+.001); p+=turn(vec3(0.,1.,0.),ax,uT*.4+aR.y*6.)*mid*(1.+aR.z*2.8);
        float word=i<.5?f:i>${W}.-.5?1.-f:1.; p+=vec3(sin(uT*.8+aR.x*40.),cos(uT*.7+aR.y*40.),sin(uT*.6+aR.z*40.))*mix(.16,.012,word);
        vec3 c=(modelMatrix*vec4(p,1.)).xyz; float sz=mix(.19,.135,word)*(.55+aR.y*.9)*${phone ? "1.25" : "1."}*(1.+mid*.5)*smoothstep(.5,2.2,distance(c,cameraPosition)), an=(1.-word*.8)*(aR.z*6.28+uT*(.15+aR.x*.5))+word*(aR.z-.5)*.5;
        vN=normalize(mat3(modelMatrix)*turn(normal,ax,an)); vec4 w=modelMatrix*vec4(p+turn(position*sz,ax,an),1.); vW=w.xyz; vK=word*(1.-mid*.6); vH=aR.w; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vN,vW; varying float vK,vH; void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vW); if(dot(n,v)<0.) n=-n; vec3 l=normalize(v+vec3(-.3,.9,.1)); float d=max(0.,dot(n,l)), s=pow(max(0.,dot(reflect(-v,n),l)),18.);
      vec3 loose=vH<.5?vec3(.86,.78,.66):vH<.8?mix(vec3(.24,.10,.85),vec3(.62,.44,1.),vH*3.-1.5):vec3(1.,.5,.18), set=vH<.62?vec3(.80,.62,.40):vH<.84?vec3(.90,.42,.12):vec3(.36,.20,.90); vec3 c=mix(loose*.75,set*.98,vK);
      gl_FragColor=vec4(c*(.2+d*.85)+s*mix(.5,.22,vK),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  for (const s of [1, -1]) { const q = new Mesh(g, m); q.frustumCulled = false; q.position.y = s * 2.45; q.scale.set(scale, s * scale, scale); root.add(q); } // and the reflection in the floor
  return { root, set(stage: number) { u.uS.value = stage; } };
}
