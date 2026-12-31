import { AdditiveBlending, BackSide, BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, RingGeometry, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, Vector2, type Texture } from "three";
import { artist, highlights, jobs, projects, works, type Work } from "../../data/works";
import { makeNumbers } from "./numbers";
import { seeded } from "./sdf";
import { coffeeMaterial, type makeSpace, NOISE, uSky } from "./sky";

export const R = 10, H = 5.4, EYE = 2.05;
type Slot = { kind: "work"; work: Work; index: number } | { kind: "hello" | "projects" | "artist" };
export const slots: Slot[] = [{ kind: "hello" }, ...jobs.map((work, i) => ({ kind: "work" as const, work, index: i })), { kind: "projects" }, ...projects.map((work, i) => ({ kind: "work" as const, work, index: jobs.length + i })), { kind: "artist" }];
export const GAP = (Math.PI * 2) / (slots.length + 0.35), /** The artist stands a little apart from the last picture. */ angleOf = (slot: number) => slot * GAP + 0.1 * Math.max(0, slot - slots.length + 2);
/** The portrait counts as the picture after the last one. */
export const ME = works.length, slotOf = (work: number) => slots.findIndex((s) => (work === ME ? s.kind === "artist" : s.kind === "work" && s.index === work));

/** A plane that follows the curve of the wall. */
const bent = (w: number, h: number) => { const g = new PlaneGeometry(w, h, 24, 1), p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) p.setZ(i, R - Math.sqrt(R * R - p.getX(i) ** 2)); return g; };
const INK = "#fff4e0", SOFT = "#e2cdbd";
function board(w: number, h: number, k: number, draw: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas"); c.width = w * k; c.height = h * k; const x = c.getContext("2d")!; x.scale(k, k); x.textBaseline = "top"; draw(x); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}
const big = (s: number) => `850 ${s}px "Archivo Variable", "Arial Black", sans-serif`, small = (s: number, w = 500) => `${w} ${s}px "Hanken Grotesk Variable", sans-serif`;
/** Wraps text and returns the y below it. */
function write(x: CanvasRenderingContext2D, s: string, font: string, color: string, a: number, y: number, max: number, lead: number) { x.font = font; x.fillStyle = color; let l = ""; for (const w of s.split(" ")) { if (l && x.measureText(l + " " + w).width > max) { x.fillText(l, a, y); y += lead; l = w; } else l = l ? l + " " + w : w; } x.fillText(l, a, y); return y + lead; }

export function makeGallery(urls: Record<string, string>, phone: boolean, space: ReturnType<typeof makeSpace>) {
  const scene = new Scene(), hall = new Group(), rnd = seeded(9), loader = new TextureLoader(); scene.background = new Color("#0d0610");
  const wallU = { uGap: { value: GAP }, uN: { value: slots.length } };
  hall.add(Object.assign(new Mesh(new CylinderGeometry(R, R, H, 160, 1, true), new ShaderMaterial({ side: BackSide, uniforms: wallU, vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uGap,uN; varying vec3 vP; ${NOISE} void main(){ float a=atan(vP.x,-vP.z); if(a<-uGap*.7) a+=6.28318; float y=vP.y+${(H / 2).toFixed(2)}; float i=clamp(floor(a/uGap+.5),0.,uN-1.); float d=(a-i*uGap)*${R}.;
      float top=4.55, w=sqrt(max(0.,top-y))*1.02+.0; float edge=1.-smoothstep(w*.72,w*1.12+.02,abs(d)); float pool=edge*mix(.35,1.,smoothstep(0.2,3.9,y))*smoothstep(top+.02,top-.35,y); float core=exp(-(d*d)*.9-(y-3.7)*(y-3.7)*.9);
      float pl=fbm(vec2(a*22.,y*2.2)); vec3 base=mix(vec3(.045,.018,.034),vec3(.075,.031,.045),pl); float sign=(i<.5||abs(i-8.)<.5||i>uN-1.5)?.26:1.; vec3 c=base*(.75+.35*y/5.4)+vec3(.36,.165,.075)*pool*(.72+.35*pl)*sign+vec3(.95,.56,.27)*core*.36*sign;
      c+=vec3(.9,.42,.16)*exp(-y*9.)*.35; c*=smoothstep(0.,.03,y); gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })), {}));
  hall.children[0].position.y = H / 2;
  const hang = (o: Object3D, a: number, y: number, off = 0.03) => { o.position.set(Math.sin(a) * (R - off), y, -Math.cos(a) * (R - off)); o.rotation.y = -a; hall.add(o); return o; };

  const gilt = new MeshStandardMaterial({ color: "#c98d3f", metalness: 0.85, roughness: 0.36 }), wood = new MeshStandardMaterial({ color: "#2b1410", roughness: 0.5 }), paper = "#f8eedb";
  const pics: { mesh: Mesh; /** Where it hangs. */ a: number; y: number; w: number; h: number; live: number; u: { map: { value: Texture | null }; uT: { value: number }; uLive: { value: number }; uHit: { value: Vector2 }; uAge: { value: number }; uAsp: { value: number }; uShow: { value: number } } }[] = [];
  /** A framed painting on the wall. */
  const frame = (id: string, index: number, a: number, y: number, tallest: number, dark: boolean) => {
    const g = new Group(), asp = SIZES[id], h = Math.min(tallest, Math.sqrt(4.7 / asp)), w = h * asp, f = 0.085, u = { map: { value: null as Texture | null }, uT: uSky.uT, uLive: { value: 0 }, uHit: { value: new Vector2(0.5, 0.5) }, uAge: { value: 9 }, uAsp: { value: asp }, uShow: { value: 0 } };
    const m = new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({ uniforms: u, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D map; uniform float uT,uLive,uAge,uAsp,uShow; uniform vec2 uHit; varying vec2 vU; ${NOISE} void main(){ vec2 q=vU*vec2(uAsp,1.), e=vec2(noise(q*4.+uT*.35),noise(q*4.+9.-uT*.3))-.5; vec2 rim=smoothstep(0.,.06,vU)*smoothstep(1.,.94,vU); vec2 o=e*.016*uLive*rim.x*rim.y;
        vec2 k=(vU-uHit)*vec2(uAsp,1.); float r=length(k), w=sin((r-uAge*.9)*34.)*exp(-abs(r-uAge*.9)*7.)*exp(-uAge*1.5); o+=normalize(k+1e-4)*w*.03*rim.x*rim.y; vec3 c=texture2D(map,vU+o).rgb; c=mix(vec3(.16,.09,.08),c,uShow); float l=.80+.34*smoothstep(-.2,1.1,vU.y)-.30*length((vU-.5)*vec2(.9,.8)); gl_FragColor=vec4(c*(l+uLive*.04+w*.35)*.98,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
    m.position.z = 0.055; m.userData.work = index; g.add(m);
    for (const [bw, bh, x, y] of [[w + f * 2, f, 0, h / 2 + f / 2], [w + f * 2, f, 0, -h / 2 - f / 2], [f, h, w / 2 + f / 2, 0], [f, h, -w / 2 - f / 2, 0]]) { const b = new Mesh(new BoxGeometry(bw, bh, 0.12), dark ? wood : gilt); b.position.set(x, y, 0.03); g.add(b); }
    const sh = new Mesh(bent(w + 0.9, h + 0.9), SHADOW); sh.position.set(0, -0.14, 0.012 - (w * w) / (8 * R)); g.add(sh); hang(g, a, y, 0.03 + (w * w) / (8 * R));
    pics.push({ mesh: m, a, y, w, h, live: 0, u }); return w + f * 2;
  };
  slots.forEach((s, i) => {
    const a = angleOf(i);
    if (s.kind === "work") {
      const w = frame(s.work.id, s.index, a, EYE + 0.12, 2.5, i % 3 === 1);
      const pw = 1.02, ph = 0.66, card = new Mesh(new PlaneGeometry(pw, ph), new MeshBasicMaterial({ map: board(408, 264, 2, (x) => { x.fillStyle = paper; x.fillRect(0, 0, 408, 264); let y = write(x, s.work.org, big(33), "#22120f", 24, 24, 360, 35); y = write(x, s.work.role, small(24, 600), "#22120f", 24, y + 6, 360, 28); y = write(x, s.work.dates, small(24), "#7a4a2c", 24, y + 2, 360, 30); write(x, s.work.painting, `italic ${small(21)}`, "#6b554d", 24, Math.max(y + 10, 202), 360, 25); }), color: "#d8cdbd" }));
      hang(card, a + (w / 2 + 0.2 + pw / 2) / R, 1.42, 0.05);
    } else {
      const t = new Mesh(bent(phone ? 2.9 : 3.35, phone ? 2.175 : 2.5125), new MeshBasicMaterial({ transparent: true, depthWrite: false, map: board(900, 675, 1.6, (x) => {
        if (s.kind === "hello") { let y = write(x, "Seven years, eleven paintings", big(92), INK, 20, 60, 860, 88); y = write(x, "Everything I have worked on so far, newest first.", small(37), INK, 24, y + 26, 720, 48); write(x, "Click any painting to step closer.", small(32), "#ffc27a", 24, y + 22, 720, 42); }
        if (s.kind === "projects") { const y = write(x, "After hours", big(104), INK, 20, 170, 860, 98); write(x, "Things I built because nobody stopped me.", small(37), INK, 24, y + 20, 620, 48); }
        if (s.kind === "artist") { let y = write(x, "About the artist", big(70), INK, 20, 10, 860, 72) + 12; for (const [a, b, c] of artist.study) { y = write(x, a, small(29, 700), INK, 24, y, 840, 36); y = write(x, `${b}, ${c}`, small(26), SOFT, 24, y, 840, 34) + 8; } y = write(x, "Skills", small(29, 700), INK, 24, y + 8, 840, 36); y = write(x, artist.skills, small(26), SOFT, 24, y, 830, 33) + 8; y = write(x, "Awards", small(29, 700), INK, 24, y + 8, 840, 36); for (const w of artist.awards) y = write(x, w, small(26), SOFT, 24, y, 840, 33); }
      }) })); const me = s.kind === "artist"; hang(t, a + (me && !phone ? 0.1 : 0), EYE - (me && phone ? 0.5 : 0.12), 0.04); if (me) frame("artist", ME, phone ? a : a - 0.165, phone ? 3.72 : EYE - 0.12, phone ? 1.6 : 1.95, false);
    }
  });
  scene.add(hall); const mirror = hall.clone(true); mirror.scale.y = -1; scene.add(mirror);

  // Floor: still coffee, just see-through enough to show the room upside down.
  const floor = new Mesh(new CircleGeometry(R, 96).rotateX(-Math.PI / 2), new ShaderMaterial({ transparent: true, uniforms: { uT: uSky.uT }, vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `uniform float uT; varying vec3 vW; ${NOISE} void main(){ vec3 v=normalize(cameraPosition-vW); float r=length(vW.xz), a=atan(vW.z,vW.x), s=a*2.+log(r+.3)*3.4-uT*.05; float n=fbm(vec2(cos(s),sin(s))*2.+r*.5), cr=smoothstep(.52,.8,n)*smoothstep(10.,5.,r); float f=pow(clamp(1.-v.y,0.,1.),2.2); float rp=noise(vW.xz*3.+uT*.25)*.06; vec3 c=mix(vec3(.018,.007,.006),vec3(.15,.065,.03),cr*.8)+vec3(.05,.02,.05)*f; gl_FragColor=vec4(c,clamp(.93-.85*f+rp,.12,1.));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); floor.renderOrder = 1; scene.add(floor);

  // Ceiling with the surface of the coffee turning above it.
  const lid = new Mesh(new RingGeometry(5, R, 96).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: "#1c0d18" })); lid.position.y = H; scene.add(lid);
  const rim = new Mesh(new TorusGeometry(5, 0.045, 10, 120).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: new Color("#ffb066").multiplyScalar(1.7) })); rim.position.y = H; scene.add(rim);
  const well = new Mesh(new CylinderGeometry(5, 5, 2.4, 96, 1, true), new MeshBasicMaterial({ color: "#2a120d", side: BackSide })); well.position.y = H + 1.2; scene.add(well);
  const sm = coffeeMaterial(5.05, 2.8); sm.side = DoubleSide; const surface = new Mesh(new CircleGeometry(5.05, 96).rotateX(Math.PI / 2), sm); surface.position.y = H + 2.4; scene.add(surface);
  const shaft = new Mesh(new CylinderGeometry(4.2, 5.4, H + 2.2, 64, 1, true), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: {}, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec2 vU; void main(){ gl_FragColor=vec4(vec3(1.,.55,.28)*.022*pow(max(0.,vU.y),1.5),1.); }` })); shaft.position.y = (H + 2.2) / 2; scene.add(shaft);

  // The centrepiece, and the space the room dissolves into around it.
  const numbers = makeNumbers(highlights.map((h) => h.big), phone); numbers.root.rotation.y = -angleOf(slots.length - 1); scene.add(numbers.root, space.veil); space.u.uF.value.set(Math.sin(angleOf(slots.length - 1)), 0, -Math.cos(angleOf(slots.length - 1)));
  const drops = new InstancedMesh(new SphereGeometry(1, 16, 12), new MeshPhysicalMaterial({ roughness: 0.1, clearcoat: 1 }), 46), o = new Object3D(), col = new Color(), dp = [...Array(46)].map((_, i) => { drops.setColorAt(i, col.set(rnd() < 0.25 ? "#f3ddb8" : "#5a2810")); const a = rnd() * 6.28, r = 1.2 + rnd() * 3; return [Math.cos(a) * r, 2.6 + rnd() * 4.6, Math.sin(a) * r, 0.03 + rnd() ** 3 * 0.17, rnd() * 6]; }); scene.add(drops);
  const sky = new HemisphereLight("#ffc99a", "#3a1a2a", 1.1), key = new DirectionalLight("#ffd2a0", 1.8); key.position.set(1, 6, 1); scene.add(sky, key);

  let asked = false;
  return { scene, pics,
    /** Which highlight the bits spell, and how much of the room has given way to space. */
    spell(stage: number, k: number, back: boolean, t: number) { numbers.set(stage, k, t); space.u.uK.value = k; space.u.uBack.value = +back; space.veil.visible = k > 0.001; hall.visible = mirror.visible = k < 1; sky.color.lerpColors(WARM[0], COOL[0], k); sky.groundColor.lerpColors(WARM[1], COOL[1], k); key.color.lerpColors(WARM[2], COOL[2], k); },
    /** Textures are only fetched once someone starts scrolling towards the room. */
    load(ready: (t: Texture) => void, done?: () => void) { if (asked) return; asked = true; pics.forEach((p, i) => loader.load(urls[works[i]?.id ?? "artist"], (t) => { t.colorSpace = SRGBColorSpace; t.anisotropy = 8; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; ready(t); p.u.map.value = t; p.u.uShow.value = done ? 1 : 0.001; done?.(); })); },
    tick(t: number, dt: number, focus: number, hover: number) {
      pics.forEach((p, i) => { p.live += ((i === focus ? 1 : i === hover ? 0.45 : 0) - p.live) * Math.min(1, dt * 4); p.u.uLive.value = p.live; p.u.uAge.value += dt; if (p.u.uShow.value > 0) p.u.uShow.value = Math.min(1, p.u.uShow.value + dt * 1.5); });
      dp.forEach(([x, y, z, s, w], i) => { o.position.set(x, y + Math.sin(t * 0.4 + w) * 0.12, z); o.scale.setScalar(s * (phone ? 1.1 : 1)); o.updateMatrix(); drops.setMatrixAt(i, o.matrix); }); drops.instanceMatrix.needsUpdate = true;
    } };
}
const SIZES: Record<string, number> = { realfast: 1360 / 1040, neoscale: 1, intrax: 0.8, "neoscale-intern": 1, walmart: 1.48, optimum: 1.36, "walmart-intern": 1040 / 1240, shorts: 820 / 1400, clothverse: 1360 / 1040, chores: 1, garage: 1420 / 980, artist: 0.8 };
/** Room light, and the light out in space: sky, ground, key. */
const WARM = ["#ffc99a", "#3a1a2a", "#ffd2a0"].map((c) => new Color(c)), COOL = ["#a18cff", "#ff9350", "#dcd0ff"].map((c) => new Color(c));
const SHADOW = new ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec2 vU; void main(){ vec2 d=min(vU,1.-vU); float a=smoothstep(0.,.2,d.x)*smoothstep(0.,.2,d.y); gl_FragColor=vec4(.02,.004,.02,a*.6); }` });
