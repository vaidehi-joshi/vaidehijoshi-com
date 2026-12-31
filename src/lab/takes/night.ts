import { type BufferGeometry, ExtrudeGeometry, Group, Mesh, type Object3D, Path, PlaneGeometry, Shape, ShaderMaterial, type Texture, Vector2 } from "three";
import { highlights } from "../../data/works";
import { cuts } from "./cuts";
import { clamp, curve, ease, mix, ramp, type Kit, type Take } from "./kit";
import { word } from "./letters";
import { AIR, makeAir, TAIL, TOP, uNight } from "./night-sky";

/**
 * One night: a single shot without a cut. Out of the window, over the roof, round the horizon from the
 * moon to the sun with the numbers standing in the clouds, and backwards home through the window.
 */
const DEG = Math.PI / 180, FAR = 58;
/** Drawn just before the real thing, so a word that is half faded doesn't show its own insides. */
const VEIL = new ShaderMaterial({ transparent: true, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2, vertexShader: `void main(){ vec4 w=modelMatrix*vec4(position,1.); gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `void main(){ gl_FragColor=vec4(0.); }` });
const seal = (o: Object3D) => { const all: Mesh[] = []; o.traverse((m) => { if (m instanceof Mesh) all.push(m); }); for (const m of all) { const v = new Mesh(m.geometry, VEIL); v.renderOrder = -2; m.renderOrder = -1; m.add(v); } };
/** Compass bearings: 0 is over the roof towards the moon, 180 is out of the window towards the sun. */
const BEARING = [-8, 31, 70, 109], ME = 151;

const solid = (paint: string, uniforms: Record<string, { value: unknown }>) => new ShaderMaterial({ uniforms: { ...uNight, ...uniforms }, transparent: true,
  vertexShader: `varying vec3 vN,vW; varying vec2 vU; void main(){ vU=uv; vN=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `varying vec3 vN,vW; varying vec2 vU; uniform float uShow,uTurn,uBig; ${AIR} void main(){
    vec3 n=normalize(vN), d=normalize(vW-cameraPosition), c; float s=sin(uTurn), o=cos(uTurn); vec3 f=vec3(n.x*o+n.z*s,n.y,n.z*o-n.x*s); float up=clamp((vW.y-(${TOP.toFixed(2)}))/9.,0.,1.);
    ${paint}
    // The feet are lost in cloud, and what is far away dissolves into the sky behind it.
    float x=vW.x*o+vW.z*s, heap=textureLod(uN,vec2(x*.0135+uT*.0009,.17),1.).r*.62+textureLod(uN,vec2(x*.047,.63),1.).r*.26+textureLod(uN,vec2(x*.13,vW.y*.09+.4),0.).r*.12, m=smoothstep(-.75*uBig,1.05*uBig,(${TOP.toFixed(2)})+(heap-.42)*5.0*uBig-vW.y);
    c=mix(c,haze(d),.05+.09*(1.-up)); gl_FragColor=vec4(c,(1.-m)*uShow); if(gl_FragColor.a<.004) discard;${TAIL}}` });
const STONE = `float key=max(0.,dot(f,normalize(vec3(-.42,.62,.66)))), top=max(0.,f.y), edge=max(0.,-f.x)*(1.-abs(f.z)), warm=max(0.,f.x);
    vec3 light=hour(vec3(.80,.74,1.04),vec3(1.0,.86,1.02),mix(vec3(1.06,.74,.70),vec3(1.30,.92,.62),clamp(vW.y*.09+.35,0.,1.))), dark=hour(vec3(.085,.060,.260),vec3(.200,.130,.380),vec3(.420,.170,.270));
    c=mix(dark,light,clamp(key*1.18+.02,0.,1.)*mix(.62,1.06,up)); c+=light*top*.22+hour(vec3(.30,.26,.60),vec3(.35,.2,.4),vec3(0.))*edge*.5+hour(vec3(0.),vec3(.25,.08,.06),vec3(.75,.34,.10))*warm*1.0;`;
const GILT = `vec3 r=reflect(d,n); float g=.5+.5*r.y, band=smoothstep(.25,.95,g)*.75+pow(max(0.,dot(r,normalize(SUN+vec3(0.,.35,0.)))),6.)*.9; float lit=.5+.5*dot(f,normalize(vec3(.55,.70,.25))); c=mix(vec3(.105,.030,.032),vec3(.62,.255,.060),smoothstep(.25,.95,lit)); c+=vec3(1.25,.78,.34)*(pow(lit,14.)*.75+band*.07);`;

export default function make(kit: Kit): Take {
  const cut = cuts.night, world = kit.world, { dome, sheet } = makeAir(kit.phone); world.remove(world.children[0]); world.add(sheet, dome);

  const stand = (m: Mesh | Group, bearing: number, turn = 0) => { const a = bearing * DEG; m.position.set(Math.sin(a) * FAR, TOP - 0.6, -Math.cos(a) * FAR); m.rotation.y = -a + turn; world.add(m); return m; };
  const words = highlights.map((h, i) => {
    const { geometry, width } = word(h.big, { depth: 0.36, bevel: 0.016, round: 3 }), turn = -0.2, u = { uShow: { value: 0 }, uTurn: { value: BEARING[i] * DEG - turn }, uBig: { value: 1 } }, m = new Mesh<BufferGeometry, ShaderMaterial>(geometry, solid(STONE, u));
    seal(m); stand(m, BEARING[i], turn); return { m, width, u };
  });
  // The portrait, in a frame made for a giant.
  const face = new Group(), uMe = { uShow: { value: 0 }, uTurn: { value: ME * DEG }, uBig: { value: 1 } }, H = 14.6, W = H * 0.8, gilt = solid(GILT, uMe), map = { value: kit.picture(kit.art.artist) as Texture };
  const pic = new Mesh(new PlaneGeometry(W, H), solid(`c=pow(texture2D(map,vU).rgb,vec3(1.0))*mix(.80,1.06,vU.y);`, { ...uMe, map })); (pic.material as ShaderMaterial).fragmentShader = `uniform sampler2D map; ${(pic.material as ShaderMaterial).fragmentShader}`; pic.position.set(0, H / 2, 0.35); face.add(pic);
  const rect = (w: number, h: number) => [new Vector2(-w / 2, H / 2 - h / 2), new Vector2(w / 2, H / 2 - h / 2), new Vector2(w / 2, H / 2 + h / 2), new Vector2(-w / 2, H / 2 + h / 2)];
  // Two mouldings, one inside the other.
  for (const [out, inn, z, deep, bev] of [[2.5, 0.75, -0.5, 0.5, 0.62], [0.8, -0.12, 0.1, 0.2, 0.26]]) { const o = new Shape(rect(W + out - bev * 2, H + out - bev * 2)); o.holes.push(new Path(rect(W + inn + bev * 2 - 0.75, H + inn + bev * 2 - 0.75))); const m = new Mesh(new ExtrudeGeometry(o, { depth: deep, bevelSize: bev, bevelThickness: bev, bevelSegments: 8, curveSegments: 1 }), gilt); m.position.z = z; face.add(m); }
  seal(face); stand(face, ME); face.position.y = TOP + 1.1;

  // [time, x, y, z, bearing, pitch, lens]. Bearings only ever grow, so the pan never turns back.
  const [a, b, c, e] = cut.facts, [m0, m1] = cut.me, /** The camera is home a little before the last words come in. */ END = cut.end - 0.4;
  const line = (tall: boolean) => { const n = tall ? 1.6 : 0; return curve([
    [0, 0.95, 1.5, 4.0, -11.67, -1.22, 30], [1.0, 0.56, 1.46, 2.45, -10.24, -2.0, 30], [1.95, 0.2, 1.41, 0.85, -7.35, -5.1, 31], [2.55, 0.17, 1.42, 0.92, -7.3, -4.6, 31.5],
    [3.35, 0.42, 2.25, 2.9, -8.2, -6.5, 35], [4.15, 0.62, 4.9, 4.3, -8.6, -7.0, 39], [a - 0.35, 0.5, 6.7, 2.6, -8 - n, tall ? 1.5 : 1.0, 41], [a + 0.45, 0.45, 6.9, 1.7, -4 - n, tall ? 1.5 : 1.0, 41],
    [b - 0.45, 0.4, 6.9, 1.2, 29 - n, tall ? 1.5 : 1.0, 41], [b + 0.45, 0.4, 6.9, 1.0, 33.5 - n, tall ? 1.5 : 1.0, 41], [c - 0.45, 0.4, 6.9, 0.9, 68 - n, tall ? 1.5 : 1.0, 41], [c + 0.45, 0.4, 6.9, 0.9, 72.5 - n, tall ? 1.5 : 1.0, 41], [e - 0.45, 0.4, 6.9, 1.0, 107 - n, tall ? 1.5 : 1.0, 41], [e + 0.45, 0.4, 6.9, 1.1, 111.5 - n, tall ? 1.5 : 1.0, 41],
    [m0, 0.38, 6.8, 1.4, tall ? 150 : 137.5, tall ? -8 : 1.6, tall ? 44 : 40], [m1, 0.36, 6.4, 1.9, tall ? 151.5 : 140, tall ? -8 : 1.6, tall ? 44 : 40],
    [m1 + 0.8, 0.24, 3.9, 2.7, 161, 0.4, 39], [m1 + 1.35, 0.13, 2.08, 1.85, 177, -1.0, 38.5], [m1 + 1.85, 0.08, 1.745, 0.6, 183, -2.2, 38], [m1 + 2.55, 0.16, 1.725, -0.7, 187.5, -3.2, 38], [END + 0.1, 0.5, 1.5, -2.12, 194.29, -3.14, 38],
  ]); };
  const ways = [line(false), line(true)];
  const dawn = curve([[a + 0.5, 0], [b, 0.2], [c, 0.47], [e, 0.76], [m0, 1]]);

  return {
    scenes: [world],
    draw(t) {
      const { tall, w, h } = kit.size, v = ways[+tall](t), yaw = v[3] * DEG, pitch = v[4] * DEG, inside = t > m1 + 0.4;
      // How far away the thing we're looking at is: her, then the horizon, then her again.
      const reach = mix(mix(4.7, 1.55, clamp(t / 1.95)), 40, ramp(t, 2.8, 4.6)), far = inside ? mix(40, 2.19, ramp(t, m1 + 0.9, END - 0.2)) : reach;
      const aim = [v[0], v[1], v[2], v[0] + Math.sin(yaw) * Math.cos(pitch) * far, v[1] + Math.sin(pitch) * far, v[2] - Math.cos(yaw) * Math.cos(pitch) * far, v[5]];
      if (t < 3.4) kit.open(t, aim); else if (inside) kit.close(aim, ramp(t, END - 1.0, END + 0.1));
      else { kit.light(t < a ? 0 : dawn(t)[0]); if (tall) aim[6] += 10; kit.aim(aim, { near: 0.05, sway: mix(0.04, 0.5, ease(t, 3.4, 4.6)) * (1 - ease(t, m1, m1 + 0.4)) }); }
      const wide = 2 * FAR * Math.tan(((tall ? 51 : 41) / 2) * DEG) * (w / h);
      words.forEach(({ m, width, u }, i) => {
        const off = Math.abs(v[3] - BEARING[i]), k = Math.min(tall ? 8 : 11.2, (wide * (tall ? 0.84 : 0.68)) / width); m.scale.setScalar(k); u.uBig.value = Math.min(1, k / 9);
        u.uShow.value = (i ? 1 - ease(off, 10, 21) : ramp(t, 3.3, 4.7) * (1 - ease(v[3] - BEARING[0], 10, 21))); m.visible = u.uShow.value > 0.004; m.position.y = TOP + u.uBig.value - k * 0.125 - (1 - u.uShow.value) * 1.6;
      });
      uMe.uShow.value = ease(t, m0 - 1.15, m0 - 0.35) * (1 - ease(t, m1 + 0.1, m1 + 0.75)); face.visible = uMe.uShow.value > 0.004; face.scale.setScalar(tall ? 0.86 : 1.12);
      kit.show(world, 0.26);
    },
  };
}
