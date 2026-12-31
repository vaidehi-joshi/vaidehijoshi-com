import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type Material, type Object3D, ShaderMaterial, TubeGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeEllie } from "./ellie";
import { makeMug } from "./girl";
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
/** Space is painted over the room, so whatever floats in it has to be drawn after that. */
const above = (o: Object3D) => o.traverse((c) => { const m = (c as Mesh).material as Material | undefined; if (m) { m.transparent = true; c.renderOrder = 3; } });

/** The bits from the whirlpool, orbiting under the ceiling until they are asked to spell something, and what floats around them. */
export function makeNumbers(words: string[], phone: boolean) {
  const rnd = seeded(3), N = phone ? 5000 : 9500, W = words.length, scale = phone ? 0.235 : 0.47, Y = 2.45, root = new Group();
  // A chip of porcelain: a box with one end pinched.
  const chip = new BoxGeometry(1, 0.62, 0.2); { const p = chip.getAttribute("position"); for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (p.getY(i) > 0 ? 0.55 : 1) + (p.getY(i) > 0 ? 0.14 : 0)); chip.computeVertexNormals(); }
  const g = new InstancedBufferGeometry(); g.setIndex(chip.index); g.setAttribute("position", chip.getAttribute("position")); g.setAttribute("normal", chip.getAttribute("normal")); g.instanceCount = N;
  const orbit = new Float32Array(N * 3), rand = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { orbit.set([rnd() * 6.283, (1.3 + 3.5 * rnd() ** 0.8) / scale, (3.6 + rnd() * 3.4 - Y) / scale], i * 3); rand.set([rnd(), rnd(), rnd(), rnd()], i * 4); }
  g.setAttribute("aO", new InstancedBufferAttribute(orbit, 3)); g.setAttribute("aR", new InstancedBufferAttribute(rand, 4)); words.forEach((w, i) => g.setAttribute(`w${i}`, new InstancedBufferAttribute(textPoints(w, N, rnd), 3)));
  const u = { uT: uSky.uT, uS: { value: 0 } };
  // Stage 0 and W+1 are the orbit; 1..W are the words.
  const bits = (late: boolean) => new ShaderMaterial({ uniforms: u, side: DoubleSide, transparent: late,
    vertexShader: `attribute vec3 aO,${words.map((_, i) => `w${i}`).join(",")}; attribute vec4 aR; uniform float uT,uS; varying vec3 vN,vW; varying float vK,vH;
      vec3 turn(vec3 v, vec3 k, float a){ return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.-cos(a)); }
      vec3 target(float i){ ${words.map((_, i) => `if(i>${i}.5&&i<${i + 1}.5) return w${i};`).join(" ")} float a=aO.x+uT*(.06+.35/(aO.y*${scale}+1.)); return vec3(cos(a)*aO.y,aO.z+sin(uT*.5+aR.x*40.)*.3,sin(a)*aO.y); }
      void main(){
        float i=min(floor(uS),${W}.), f=clamp((uS-i)*1.65-aR.x*.65,0.,1.); f=f*f*(3.-2.*f); vec3 p=mix(target(i),target(i+1.),f); float mid=sin(f*3.14159);
        // On the way from one word to the next the cloud blows outwards, some of it straight past you.
        vec3 ax=normalize(aR.xyz-.5+.001); p+=turn(vec3(0.,1.,0.),ax,uT*.4+aR.y*6.)*mid*(1.4+aR.z*4.2); p.z+=mid*pow(aR.y,3.)*9.;
        float word=i<.5?f:i>${W}.-.5?1.-f:1.; p+=vec3(sin(uT*.8+aR.x*40.),cos(uT*.7+aR.y*40.),sin(uT*.6+aR.z*40.))*mix(.16,.012,word);
        vec3 c=(modelMatrix*vec4(p,1.)).xyz; float sz=mix(.19,.135,word)*(.55+aR.y*.9)*${phone ? "1.25" : "1."}*(1.+mid*.7)*smoothstep(.4,1.8,distance(c,cameraPosition)), an=(1.-word*.8)*(aR.z*6.28+uT*(.15+aR.x*.5))+word*(aR.z-.5)*.5+mid*(aR.z-.5)*7.;
        vN=normalize(mat3(modelMatrix)*turn(normal,ax,an)); vec4 w=modelMatrix*vec4(p+turn(position*sz,ax,an),1.); vW=w.xyz; vK=word*(1.-mid*.75); vH=aR.w; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uT; varying vec3 vN,vW; varying float vK,vH; void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vW); if(dot(n,v)<0.) n=-n; vec3 l=normalize(v*.6+vec3(-.4,.75,.2)); float d=max(0.,dot(n,l)), sp=pow(max(0.,dot(reflect(-v,n),l)),18.), fr=pow(1.-max(0.,dot(n,v)),3.);
      float hue=fract(vH*7.13); vec3 c=mix(mix(vec3(.24,.10,.85),vec3(.62,.44,1.),vH),vec3(1.,.50,.18),step(.80,hue)); c=mix(c,mix(vec3(.72,.60,1.),vec3(1.,.62,.32),step(.80,hue)),vK*.85);
      float pulse=smoothstep(.93,1.,sin(vW.z*2.3+vW.y*1.9+vW.x*1.3-uT*2.2)); vec3 o=c*(.20+d*.95+vK*.12)+vec3(1.,.95,1.)*sp*mix(.8,.45,vK)+vec3(.35,.2,1.)*fr*.6+c*pulse*1.3*(1.-vK);
      gl_FragColor=vec4(o,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const real = new Mesh(g, bits(true)), echo = new Mesh(g, bits(false)); real.renderOrder = 3; for (const [m, s] of [[real, 1], [echo, -1]] as const) { m.frustumCulled = false; m.position.y = s * Y; m.scale.set(scale, s * scale, scale); root.add(m); }

  // Synapses: long threads with sparks running along them.
  const lines: BufferGeometry[] = [];
  for (let i = 0; i < (phone ? 22 : 44); i++) {
    let a = rnd() * 6.28, r = 2.6 + rnd() * 4, z = 7 - rnd() * 14; const pts: Vector3[] = [];
    for (let k = 0; k < 6; k++) { pts.push(new Vector3(Math.cos(a) * r, Y + Math.sin(a) * r, z)); a += (rnd() - 0.5) * 1.5; r = Math.max(2.4, r + (rnd() - 0.5) * 2.6); z -= 1 + rnd() * 2.4; }
    const t = new TubeGeometry(new CatmullRomCurve3(pts), 60, 0.006 + rnd() * 0.01, 5); t.setAttribute("aO", new BufferAttribute(new Float32Array(t.getAttribute("position").count).fill(rnd()), 1)); lines.push(t);
  }
  const uA = { value: 0 }, threads = new Mesh(mergeGeometries(lines)!, new ShaderMaterial({ uniforms: { uT: uSky.uT, uA }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `attribute float aO; varying float vO,vZ; varying vec2 vU; void main(){ vU=uv; vO=aO; vec4 p=modelViewMatrix*vec4(position,1.); vZ=-p.z; gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform float uT,uA; varying float vO,vZ; varying vec2 vU; void main(){ float s=fract(vU.x*1.5-uT*(.12+vO*.18)+vO*9.), p=smoothstep(.90,1.,s); vec3 c=vec3(.20,.09,.62)*.7+mix(vec3(.6,.35,1.6),vec3(1.9,.8,.25),step(.6,vO))*p*2.; float e=smoothstep(0.,.1,vU.x)*smoothstep(1.,.9,vU.x); gl_FragColor=vec4(c*e*uA*exp(-vZ*.05)*smoothstep(.3,1.5,vZ),1.); }` })); threads.renderOrder = 3; root.add(threads);

  // Things that should not be this big.
  const ellie = makeEllie(phone), mug = makeMug(), props = new Group(); props.add(ellie.root, mug); above(props); root.add(props); ellie.root.scale.setScalar(phone ? 4.6 : 7.4); mug.scale.setScalar(phone ? 10 : 21); ellie.root.rotation.set(0.12, -0.28, 0.08);
  return { root, set(stage: number, space: number, t: number) {
    u.uS.value = stage; echo.visible = space < 1; uA.value = space ** 3; threads.visible = space > 0.01; props.visible = space > 0.02; if (!props.visible) return;
    const out = (1 - space) ** 2 * 6; ellie.tick(t); ellie.root.position.set((phone ? 0.95 : 3.85) + out, (phone ? 0.98 : 0.72) + Math.sin(t * 0.4) * 0.12, 1.9); mug.position.set((phone ? -1.25 : -4.7) - out, (phone ? 4.1 : 3.7) + Math.cos(t * 0.35) * 0.14, 1.2); mug.rotation.set(0.5, 0.9, 0.55 + Math.sin(t * 0.3) * 0.12);
  } };
}
