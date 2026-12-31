import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, PerspectiveCamera, Points, Scene, ShaderMaterial, Vector3 } from "three";
import { makeRenderer, run, trackPointer, type Ctx, type Option } from "./shared";

type Shape = { pos: Float32Array; col: Float32Array; leg: Float32Array; flat: boolean };
const PINK = [1, 0.2, 0.52], HOT = [1, 0.72, 0.85], CYAN = [0.25, 0.85, 1], DIM = [0.35, 0.1, 0.32];
const R = Math.random;
const dir = () => { const z = R() * 2 - 1, a = R() * 6.2832, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), z, s * Math.sin(a)]; };

/** One point on a ladybird seen from above and in front. x is left/right, z is forward. */
function bugPoint(): { p: number[]; c: number[]; l: number } {
  const k = R();
  if (k < 0.56) { // wing cases
    const d = dir(); d[1] = Math.abs(d[1]);
    const p = [d[0] * 1.18, d[1] * 0.92, d[2] * 1.42 - 0.2];
    const spots = [[0.55, 0.45], [0.75, -0.35], [0.42, -1.05], [0.28, -0.2]];
    const spot = spots.some(([x, z]) => Math.hypot(Math.abs(p[0]) - x, p[2] - z) < 0.235);
    const seam = Math.abs(p[0]) < 0.035;
    return { p, c: spot ? CYAN : seam ? HOT : PINK, l: 0 };
  }
  if (k < 0.62) { const d = dir(); return { p: [d[0] * 1.15, -Math.abs(d[1]) * 0.2, d[2] * 1.38 - 0.2], c: DIM, l: 0 }; }
  if (k < 0.75) { const d = dir(); return { p: [d[0] * 0.72, d[1] * 0.5 + 0.18, d[2] * 0.5 + 1.38], c: [0.75, 0.45, 1], l: 0 }; }
  if (k < 0.79) { const d = dir(), s = R() < 0.5 ? -1 : 1; return { p: [s * 0.4 + d[0] * 0.17, 0.42 + d[1] * 0.17, 1.72 + d[2] * 0.17], c: [1, 1, 1], l: 0 }; }
  if (k < 0.85) { // antennae
    const s = R() < 0.5 ? -1 : 1, t = R(), tip = R() < 0.25, d = dir();
    const u = tip ? 1 : t, r = tip ? 0.09 : 0.02;
    return { p: [s * (0.22 + u * 0.55) + d[0] * r, 0.55 + Math.sin(u * 2.2) * 0.75 + d[1] * r, 1.75 + u * 0.75 + d[2] * r], c: tip ? CYAN : HOT, l: 0 };
  }
  const s = R() < 0.5 ? -1 : 1, i = Math.floor(R() * 3), t = R(), d = dir();
  const x = t < 0.5 ? 0.95 + t * 1.5 : 1.7 + (t - 0.5) * 0.9, y = t < 0.5 ? 0.05 + t * 0.9 : 0.5 - (t - 0.5) * 2.1;
  return { p: [s * x + d[0] * 0.045, y + d[1] * 0.045, (1 - i) * 0.85 + (1 - i) * t * 0.55 - 0.1 + d[2] * 0.045], c: HOT, l: (i + (s > 0 ? 0 : 1)) % 2 ? t : -t };
}

function bugs(n: number, spots: number[][]): Shape {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), leg = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const [x, y, z, s, rot] = spots[i % spots.length], b = bugPoint();
    const c = Math.cos(rot), q = Math.sin(rot);
    pos.set([x + (b.p[0] * c + b.p[2] * q) * s, y + b.p[1] * s, z + (-b.p[0] * q + b.p[2] * c) * s], i * 3);
    col.set(b.c, i * 3);
    leg[i] = b.l * s;
  }
  return { pos, col, leg, flat: false };
}

function words(n: number, text: string): Shape {
  const c = document.createElement("canvas"); c.width = 1000; c.height = 320;
  const g = c.getContext("2d")!;
  let size = 260;
  do { g.font = `400 ${size}px "Rozha One", serif`; size -= 8; } while (g.measureText(text).width > 960);
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 500, 170);
  const data = g.getImageData(0, 0, 1000, 320).data, hits: number[] = [];
  for (let y = 0; y < 320; y += 2) for (let x = 0; x < 1000; x += 2) if (data[(y * 1000 + x) * 4 + 3] > 128) hits.push(x, y);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const h = Math.floor(R() * (hits.length / 2)) * 2;
    pos.set([(hits[h] + R() * 2 - 500) / 150, -(hits[h + 1] + R() * 2 - 165) / 150 + 0.3, (R() - 0.5) * 0.35], i * 3);
    const m = R(); col.set(m < 0.12 ? CYAN : m < 0.4 ? HOT : PINK, i * 3);
  }
  return { pos, col, leg: new Float32Array(n), flat: true };
}

const vert = /* glsl */ `
attribute vec3 to, colTo, color3; attribute float rnd, leg, legTo;
uniform float uTime, uMix, uDpr, uWalk, uScale; uniform vec3 uMouse;
varying vec3 vC; varying float vA;
vec3 swirl(vec3 p){return vec3(sin(p.y*1.9+uTime)+cos(p.z*1.4),sin(p.z*1.7-uTime*.8)+cos(p.x*1.6),sin(p.x*1.8+uTime*.6)+cos(p.y*1.3));}
void main(){
  float m=smoothstep(0.,1.,clamp(uMix*1.7-rnd*.7,0.,1.));
  vec3 p=mix(position,to,m);
  float l=mix(leg,legTo,m); float w=sin(uTime*9.+sign(l)*1.57)*abs(l)*uWalk;
  p.z+=w*.32; p.y+=max(0.,w)*.22;
  float b=sin(3.14159*m);
  vec3 away=normalize(vec3(sin(rnd*91.),cos(rnd*57.),sin(rnd*33.)));
  p+=away*b*(1.4+fract(rnd*17.)*3.6)+swirl(p*.8)*b*.7;
  p+=swirl(p*2.+rnd*6.)*.012;
  vec4 wp=modelMatrix*vec4(p,1.);
  vec3 d=wp.xyz-uMouse; float r=length(d.xy); float push=exp(-r*r*2.6);
  wp.xyz+=normalize(d+vec3(0.,0.,.4))*push*(.55+rnd*.9);
  vec4 mv=viewMatrix*wp; gl_Position=projectionMatrix*mv;
  gl_PointSize=uDpr*uScale*(1.+1.7*pow(rnd,5.))*(1.+b*.7+push)*17./-mv.z;
  vC=mix(color3,colTo,m)+vec3(.5,.35,.6)*(b*.5+push*.7); vA=.62+.38*sin(uTime*2.+rnd*60.);
}`;
const fragS = /* glsl */ `
varying vec3 vC; varying float vA;
void main(){float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.08,d); gl_FragColor=vec4(vC*a*vA*.8,1.);}`;

export default function particles({ host, still, say }: Ctx): Option {
  const N = innerWidth < 720 ? 34000 : 70000;
  const renderer = makeRenderer(host, 2);
  const scene = new Scene(), cam = new PerspectiveCamera(34, 1, 0.1, 60), root = new Group();
  scene.add(root);
  const shapes: { make(): Shape; line: string }[] = [
    { make: () => bugs(N, [[0, 0, 0, 1.02, 0]]), line: "It's back." },
    { make: () => words(N, "fixed it"), line: "Easy." },
    { make: () => bugs(N, [[-1.75, 0, 0, 0.8, 0.35], [1.75, 0, 0, 0.8, -0.35]]), line: "Oh. Now there are two." },
    { make: () => words(N, "it's fine"), line: "Everything is fine." },
    { make: () => bugs(N, [[0, -0.2, 0.7, 0.62, 0], [-2.4, 0.1, 0, 0.55, 0.5], [2.4, 0.1, 0, 0.55, -0.5], [-1.25, 1, -1.6, 0.52, 0.2], [1.25, 1, -1.6, 0.52, -0.2]]), line: "It is not fine." },
  ];
  let at = 0, cur = shapes[0].make(), next: Shape | null = null;
  const geo = new BufferGeometry();
  const set = (n: string, a: Float32Array, s: number) => geo.setAttribute(n, new BufferAttribute(a, s));
  const rnd = new Float32Array(N).map(() => R());
  set("rnd", rnd, 1);
  const load = (a: Shape, b: Shape) => { set("position", a.pos, 3); set("color3", a.col, 3); set("leg", a.leg, 1); set("to", b.pos, 3); set("colTo", b.col, 3); set("legTo", b.leg, 1); };
  load(cur, cur);
  const u = { uTime: { value: 2 }, uMix: { value: 0 }, uDpr: { value: renderer.getPixelRatio() }, uWalk: { value: 1 }, uScale: { value: 1 }, uMouse: { value: new Vector3(99, 99, 0) } };
  const mat = new ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: fragS, blending: AdditiveBlending, transparent: true, depthWrite: false });
  const pts = new Points(geo, mat); pts.frustumCulled = false; root.add(pts);
  const ptr = trackPointer(host), hit = new Vector3();
  const stop = run(renderer, host, still, (w, h) => {
    cam.aspect = w / h;
    const dist = Math.max(8.6, 11.8 / cam.aspect);
    cam.position.set(0, 0.2, dist); cam.lookAt(0, -dist * 0.085, 0);
    u.uScale.value = Math.min(1.25, h / 760) * (dist / 9);
    cam.updateProjectionMatrix();
  }, (dt) => {
    u.uTime.value += dt;
    if (next) {
      u.uMix.value += dt / 1.9;
      if (u.uMix.value >= 1) { cur = next; next = null; load(cur, cur); u.uMix.value = 0; }
    }
    const flat = (next ?? cur).flat, { p, inside } = ptr.state;
    const ry = flat ? p.x * 0.18 : p.x * 0.85 + Math.sin(u.uTime.value * 0.5) * 0.18, rx = flat ? 0 : 0.62 - p.y * 0.28;
    const k = still ? 1 : 1 - Math.exp(-dt * 3.4);
    root.rotation.y += (ry - root.rotation.y) * k; root.rotation.x += (rx - root.rotation.x) * k;
    root.position.y = flat ? 0 : Math.sin(u.uTime.value * 1.6) * 0.05;
    if (inside) {
      hit.set(p.x, p.y, 0.5).unproject(cam).sub(cam.position);
      hit.multiplyScalar(-cam.position.z / hit.z).add(cam.position);
      if (u.uMouse.value.x > 90) u.uMouse.value.copy(hit); else u.uMouse.value.lerp(hit, 1 - Math.exp(-dt * 12));
    }
    renderer.render(scene, cam);
  });
  return {
    poke() {
      if (next) return;
      at = (at + 1) % shapes.length;
      const target = shapes[at].make();
      say(shapes[at].line);
      if (still) { cur = target; load(cur, cur); root.rotation.set(cur.flat ? 0 : 0.62, 0, 0); renderer.render(scene, cam); return; }
      next = target; load(cur, next); u.uMix.value = 0;
    },
    destroy() { ptr.stop(); stop(); geo.dispose(); mat.dispose(); },
  };
}
