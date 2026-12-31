import { type BufferGeometry, CanvasTexture, ExtrudeGeometry, Group, Mesh, type Object3D, Path, PlaneGeometry, Shape, ShaderMaterial, type Texture, Vector2 } from "three";
import { highlights } from "../../data/works";
import { cuts } from "./cuts";
import { clamp, curve, ease, mix, ramp, type Kit, type Take } from "./kit";
import { word } from "./letters";
import glyphs from "./glyphs.json";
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
  vertexShader: `varying vec3 vN,vW; varying vec2 vU; varying float vY; void main(){ vU=uv; vY=position.y; vN=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `varying vec3 vN,vW; varying vec2 vU; varying float vY; uniform float uShow,uTurn,uBig,uTall,uFace; ${AIR} void main(){
    vec3 n=normalize(vN), d=normalize(vW-cameraPosition), c; float s=sin(uTurn), o=cos(uTurn); vec3 f=vec3(n.x*o+n.z*s,n.y,n.z*o-n.x*s); float up=clamp((vW.y-(${TOP.toFixed(2)}))/uTall,0.,1.), x=vW.x*o+vW.z*s;
    ${paint}
    // The feet are lost in cloud, unevenly, with a few wisps drifting higher up.
    float heap=textureLod(uN,vec2(x*.0135+uT*.0009,.17),1.).r*.62+textureLod(uN,vec2(x*.047,.63),1.).r*.26+textureLod(uN,vec2(x*.13,vW.y*.09+.4),0.).r*.12, high=vW.y-(${TOP.toFixed(2)}), m=1.-smoothstep(.12,.12+uBig*(.8+4.4*max(0.,heap-.36)),high);
    c=mix(c,haze(d),.03+.07*(1.-up)); gl_FragColor=vec4(c,(1.-m)*uShow); if(gl_FragColor.a<.004) discard;${TAIL}}` });
/** Lit from behind: a bright edge where the light comes over it, a face that falls into shade, a cool bounce from the clouds. */
const STONE = `up=clamp(vY,0.,1.); float toSun=smoothstep(.40,.62,uDawn); vec3 lm=vec3(dot(MOON.xz,vec2(o,s))-.42,.80,.18), ls=vec3(dot(SUN.xz,vec2(o,s)),.42,.20); float side=1.-smoothstep(.86,1.,f.z), over=pow(max(0.,dot(f,normalize(mix(lm,ls,toSun)))),1.6)*side, along=clamp(x/uTall*.42+.5,0.,1.);
    vec3 head=hour(vec3(.066,.046,.235),vec3(.070,.036,.190),mix(vec3(.150,.042,.150),vec3(.460,.145,.130),along)), foot=hour(vec3(.019,.013,.088),vec3(.022,.012,.085),mix(vec3(.052,.014,.078),vec3(.190,.046,.085),along));
    c=mix(foot,head,smoothstep(.02,.98,up)); c*=mix(1.,.55,side*(1.-max(0.,f.y))); c+=hour(vec3(.045,.038,.100),vec3(.055,.030,.070),vec3(.12,.05,.04))*smoothstep(.16,.0,abs(fract((x+vW.y*.55)/(uTall*3.4)+.18)-.5))*(1.-side);
    // Once the moon is behind us it falls on the faces, and later the first sun does.
    c=mix(c,hour(vec3(.60,.55,1.02),vec3(.86,.66,1.02),vec3(1.12,.80,.66))*mix(.34,1.,smoothstep(-.05,.85,up)),uFace*(1.-side*.86));
    c+=hour(vec3(1.75,1.62,2.30),vec3(2.00,1.10,1.40),vec3(1.85,.74,.17))*over; c+=hour(vec3(.13,.10,.36),vec3(.17,.08,.28),vec3(.26,.09,.12))*exp(-(vW.y-(${TOP.toFixed(2)}))/uTall*6.);`;
const GILT = `float band=smoothstep(.25,.95,.5+.5*reflect(d,n).y), lit=.5+.5*dot(f,normalize(vec3(.62,.62,.20))), sun=max(0.,dot(f,normalize(vec3(.78,.22,.58)))), glint=smoothstep(0.,1.,vY/14.); c=mix(vec3(.045,.011,.022),vec3(.50,.170,.026),smoothstep(.38,.98,lit)); c+=vec3(1.0,.50,.14)*(pow(lit,14.)*.40+band*.03); c+=vec3(2.7,1.58,.60)*pow(sun,11.)*(.22+1.3*glint*glint)*uShow*uShow;`;

/** A low drift of cloud in front of a word's feet. */
const DRIFT = (uniforms: Record<string, { value: unknown }>) => new ShaderMaterial({ uniforms: { ...uNight, ...uniforms }, transparent: true, depthWrite: false,
  vertexShader: `varying vec3 vW; varying vec2 vP; uniform float uWide; void main(){ vP=vec2((uv.x-.5)*uWide*1.9,uv.y*6.); vec4 w=modelMatrix*vec4(vP.x,vP.y,0.,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `varying vec3 vW; varying vec2 vP; uniform float uShow,uBig,uWide,uSeed; ${AIR} void main(){
    vec3 d=normalize(vW-cameraPosition); float x=vP.x+uSeed*37., y=vP.y-.3, t=uT*.0011, end=1.-smoothstep(.40,.93,abs(vP.x)/uWide);
    float big=textureLod(uN,vec2(x*.0165+t,.21+uSeed*.13),1.).r, mid=textureLod(uN,vec2(x*.031+t*1.6,.66),1.).r, puff=textureLod(uN,vec2(x*.034+t*2.,y*.052+.3),1.).r, lift=textureLod(uN,vec2(x*.034+t*2.,y*.052+.345),1.5).r, H=(smoothstep(.36,.80,big)*3.3+mid*1.3-1.35)*uBig, in1=H-y+(puff-.55)*2.4*uBig;
    float a=smoothstep(0.,1.9*uBig,in1)*smoothstep(-.2,1.1*uBig,y)*.90*end; if(a<.004) discard;
    // Light from behind leaks through the thin tops.
    vec3 c=haze(d)*(.84+1.5*(puff-lift))+hour(vec3(.24,.21,.50),vec3(.36,.18,.28),vec3(.48,.23,.11))*(1.-smoothstep(0.,2.2*uBig,in1)); gl_FragColor=vec4(c,a*uShow);${TAIL}}` });
/** The word as a flat shape, for its shadow. One unit up is the height of a capital. */
function stencil(text: string, width: number) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 256; const x = c.getContext("2d")!, set = glyphs as Record<string, { w: number; d: string }>; x.fillStyle = "#000"; x.fillRect(0, 0, 1024, 256); x.fillStyle = "#fff";
  const cap = 1 / 686; x.setTransform((1024 / (width * 1.2)) * cap, 0, 0, (-256 / 1.6) * cap, 512, 256 * (1 - 0.3 / 1.6)); let at = -width / cap / 2 - 12; for (const l of text) { x.save(); x.translate(at, 0); x.fill(new Path2D(set[l].d)); x.restore(); at += set[l].w; }
  const t = new CanvasTexture(c); t.anisotropy = 4; return t;
}

export default function make(kit: Kit): Take {
  const cut = cuts.night, world = kit.world, { dome, sheet } = makeAir(kit.phone); world.remove(world.children[0]); world.add(sheet, dome);

  const stand = (m: Mesh | Group, bearing: number, turn = 0) => { const a = bearing * DEG; m.position.set(Math.sin(a) * FAR, TOP - 0.6, -Math.cos(a) * FAR); m.rotation.y = -a + turn; world.add(m); return m; };
  const words = highlights.map((h, i) => {
    const { geometry, width } = word(h.big, { depth: 0.36, bevel: 0.026, round: 4 }), turn = -0.2, u = { uShow: { value: 0 }, uTurn: { value: BEARING[i] * DEG - turn }, uBig: { value: 1 }, uTall: { value: 10 }, uWide: { value: 10 }, uSeed: { value: i + 1 }, uFace: { value: i ? 0.92 : 0 } }, m = new Mesh<BufferGeometry, ShaderMaterial>(geometry, solid(STONE, u));
    seal(m); stand(m, BEARING[i], turn);
    const lap = new Mesh(new PlaneGeometry(1, 1), DRIFT(u)), a = m.rotation.y; lap.position.set(m.position.x + Math.sin(a) * 4.6, TOP, m.position.z + Math.cos(a) * 4.6); lap.rotation.y = a; lap.renderOrder = -0.5; lap.frustumCulled = false; world.add(lap);
    return { m, lap, width, u, shape: stencil(h.big, width) };
  });
  // The portrait, in a frame made for a giant.
  const face = new Group(), uMe = { uShow: { value: 0 }, uTurn: { value: ME * DEG }, uBig: { value: 1 }, uTall: { value: 15 } }, H = 14.6, W = H * 0.8, gilt = solid(GILT, uMe), map = { value: kit.picture(kit.art.artist) as Texture };
  const pic = new Mesh(new PlaneGeometry(W, H), solid(`c=pow(texture2D(map,vU).rgb,vec3(1.0))*mix(.80,1.06,vU.y);`, { ...uMe, map })); (pic.material as ShaderMaterial).fragmentShader = `uniform sampler2D map; ${(pic.material as ShaderMaterial).fragmentShader}`; pic.position.set(0, H / 2, 0.35); face.add(pic);
  const rect = (w: number, h: number) => [new Vector2(-w / 2, H / 2 - h / 2), new Vector2(w / 2, H / 2 - h / 2), new Vector2(w / 2, H / 2 + h / 2), new Vector2(-w / 2, H / 2 + h / 2)];
  // Two mouldings, one inside the other.
  for (const [out, inn, z, deep, bev] of [[2.5, 0.75, -0.5, 0.5, 0.62], [0.8, -0.12, 0, 0.2, 0.26]]) { const o = new Shape(rect(W + out - bev * 2, H + out - bev * 2)); o.holes.push(new Path(rect(W + inn + bev * 2 - 0.75, H + inn + bev * 2 - 0.75))); const m = new Mesh(new ExtrudeGeometry(o, { depth: deep, bevelSize: bev, bevelThickness: bev, bevelSegments: 8, curveSegments: 1 }), gilt); m.position.z = z; face.add(m); }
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
      // While she's drinking her coffee, the moon comes up behind the house.
      const rise = ramp(t, 1.2, 2.7), az = mix(-26.57, -11.4, rise) * DEG, el = mix(15.02, 9.7, rise) * DEG; uNight.uMoon.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el), mix(0.174, 0.19, rise));
      let most = 0;
      words.forEach(({ m, lap, width, u, shape }, i) => {
        const off = Math.abs(v[3] - BEARING[i]), k = Math.min(tall ? 8.6 : [11.2, 13.6, 11.6, 16][i], (wide * (tall ? 0.84 : 0.68)) / width), show = i ? 1 - ease(off, 9, 24) : ramp(t, 3.3, 4.7) * (1 - ease(v[3] - BEARING[0], 9, 24)), foot = TOP + Math.min(1, k / 9) * 0.55 - k * 0.1 + /* On a phone the longest one is small, so it stands higher to stay readable. */ (tall && !i ? 1.35 : 0);
        m.scale.setScalar(k); u.uShow.value = ease(show, 0, 0.14); u.uBig.value = Math.min(1, k / 9); u.uTall.value = k; u.uWide.value = k * width; /* They rise out of the clouds, and sink back into them. */ const at = foot - (1 - show) * k * 1.04; m.position.y = at; m.visible = lap.visible = show > 0.004;
        if (show > most && i < 2) { most = show; const r = m.rotation.y; uNight.uText.value = shape; uNight.uPlace.value.set(m.position.x, m.position.z, Math.cos(r), -Math.sin(r)); uNight.uCast.value.set(k * width, k, at, 0.96 * ease(show, 0.1, 0.75)); }
      });
      if (!most) uNight.uCast.value.w = 0;
      // Her portrait never sinks: it is standing there when the camera arrives, and stays behind when it leaves.
      const met = ease(v[3], 110.5, 113) * (1 - ease(v[3], 186, 191)); uMe.uShow.value = met; face.visible = met > 0.004; face.scale.setScalar(tall ? 0.86 : 1.12);
      kit.show(world, 0.26);
    },
  };
}
