import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Scene, ShaderMaterial, ShadowMaterial, SRGBColorSpace, Vector2, Vector4, type Texture } from "three";
import { NOISE } from "../film/sky";

const TAIL = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`;

/** A slim moulding: distance out from the picture's edge, distance off the wall. */
const PROFILE = [[-0.004, 0.02], [-0.004, 0.046], [0.006, 0.052], [0.014, 0.046], [0.02, 0.05], [0.05, 0.078], [0.064, 0.082], [0.074, 0.076], [0.078, 0.06], [0.078, 0]];
export const RIM = 0.078;
/** The moulding, mitred round a picture of this size. */
export function moulding(w: number, h: number): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], sides = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const n = PROFILE.map((_, i) => { const a = PROFILE[Math.max(0, i - 1)], b = PROFILE[Math.min(PROFILE.length - 1, i + 1)], o = b[1] - a[1], z = -(b[0] - a[0]), l = Math.hypot(o, z) || 1; return [-o / l, -z / l]; });
  for (const [sx, sy] of sides) PROFILE.forEach(([o, z], i) => {
    const X = w / 2 + o, Y = h / 2 + o, at = pos.length / 3;
    // Two corners of this side, going clockwise.
    const a = sy ? [-X * sy, Y * sy] : [X * sx, Y * sx], b = sy ? [X * sy, Y * sy] : [X * sx, -Y * sx]; pos.push(...a, z, ...b, z); const [no, nz] = n[i]; for (let k = 0; k < 2; k++) nor.push(sx * no, sy * no, nz);
    if (i) idx.push(at - 2, at - 1, at, at - 1, at + 1, at);
  });
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); g.setIndex(idx); return g;
}

/** A picture hanging still: varnished, with the light falling on it from above. */
export const canvas = (map: Texture) => new ShaderMaterial({ uniforms: { map: { value: map }, uOn: { value: 1 } }, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D map; uniform float uOn; varying vec2 vU; void main(){ vec3 c=texture2D(map,vU).rgb; float l=.74+.30*smoothstep(-.1,1.05,vU.y)-.24*dot(vU-.5,vU-.5); vec2 e=min(vU,1.-vU); l*=.72+.28*smoothstep(0.,.022,e.x)*smoothstep(0.,.03,vec2(1.-vU.y).x); gl_FragColor=vec4(c*l*mix(vec3(.30,.30,.44),vec3(1.,.965,.92),uOn),1.);${TAIL}}` });
/** A living picture. `rim` is the shadow its frame throws on it; at 0 it is exactly the film behind it. */
export const living = (map: Texture) => new ShaderMaterial({ uniforms: { map: { value: map }, uRim: { value: 0 } }, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D map; uniform float uRim; varying vec2 vU; void main(){ vec3 c=texture2D(map,vU).rgb; float s=smoothstep(0.,.05,1.-vU.y)*(.6+.4*smoothstep(0.,.018,min(vU.x,1.-vU.x))); c*=mix(1.,.5+.5*s,uRim); gl_FragColor=vec4(c,1.);${TAIL}}` });

/** Small print beside a picture. */
export function label(title: string, line: string) {
  const c = document.createElement("canvas"), k = 3; c.width = 360 * k; c.height = 74 * k; const x = c.getContext("2d")!; x.scale(k, k); x.textBaseline = "alphabetic";
  x.font = "650 23px 'Hanken Grotesk Variable', sans-serif"; x.fillStyle = "#f3ecff"; x.fillText(title, 1, 26); x.font = "450 21px 'Hanken Grotesk Variable', sans-serif"; x.fillStyle = "#b7abdc"; x.fillText(line, 1, 56);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return new Mesh(new PlaneGeometry(1.5, 1.5 * (74 / 360)).translate(0.75, 0, 0), new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
}

export const STOPS = 7;
/** One long wall at z = 0, a polished floor, and a warm light over every stop. */
export function makeHall(env: Texture, phone: boolean) {
  const scene = new Scene(); scene.background = new Color("#06040f"); scene.environment = env; scene.environmentIntensity = 0.32;
  /** The wash over a whole stop, and the lamp over its picture: x, half width, height, strength. */
  const uP = { value: [...Array(STOPS)].map(() => new Vector4(0, 1, 2, 0)) }, uL = { value: [...Array(STOPS)].map(() => new Vector4(0, 1, 2, 0)) };
  const wall = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ uniforms: { uP, uL }, vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `uniform vec4 uP[${STOPS}],uL[${STOPS}]; varying vec3 vW; ${NOISE} void main(){
      // Each stop is washed from above: brightest just over the picture, spreading and fading on the way down.
      float I=0.,K=0.; for(int i=0;i<${STOPS};i++){ vec4 p=uP[i]; float up=vW.y-p.z, down=max(0.,p.z+.75-vW.y), x=(vW.x-p.x)/(p.y*(.80+.16*down)); float side=exp(-pow(abs(x),2.6)*1.5), y=up>.0?exp(-up*up*1.15):exp(-up*up*.26); I+=p.w*side*y; float k=(vW.x-uL[i].x)/(uL[i].y*(.62+.22*down)); K+=exp(-k*k*1.6)*(up>0.?exp(-up*up*3.2):exp(-up*up*.42)); }
      float pl=fbm(vW.xy*vec2(1.7,2.3)), fine=noise(vW.xy*52.); vec3 wall=vec3(.122,.105,.262)*(.92+.14*pl+.035*fine);
      vec3 light=vec3(.125,.135,.25)+vec3(1.,.775,.55)*I*.62+vec3(1.,.70,.42)*K*.72; vec3 c=wall*light; c*=mix(.55,1.,smoothstep(0.,.5,vW.y)); c*=mix(.1,1.,smoothstep(.003,.022,vW.y));
      gl_FragColor=vec4(c,1.);${TAIL}}` })); scene.add(wall);
  const shade = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ color: "#05020f", opacity: 0.55 })); shade.position.z = 0.002; shade.receiveShadow = true; scene.add(shade);

  // The floor mirrors the wall. Everything hangs flat on it, so the mirror image is the picture we already have, upside down
  // from the line where they meet, and stretched a little so a thin strip of floor still catches the paintings.
  const uF = { tWall: { value: null as Texture | null }, uRes: { value: new Vector2(1, 1) }, uBase: { value: 0 } };
  const floor = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ uniforms: { uP, ...uF }, vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `uniform sampler2D tWall; uniform vec4 uP[${STOPS}]; uniform vec2 uRes; uniform float uBase; varying vec3 vW; ${NOISE} void main(){
      vec2 t=gl_FragCoord.xy/uRes; float d=max(0.,uBase-t.y); t.y=uBase+d*2.1; float z=max(vW.z,0.), b=.0015+d*.075, turn=hash(gl_FragCoord.xy)*6.283; vec3 r=vec3(0.);
      for(int i=0;i<TAPS;i++){ float a=turn+float(i)*2.39996; r+=min(texture2D(tWall,t+vec2(cos(a),sin(a)*1.7)*sqrt((float(i)+.5)/float(TAPS))*b).rgb,vec3(1.1)); } r/=float(TAPS);
      float I=0.; for(int i=0;i<${STOPS};i++){ float x=(vW.x-uP[i].x)/(uP[i].y*1.15); I+=uP[i].w*exp(-x*x*1.5); }
      vec3 c=vec3(.010,.009,.026)+vec3(.034,.024,.028)*I*exp(-z*.55)+r*.40*exp(-d*7.5); c*=mix(.2,1.,smoothstep(0.,.05,z)); gl_FragColor=vec4(c,1.);${TAIL}}`, defines: { TAPS: phone ? 9 : 16 } })); floor.rotation.x = -Math.PI / 2; scene.add(floor);

  const gilt = new MeshStandardMaterial({ color: "#dca75c", metalness: 0.9, roughness: 0.38, envMapIntensity: 1.6, emissive: "#3a2408", emissiveIntensity: 0.35 });
  // Gold may shine, but never enough to set off the glow and fog the picture.
  gilt.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight = min(outgoingLight, vec3(.92, .70, .40)*.86);\n#include <opaque_fragment>"); };
  // The letters catch the same light as the wall: a little brighter towards the lamp.
  const ink = () => { const m = new MeshStandardMaterial({ roughness: 0.9 }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying float vUp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvUp = position.y;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vUp;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(.74,.70,.84), vec3(1.06,1.02,1.), smoothstep(-.1, 1.05, vUp));"); }; return m; };
  const key = new DirectionalLight("#ffdcb0", 2.5), sky = new HemisphereLight("#a99cff", "#2a1c3a", 0.95); scene.add(key, key.target, sky);
  key.castShadow = true; key.shadow.mapSize.setScalar(phone ? 1024 : 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.004; key.shadow.radius = 5;
  return {
    scene, gilt, ink, stops: uP.value, lamps: uL.value, floor, mirror: uF,
    /** Keep the wall, the floor and the light around the visitor. */
    follow(x: number, width: number, height: number) {
      const w = width + 6; wall.scale.set(w, height, 1); wall.position.set(x, height / 2, 0); shade.scale.copy(wall.scale); shade.position.set(x, height / 2, 0.002); floor.scale.set(w, 9, 1); floor.position.set(x, 0, 4.5);
      key.position.set(x - 0.9, 7.2, 4.4); key.target.position.set(x, 1.8, 0); const c = key.shadow.camera, s = width / 2 + 0.6; if (c.right !== s) { Object.assign(c, { left: -s, right: s, top: 3.4, bottom: -3.4, near: 1, far: 14 }); c.updateProjectionMatrix(); }
    },
  };
}

/** Where something soft rests on the floor. */
export const contact = (w: number, d: number) => { const m = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), new ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec2 vU; void main(){ float r=length(vU-.5)*2.; gl_FragColor=vec4(.004,.002,.012,.85*pow(smoothstep(1.,0.,r),1.4)); }` })); m.renderOrder = 1; return m; };
