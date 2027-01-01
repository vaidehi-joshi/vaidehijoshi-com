import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Scene, ShaderMaterial, ShadowMaterial, SRGBColorSpace, Vector2, Vector4, type Texture } from "three";
import { NOISE } from "../film/sky";

const TAIL = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`;

/** A slim moulding: distance out from the picture's edge, distance off the wall. */
const PROFILE = [[-0.004, 0.02], [-0.004, 0.046], [0.006, 0.052], [0.014, 0.046], [0.02, 0.05], [0.05, 0.078], [0.064, 0.082], [0.074, 0.076], [0.078, 0.06], [0.078, 0]];
export const RIM = 0.078;
/** A flat black strip, as opticians like them; and a box deep enough to hold something. */
export const STRIP = [[-0.004, 0.012], [-0.004, 0.05], [0.002, 0.056], [0.05, 0.056], [0.056, 0.05], [0.056, 0]], BOX = [[0, 0.01], [0, 0.15], [0.008, 0.158], [0.062, 0.158], [0.074, 0.146], [0.078, 0.12], [0.078, 0]];
/** The moulding, mitred round a picture of this size. */
export function moulding(w: number, h: number, profile = PROFILE, k = 1): BufferGeometry {
  const PROFILE = profile.map(([o, z]) => [o * k, z * (1 + (k - 1) * 0.5)]), pos: number[] = [], nor: number[] = [], idx: number[] = [], sides = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const n = PROFILE.map((_, i) => { const a = PROFILE[Math.max(0, i - 1)], b = PROFILE[Math.min(PROFILE.length - 1, i + 1)], o = b[1] - a[1], z = -(b[0] - a[0]), l = Math.hypot(o, z) || 1; return [-o / l, -z / l]; });
  for (const [sx, sy] of sides) PROFILE.forEach(([o, z], i) => {
    const X = w / 2 + o, Y = h / 2 + o, at = pos.length / 3;
    // Two corners of this side, going clockwise.
    const a = sy ? [-X * sy, Y * sy] : [X * sx, Y * sx], b = sy ? [X * sy, Y * sy] : [X * sx, -Y * sx]; pos.push(...a, z, ...b, z); const [no, nz] = n[i]; for (let k = 0; k < 2; k++) nor.push(sx * no, sy * no, nz);
    if (i) idx.push(at - 2, at - 1, at, at - 1, at + 1, at);
  });
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); g.setIndex(idx); return g;
}

/** Small type on a picture goes soft when it is scaled down. Read a sharper size of it, and give the edges back. */
export const CRISP = `vec3 crisp(sampler2D m, vec2 p){ vec3 c=texture2D(m,p,-.85).rgb; return clamp(c+(c-texture2D(m,p,1.).rgb)*.38,0.,1.); }`;
/** A picture hanging still: varnished, with the light falling on it from above. `print`: it has words on it. */
export const canvas = (map: Texture, print = false) => new ShaderMaterial({ uniforms: { map: { value: map }, uOn: { value: 1 } }, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D map; uniform float uOn; varying vec2 vU; ${print ? CRISP : ""} void main(){ vec3 c=${print ? "crisp(map,vU)" : "texture2D(map,vU).rgb"}; float l=.74+.30*smoothstep(-.1,1.05,vU.y)-.24*dot(vU-.5,vU-.5); vec2 e=min(vU,1.-vU); l*=.72+.28*smoothstep(0.,.022,e.x)*smoothstep(0.,.03,vec2(1.-vU.y).x); gl_FragColor=vec4(c*l*mix(vec3(.30,.30,.44),vec3(1.,.965,.92),uOn),1.);${TAIL}}` });
/** A living picture. `rim` is the shadow its frame throws on it; at 0 it is exactly the film behind it. */
export const living = (map: Texture) => new ShaderMaterial({ uniforms: { map: { value: map }, uRim: { value: 0 } }, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D map; uniform float uRim; varying vec2 vU; void main(){ vec3 c=texture2D(map,vU).rgb; float s=smoothstep(0.,.05,1.-vU.y)*(.6+.4*smoothstep(0.,.018,min(vU.x,1.-vU.x))); c*=mix(1.,.5+.5*s,uRim); gl_FragColor=vec4(c,1.);${TAIL}}` });

/** Small print beside a picture. */
export function label(title: string, line: string) {
  const c = document.createElement("canvas"), k = 3; c.width = 360 * k; c.height = 74 * k; const x = c.getContext("2d")!; x.scale(k, k); x.textBaseline = "alphabetic";
  x.font = "650 23px 'Hanken Grotesk Variable', sans-serif"; x.fillStyle = "#cfc5ea"; x.fillText(title, 1, 26); x.font = "450 21px 'Hanken Grotesk Variable', sans-serif"; x.fillStyle = "#9087b8"; x.fillText(line, 1, 56);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return new Mesh(new PlaneGeometry(1.27, 1.27 * (74 / 360)).translate(0.635, 0, 0), new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
}

/** Seven pictures, a second lamp for the words beside four of them, and three more for the wall about her. */
export const STOPS = 7, LAMPS = 14;
/** A spotlight on a track in the ceiling, aimed at (x, y) on the wall: x, half the width it has to cover, y, how far up it is turned. */
const SPOT = `float spot(vec4 l, vec3 p){ vec3 v=vec3((p.x-l.x)*.95/l.y, p.y-l.z-3., p.z-2.3); float d2=dot(v,v), c=dot(v,vec3(0.,-.7936,-.6085))*inversesqrt(d2); return l.w*smoothstep(.900,.985,c)*(14.3/d2); }`;

/** Letters cut from something solid and painted warm white. They stand off the wall, lit by their own lamp. */
export const ink = () => new ShaderMaterial({ uniforms: { uLamp: { value: new Vector4(0, 1, 2, 1) } }, vertexShader: `varying vec3 vW,vN; void main(){ vN=normalize(mat3(modelMatrix)*normal); vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
  fragmentShader: `uniform vec4 uLamp; varying vec3 vW,vN; ${SPOT} void main(){ vec3 n=normalize(vN), l=normalize(vec3((uLamp.x-vW.x)*.35, uLamp.z+3.-vW.y, 2.3-vW.z)); float e=pow(spot(uLamp,vW),.72), k=max(0.,dot(n,l)); vec3 c=vec3(1.,.955,.895)*(vec3(.135,.125,.20)+vec3(1.,.93,.82)*e*k*1.62); c+=vec3(1.,.92,.80)*pow(k,14.)*e*.55; gl_FragColor=vec4(c,1.);${TAIL}}` });

/** One long wall at z = 0, a polished stone floor, and spotlights. */
export function makeHall(env: Texture, phone: boolean) {
  const scene = new Scene(); scene.background = new Color("#06040f"); scene.environment = env; scene.environmentIntensity = 0.32;
  const uL = { value: [...Array(LAMPS)].map(() => new Vector4(0, 1, 2, 0)) }, /** The sunrise lights the room by itself: x, half width, y, strength; and half its height. */ uSun = { value: new Vector4(0, 1, 2, 0) }, uTall = { value: 1 };
  const wall = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ uniforms: { uL, uSun, uTall }, vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `uniform vec4 uL[${LAMPS}],uSun; uniform float uTall; varying vec3 vW; ${NOISE}${SPOT}
      // Hand-trowelled plaster: broad strokes and a fine grain, seen only where light rakes across them.
      float skin(vec2 p){ vec2 q=p+.05*vec2(noise(p*3.),noise(p*3.+9.)); return fbm(q*vec2(3.1,8.5))*.75+noise(p*31.)*.16+noise(p*67.)*.09; }
      void main(){ float I=0.; for(int i=0;i<${LAMPS};i++) I+=spot(uL[i],vW)*(2.3/3.78);
      float h=skin(vW.xy), relief=(h-skin(vW.xy+vec2(.004,.016)))*.62; vec3 wall=vec3(.076,.080,.262)*(.93+.14*h);
      vec2 o=max(abs(vW.xy-uSun.xz)-vec2(uSun.y,uTall),0.); float far=length(o), sun=uSun.w*(exp(-far*3.4)*2.3+exp(-far*.95)*1.25);
      vec3 light=vec3(.078,.084,.165)+vec3(1.,.835,.640)*I*1.22*(1.+relief); vec3 c=wall*light+vec3(.128,.054,.030)*sun*(1.+relief)*(.93+.14*h); c*=mix(.62,1.,smoothstep(0.,.55,vW.y));
      gl_FragColor=vec4(c,1.);${TAIL}}` })); scene.add(wall);
  const shade = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ color: "#04020c", opacity: 0.6 })); shade.receiveShadow = true; scene.add(shade);

  // The floor mirrors the wall. Everything hangs flat on it, so the mirror image is the picture we already have, upside down
  // from the line where they meet, and stretched a little so a thin strip of floor still catches the paintings.
  // Ellie lies in front of the wall, so she gets a mirror image of her own, folded under her paws.
  const uF = { tWall: { value: null as Texture | null }, tDog: { value: null as Texture | null }, uDog: { value: 0 }, uPaws: { value: 0 }, uRes: { value: new Vector2(1, 1) }, uBase: { value: 0 } };
  const floor = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ uniforms: { uL, uSun, ...uF }, vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `uniform sampler2D tWall,tDog; uniform vec4 uL[${LAMPS}],uSun; uniform vec2 uRes; uniform float uBase,uDog,uPaws; varying vec3 vW; ${NOISE} void main(){
      vec2 s=gl_FragCoord.xy/uRes, t=s; float d=max(0.,uBase-s.y), stone=fbm(vW.xz*vec2(2.2,3.4)), wave=(noise(vW.xz*vec2(5.,2.))-.5)*.006*smoothstep(0.,.05,d); t.y=uBase+d*2.35; t.x+=wave; float z=max(vW.z,0.), b=.003+d*.13, turn=hash(gl_FragCoord.xy)*6.283; vec3 r=vec3(0.); vec4 g=vec4(0.);
      for(int i=0;i<TAPS;i++){ float a=turn+float(i)*2.39996, q=sqrt((float(i)+.5)/float(TAPS)); vec2 e=vec2(cos(a)*.8,sin(a)*2.1)*q; r+=min(texture2D(tWall,t+e*b).rgb,vec3(1.5)); if(uDog>0.) g+=texture2D(tDog,vec2(s.x,2.*uPaws-s.y)+e*(.0012+max(0.,uPaws-s.y)*.07)); } r/=float(TAPS); g/=float(TAPS);
      float I=0.; for(int i=0;i<${LAMPS};i++){ float x=(vW.x-uL[i].x)/(uL[i].y+.75); I+=uL[i].w*exp(-x*x*1.6); } float x=(vW.x-uSun.x)/(uSun.y+.5), sun=uSun.w*exp(-x*x*1.1)*exp(-z*.16);
      vec3 c=(vec3(.0085,.008,.022)+vec3(.024,.021,.031)*I*exp(-z*.4)+vec3(.34,.135,.055)*sun)*(.72+.56*stone)+r*mix(.50,1.05,uSun.w)*(.86+.28*stone)*exp(-d*3.2);
      float under=uDog*smoothstep(uPaws+.004,uPaws-.004,s.y); c=mix(c,c*.4+g.rgb*.85*exp(-(uPaws-s.y)*7.),clamp(g.a*1.15,0.,1.)*under*.92); gl_FragColor=vec4(c,1.);${TAIL}}`, defines: { TAPS: phone ? 10 : 20 } })); floor.rotation.x = -Math.PI / 2; scene.add(floor);

  const gilt = new MeshStandardMaterial({ color: "#dca75c", metalness: 0.9, roughness: 0.38, envMapIntensity: 1.6, emissive: "#3a2408", emissiveIntensity: 0.35 });
  // Gold may shine, but never enough to set off the glow and fog the picture.
  gilt.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight = min(outgoingLight, vec3(.92, .70, .40)*.86);\n#include <opaque_fragment>"); };
  const key = new DirectionalLight("#ffdcb0", 2.5), sky = new HemisphereLight("#a99cff", "#2a1c3a", 0.95); scene.add(key, key.target, sky); key.layers.enable(1); sky.layers.enable(1);
  key.castShadow = true; key.shadow.mapSize.setScalar(phone ? 1024 : 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.004; key.shadow.radius = 7;
  return {
    scene, gilt, lamps: uL.value, sun: uSun.value, tall: uTall, floor, mirror: uF,
    /** Keep the wall, the floor and the light around the visitor. */
    follow(x: number, width: number, height: number) {
      const w = width + 6; wall.scale.set(w, height, 1); wall.position.set(x, height / 2, 0); shade.scale.copy(wall.scale); shade.position.set(x, height / 2, 0.002); floor.scale.set(w, 9, 1); floor.position.set(x, 0, 4.5);
      key.position.set(x - 0.45, 7.6, 3.9); key.target.position.set(x, 1.8, 0); const c = key.shadow.camera, s = width / 2 + 0.6; if (c.right !== s) { Object.assign(c, { left: -s, right: s, top: 3.4, bottom: -3.4, near: 1, far: 14 }); c.updateProjectionMatrix(); }
    },
  };
}

/** Where something soft rests on the floor. */
export const contact = (w: number, d: number) => { const m = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), new ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec2 vU; void main(){ float r=length(vU-.5)*2.; gl_FragColor=vec4(.004,.002,.012,.85*pow(smoothstep(1.,0.,r),1.4)); }` })); m.renderOrder = 1; return m; };
