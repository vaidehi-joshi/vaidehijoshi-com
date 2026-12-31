import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, DirectionalLight, DoubleSide, Group, HemisphereLight, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, Mesh, PointLight, Scene, ShaderMaterial, TubeGeometry, Vector2, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeMug } from "./girl";
import { makeCat } from "./room";
import { ell, seeded, smin } from "./sdf";
import { coffeeMaterial, dome, uSky } from "./sky";

export const BRAIN_Z = -15, TEXT_Z = -40, SWIRL = new Vector3(0, -9, -50);
export const funnel = (r: number) => -10 / (1 + (r / 2.1) ** 2);

/** Points on a brain: two folded halves, cerebellum and stem. Fold depth goes in w. */
function brainPoints(n: number, rnd: () => number) {
  const out = new Float32Array(n * 3), fold = new Float32Array(n);
  const half = (x: number, y: number, z: number) => { const ax = Math.abs(x); let d = ell(ax, y, z, [1.42, 0.35, 0], [1.36, 2.0, 2.95]); d = smin(d, ell(ax, y, z, [1.6, -0.85, -0.55], [1.05, 0.9, 1.7]), 0.5); return Math.min(d, ell(ax, y, z, [0.85, -1.55, 1.75], [1.0, 0.72, 0.95]), ell(x, y, z, [0, -2.2, 0.75], [0.42, 1.3, 0.45])); };
  const crease = (x: number, y: number, z: number) => { const a = Math.sin(y * 1.5 + 1.3 * Math.sin(z * 1.3 + x)) + Math.sin(z * 1.7 + 1.5 * Math.sin(y * 1.2 - x * 0.8)); return Math.sin(a * 3.6 + x * 1.4 + 0.9 * Math.sin(z * 2.6 + y * 2)); };
  for (let i = 0; i < n;) {
    let x = (rnd() - 0.5) * 6.4, y = (rnd() - 0.5) * 6.6 - 0.3, z = (rnd() - 0.5) * 6.8, ok = false;
    for (let k = 0; k < 9; k++) { const d = half(x, y, z); if (Math.abs(d) < 0.01) { ok = true; break; } const e = 0.02, gx = half(x + e, y, z) - d, gy = half(x, y + e, z) - d, gz = half(x, y, z + e) - d, l = Math.hypot(gx, gy, gz) || 1; x -= (gx / l) * d; y -= (gy / l) * d; z -= (gz / l) * d; }
    if (!ok) continue; const c = crease(x, y, z), cb = z > 1.1 && y < -1.0 ? Math.sin(y * 17) : c; if (cb < -0.35 && rnd() < 0.82) continue;
    const s = 1 + 0.035 * cb; out.set([x * s, y * s, z * s], i * 3); fold[i] = cb; i++;
  }
  return { out, fold };
}
/** Points filling a word, in units where the letters are 4.4 tall. */
function textPoints(text: string, n: number, rnd: () => number) {
  const c = document.createElement("canvas"); c.width = 900; c.height = 300; const x = c.getContext("2d", { willReadFrequently: true })!;
  x.font = "850 250px 'Archivo Variable', 'Arial Black', sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 450, 160);
  const d = x.getImageData(0, 0, 900, 300).data, hit: number[] = []; for (let i = 0; i < 270000; i++) if (d[i * 4 + 3] > 130) hit.push(i);
  const out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const p = hit[Math.floor(((i + rnd()) / n) * hit.length)]; out.set([((p % 900) + rnd() - 450) / 55, (150 - Math.floor(p / 900) - rnd()) / 55, (rnd() - 0.5) * 0.7], i * 3); }
  // Shuffle so neighbours in one word are not neighbours in the next.
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); for (let k = 0; k < 3; k++) { const t = out[i * 3 + k]; out[i * 3 + k] = out[j * 3 + k]; out[j * 3 + k] = t; } }
  return out;
}

export function makeMind(phone: boolean, words: [string, string, string]) {
  const scene = new Scene(), rnd = seeded(3), N = phone ? 5000 : 9500; scene.add(dome("mind"));
  const base = new BoxGeometry(1, 0.62, 0.2); { const p = base.getAttribute("position"); for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (p.getY(i) > 0 ? 0.55 : 1) + (p.getY(i) > 0 ? 0.14 : 0)); base.computeVertexNormals(); }
  const g = new InstancedBufferGeometry(); g.setIndex(base.index); g.setAttribute("position", base.getAttribute("position")); g.setAttribute("normal", base.getAttribute("normal")); g.instanceCount = N;
  const scatter = new Float32Array(N * 3), swirl = new Float32Array(N * 3), rand = new Float32Array(N * 4), brain = brainPoints(N, rnd);
  for (let i = 0; i < N; i++) {
    const a = rnd() * 6.283, r = 3 + rnd() * 13; scatter.set([Math.cos(a) * r, Math.sin(a) * r, (rnd() - 0.6) * 34], i * 3);
    const sr = 1.2 + 15 * rnd() ** 0.8; swirl.set([rnd() * 6.283, sr, 0.15 + rnd() ** 3 * 2.4], i * 3); rand.set([rnd(), rnd(), rnd(), brain.fold[i]], i * 4);
  }
  const at = (k: string, a: Float32Array, s: number) => g.setAttribute(k, new InstancedBufferAttribute(a, s));
  at("a0", scatter, 3); at("a1", brain.out, 3); words.forEach((w, i) => at(`a${i + 2}`, textPoints(w, N, rnd), 3)); at("a5", swirl, 3); at("aR", rand, 4);
  const u = { uT: uSky.uT, uS: { value: 0 }, uTurn: { value: 1.3 }, uFit: { value: 1 }, uLift: { value: 1 }, uSize: { value: phone ? 1.3 : 1 } };
  const shards = new Mesh(g, new ShaderMaterial({
    uniforms: u,
    vertexShader: `attribute vec3 a0,a1,a2,a3,a4,a5; attribute vec4 aR; uniform float uT,uS,uTurn,uFit,uLift,uSize; varying vec3 vN,vW; varying float vK,vF,vH;
      vec3 turn(vec3 v, vec3 k, float a){ return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.-cos(a)); }
      vec3 target(float i){
        if(i<.5) return a0+vec3(0.,0.,${BRAIN_Z}.);
        if(i<1.5){ vec3 p=a1; float c=cos(uTurn),s=sin(uTurn); p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z); return p+vec3(0.,.2,${BRAIN_Z}.); }
        if(i<4.5){ vec3 p=i<2.5?a2:i<3.5?a3:a4; return p*uFit+vec3(0.,uLift,${TEXT_Z}.); }
        float r=a5.y, a=a5.x+uT*(.25+1.6/(r+1.)); float d=-10./(1.+(r/2.1)*(r/2.1)); return vec3(${SWIRL.x}.,${SWIRL.y}.,${SWIRL.z}.)+vec3(cos(a)*r,d+a5.z,sin(a)*r);
      }
      void main(){
        float i=min(floor(uS),4.), f=clamp((uS-i)*1.65-aR.x*.65,0.,1.); f=f*f*(3.-2.*f); vec3 A=target(i),B=target(i+1.), p=mix(A,B,f); float mid=sin(f*3.14159);
        vec3 ax=normalize(aR.xyz-.5+.001); p+=turn(vec3(0.,1.,0.),ax,uT*.4+aR.y*6.)*mid*(1.+aR.z*2.6);
        float word=(i==1.?f:i==2.||i==3.?1.:i==4.?1.-f:0.), br=(i==0.?f:i==1.?1.-f:0.);
        p+=vec3(sin(uT*.8+aR.x*40.),cos(uT*.7+aR.y*40.),sin(uT*.6+aR.z*40.))*mix(.16,.012,max(word,br));
        float sz=mix(.17,mix(.15,.15*mix(1.,uFit,.55),word),max(word,br))*(.55+aR.y*.9)*uSize*(1.+mid*.5);
        sz*=smoothstep(.5,3.2,distance(p,cameraPosition)); float an=(1.-word*.8)*(aR.z*6.28+uT*(.15+aR.x*.5)*(1.-br*.8))+word*(aR.z-.5)*.5;
        vN=turn(normal,ax,an); vec3 w=p+turn(position*sz,ax,an); vW=w; vK=word; vF=mix(1.,smoothstep(-.6,.8,aR.w),br); vH=aR.y; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform float uT,uS; varying vec3 vN,vW; varying float vK,vF,vH; void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vW), l=normalize(vec3(-.4,.75,.6));
      float d=max(0.,dot(n,l)), sp=pow(max(0.,dot(reflect(-v,n),l)),18.), fr=pow(1.-max(0.,dot(n,v)),3.);
      vec3 violet=mix(vec3(.24,.10,.85),vec3(.62,.44,1.),vH), amber=vec3(1.,.50,.18); vec3 c=mix(violet,amber,step(.87,vH)); c=mix(c,mix(vec3(.80,.72,1.),vec3(1.,.66,.36),step(.80,vH)),vK*.85);
      float pulse=smoothstep(.93,1.,sin(vW.z*1.1+vW.y*.9+vW.x*.6-uT*2.2)); vec3 o=c*(.20+d*.95+vK*.25)*vF+vec3(1.,.95,1.)*sp*.8*vF+vec3(.35,.2,1.)*fr*.6+c*pulse*1.3*vF*(1.-vK);
      float z=distance(cameraPosition,vW); o=mix(o,vec3(.03,.018,.09),1.-exp(-max(0.,z-14.)*.028)); gl_FragColor=vec4(o,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  })); shards.frustumCulled = false; scene.add(shards);

  // Synapses: long threads with sparks running along them.
  const lines: BufferGeometry[] = [];
  for (let i = 0; i < (phone ? 26 : 46); i++) {
    let a = rnd() * 6.28, r = 4 + rnd() * 8, z = 6 - rnd() * 34; const pts: Vector3[] = [];
    for (let k = 0; k < 6; k++) { pts.push(new Vector3(Math.cos(a) * r, Math.sin(a) * r, z)); a += (rnd() - 0.5) * 1.5; r = Math.max(3.6, r + (rnd() - 0.5) * 5); z -= 2 + rnd() * 5; }
    const t = new TubeGeometry(new CatmullRomCurve3(pts), 60, 0.014 + rnd() * 0.022, 5); t.setAttribute("aO", new BufferAttribute(new Float32Array(t.getAttribute("position").count).fill(rnd()), 1)); lines.push(t);
  }
  const thread = { uT: uSky.uT, uA: { value: 0 } };
  const threads = new Mesh(mergeGeometries(lines)!, new ShaderMaterial({ uniforms: thread, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `attribute float aO; varying float vO; varying vec2 vU; varying float vZ; void main(){ vU=uv; vO=aO; vec4 p=modelViewMatrix*vec4(position,1.); vZ=-p.z; gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform float uT,uA; varying float vO; varying vec2 vU; varying float vZ; void main(){ float s=fract(vU.x*1.5-uT*(.12+vO*.18)+vO*9.); float p=smoothstep(.90,1.,s); vec3 c=vec3(.20,.09,.62)*.7+mix(vec3(.6,.35,1.6),vec3(1.9,.8,.25),step(.6,vO))*p*2.; float e=smoothstep(0.,.1,vU.x)*smoothstep(1.,.9,vU.x); gl_FragColor=vec4(c*e*uA*exp(-vZ*.03)*smoothstep(.3,2.,vZ),1.); }` })); scene.add(threads);

  // Things that should not be this big.
  const props = new Group(); scene.add(props);
  const cat = makeCat(0.01), mug = makeMug(); cat.root.scale.setScalar(26); cat.root.position.set(9.5, -5.2, -36); cat.root.rotation.set(0.1, -0.55, 0.1); mug.scale.setScalar(46); mug.position.set(-10.5, 3.4, -37); mug.rotation.set(0.5, 0.9, 0.55); props.add(cat.root, mug);
  scene.add(new HemisphereLight("#8f7bff", "#ff9350", 0.7)); const key = new DirectionalLight("#cfc2ff", 2.2); key.position.set(-3, 6, 6); scene.add(key); const warm = new PointLight("#ff8f45", 500, 60); warm.position.set(3, -9, -36); scene.add(warm);

  const prof: Vector2[] = []; for (let i = 0; i <= 70; i++) { const r = 0.02 + 19 * (i / 70) ** 2; prof.push(new Vector2(r, funnel(r))); }
  const cm = coffeeMaterial(19, 4.2); cm.side = DoubleSide; const whirl = new Mesh(new LatheGeometry(prof, 96), cm); whirl.position.copy(SWIRL); whirl.renderOrder = 2; scene.add(whirl);
  return { scene, u, set(s: { stage: number; turn: number; threads: number; whirl: number; t: number }) {
    u.uS.value = s.stage; u.uTurn.value = s.turn; thread.uA.value = s.threads; threads.visible = s.threads > 0.01; cm.uniforms.uFade.value = s.whirl; whirl.visible = s.whirl > 0.01;
    cat.root.position.y = -5.2 + Math.sin(s.t * 0.4) * 0.4; mug.rotation.z = 0.55 + Math.sin(s.t * 0.3) * 0.12; mug.position.y = 3.4 + Math.cos(s.t * 0.35) * 0.4;
    props.position.y = -s.whirl * 6; props.visible = s.stage > 1.3 && s.stage < 4.95; props.scale.setScalar(1); cat.root.position.x = 9.5 + 9 * Math.max(0, 2 - s.stage); mug.position.x = -10.5 - 9 * Math.max(0, 2 - s.stage);
  } };
}
