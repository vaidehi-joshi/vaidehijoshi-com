import { BufferGeometry, CanvasTexture, LatheGeometry, Vector2, Vector3 } from "three";
import type { Kit } from "./kit";
import { broken, cuts, deal, stage, type Body, type Mended, type Site } from "./porcelain-shards";

/** A round plate, face forward: how far forward the front and the back of it are at radius r. */
const R = 1.12, WELL = 0.8, front = (r: number) => { const t = Math.min(1, Math.max(0, (r - WELL) / (R - WELL))); return -0.02 + 0.13 * t * t * (3 - 2 * t) * 0.92; }, thick = (r: number) => 0.05 * (r > R - 0.03 ? Math.sqrt(Math.max(0, 1 - ((r - R + 0.03) / 0.03) ** 2)) : 1);
/** The border: braces and semicolons, painted the way a delft painter would do leaves. */
function border() {
  const c = document.createElement("canvas"); c.width = c.height = 2048; const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, 2048, 2048); x.translate(1024, 1024); const u = 1024 / R; x.strokeStyle = x.fillStyle = "#000";
  const ring = (r: number, w: number) => { x.lineWidth = w * u; x.beginPath(); x.arc(0, 0, r * u, 0, 7); x.stroke(); }; ring(WELL + 0.005, 0.011); ring(WELL + 0.028, 0.004); ring(R - 0.062, 0.005);
  x.textAlign = "center"; x.textBaseline = "middle"; const N = 30; for (let i = 0; i < N; i++) { x.save(); x.rotate((i / N) * Math.PI * 2); x.translate(0, -0.938 * u); x.font = `500 ${0.15 * u}px "Hanken Grotesk Variable", sans-serif`; if (i % 2) { x.beginPath(); x.arc(0, 0, 0.0125 * u, 0, 7); x.fill(); for (const s of [-1, 1]) { x.beginPath(); x.arc(0, s * 0.042 * u, 0.006 * u, 0, 7); x.fill(); } } else { x.fillText("{ }", 0, 0); } x.restore(); }
  const t = new CanvasTexture(c); t.anisotropy = 8; return t;
}
/** Her portrait in cobalt on white, with a gold rim. It arrives in four pieces too. */
export function plate(kit: Kit): Mended {
  const seed = 4.2, pts: Vector2[] = [], n = 26; for (let i = 0; i <= n; i++) { const r = (i / n) * R; pts.push(new Vector2(r, front(r))); } for (let i = 1; i <= 6; i++) { const r = R - 0.03 + 0.03 * Math.cos((i / 6) * 0); pts.push(new Vector2(r, front(R) - (i / 6) * 0.012)); } for (let i = n; i >= 0; i--) { const r = (i / n) * R; pts.push(new Vector2(r, front(r) - thick(r) - 0.012)); }
  // Lathes turn around y; lay it so the face looks at us, standing on its edge.
  const g: BufferGeometry = new LatheGeometry(pts.reverse(), 160).rotateX(Math.PI / 2), sites: Site[] = [[0.05, 0.12], [-0.67, -1.13], [1.49, -0.47], [-1.45, 0.98]].map(([x, y], i) => ({ p: new Vector3(x, y, [0.02, -0.03, 0.02, -0.02][i]), g: 0 })), b = broken(sites, seed, new Vector2(-R, R));
  const body: Body = { uniforms: { uFace: { value: kit.picture(kit.art.artist) }, uEdge: { value: border() } }, head: `uniform sampler2D uFace,uEdge; float lum(vec2 u){ return dot(texture2D(uFace,u).rgb,vec3(.3,.59,.11)); }`,
    normal: `float pr=length(vP.xy); vec2 ou=vP.xy/max(pr,.001); float tt=clamp((pr-${WELL.toFixed(2)})/${(R - WELL).toFixed(2)},0.,1.), sl=.13*.92*6.*tt*(1.-tt)/${(R - WELL).toFixed(2)}; bool fr0=vP.z>-.02+.13*.92*tt*tt*(3.-2.*tt)-.006; on=fr0?normalize(vec3(-ou*sl,1.)):normalize(vec3(ou*sl,-1.)); float lip=smoothstep(${(R - 0.03).toFixed(3)},${R.toFixed(3)},pr); on=normalize(mix(on,vec3(ou,.25),lip*.8)); rim=${R.toFixed(2)}-pr;`,
    // Cobalt washes: her in ink, the wall behind her left white with a breath of blue.
    paint: `if(fr0){ vec2 fu=vec2(.5,.615)+vP.xy*vec2(.565,.452); float L=lum(fu), soft=(lum(fu+vec2(.010,0.))+lum(fu-vec2(.010,0.))+lum(fu+vec2(0.,.008))+lum(fu-vec2(0.,.008)))*.25; float w1=noise(vP.xy*9.), w2=noise(vP.xy*31.); float g1=sqrt(max(L,0.)), g2=sqrt(max(soft,0.));
      float hv=fu.y, hw=hv>.78?.255*sqrt(max(0.,1.-pow((hv-.72)/.208,2.))):hv>.36?mix(.375,.245,smoothstep(.34,.80,hv)):mix(.62,.375,smoothstep(.24,.37,hv)); float her=smoothstep(hw+.022,hw-.012,abs(fu.x-.507)+(w2-.5)*.012)*smoothstep(.934,.918,hv); float in0=smoothstep(${(WELL - 0.015).toFixed(3)},${(WELL - 0.05).toFixed(3)},pr);
      // Hair in solid ink; the face in a light wash, with only what is darker than its surroundings drawn in.
      float wide=sqrt(max(0.,dot(texture2D(uFace,fu,5.).rgb,vec3(.3,.59,.11)))), dark=1.-smoothstep(.15,.37,g1), tone=max(dark*.94-.22*smoothstep(.10,.30,g2)*(1.-smoothstep(.30,.40,g1)),(1.-smoothstep(.34,.80,g2))*.40+clamp((wide-g1)*1.5,0.,.55));
      float skin=smoothstep(1.12,.92,length((fu-vec2(.518,.612))/vec2(.198,.232))); tone=mix(max(tone,.62*smoothstep(.42,.47,fu.y)*smoothstep(.72,.55,g1)),tone,skin); tone-=.13*exp(-dot((fu-vec2(.51,.530))/vec2(.055,.016),(fu-vec2(.51,.530))/vec2(.055,.016))); tone=max(tone,0.); float back=.10+.10*smoothstep(.2,.9,noise(vP.xy*2.6+4.))*smoothstep(.9,-.3,vP.y); tone=mix(back,tone,her)*in0; float a=tone+(w1-.5)*.07+(w2-.5)*.03; float steps=.18*smoothstep(.14,.22,a)+.22*smoothstep(.34,.42,a)+.25*smoothstep(.55,.63,a)+.30*smoothstep(.74,.84,a); float ink=mix(a,steps,.30); ink=max(ink,0.)*in0; float hatch=sin((vP.x*.75+vP.y)*170.+w1*6.); ink+=smoothstep(.35,.95,hatch)*.07*smoothstep(.22,.5,a)*in0;
      float bd=1.-texture2D(uEdge,vP.xy/${(2 * R).toFixed(2)}+.5).r; ink=max(clamp(ink,0.,1.),bd*(.78+.25*w1)); vec3 cob=mix(vec3(.26,.40,.84),vec3(.014,.030,.21),smoothstep(.18,.92,ink)); diffuseColor.rgb=mix(diffuseColor.rgb,cob,smoothstep(0.02,.62,ink)*.97); } float gd=smoothstep(${(R - 0.032).toFixed(3)},${(R - 0.026).toFixed(3)},pr); seam=max(seam,gd);`,
    calm: true, trim: `if(length(vP.xy)>${(R - 0.004).toFixed(3)}) discard;` };
  const faces = cuts(sites, seed, 1.7, (x, y) => Math.hypot(x, y) < R, (x, y) => { const r = Math.min(R, Math.hypot(x, y)); return [front(r) - thick(r) - 0.01, front(r) - 0.002]; });
  const m = stage(deal([{ geometry: g, g: 0 }], sites, seed), faces, b, body, sites, R * 2, 9, { spread: 0.5, turn: 0.34, rise: 0.22, middle: 0, round: 0.85 }), up = R;
  b.uFoot.value = R; // Standing on the floor, leaning back a little.
 
  m.root.children[0].position.y = up; m.root.children[1].position.y = -up; m.root.children.forEach((c, i) => (c.rotation.x = i ? 0.07 : -0.07)); return m;
}
