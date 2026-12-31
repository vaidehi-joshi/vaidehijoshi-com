import { CanvasTexture, LatheGeometry, NoColorSpace, Vector2, Vector3, type Texture } from "three";
import type { Kit } from "./kit";
import { cuts, deal, type Site } from "./porcelain-carve";
import { portrait } from "./porcelain-portrait";
import { broken, stage, type Body, type Mended } from "./porcelain-shards";

/** A round plate, face forward: how far forward the front and the back of it are at radius r. */
const R = 1.12, WELL = 0.8, front = (r: number) => { const t = Math.min(1, Math.max(0, (r - WELL) / (R - WELL))); return -0.02 + 0.13 * t * t * (3 - 2 * t) * 0.92; }, thick = (r: number) => 0.05 * (r > R - 0.03 ? Math.sqrt(Math.max(0, 1 - ((r - R + 0.03) / 0.03) ** 2)) : 1);
/** The border: braces and semicolons, painted the way a delft painter would do leaves. */
function border() {
  const c = document.createElement("canvas"); c.width = c.height = 2048; const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, 2048, 2048); x.translate(1024, 1024); const u = 1024 / R; x.strokeStyle = x.fillStyle = "#000";
  const ring = (r: number, w: number) => { x.lineWidth = w * u; x.beginPath(); x.arc(0, 0, r * u, 0, 7); x.stroke(); }; ring(WELL + 0.005, 0.011); ring(WELL + 0.028, 0.004); ring(R - 0.062, 0.005);
  x.textAlign = "center"; x.textBaseline = "middle"; const N = 30; for (let i = 0; i < N; i++) { x.save(); x.rotate((i / N) * Math.PI * 2); x.translate(0, -0.938 * u); x.font = `500 ${0.15 * u}px "Hanken Grotesk Variable", sans-serif`; if (i % 2 === 0) { x.beginPath(); x.arc(0, 0, 0.0125 * u, 0, 7); x.fill(); for (const s of [-1, 1]) { x.beginPath(); x.arc(0, s * 0.042 * u, 0.006 * u, 0, 7); x.fill(); } } else { x.fillText("{ }", 0, 0); } x.restore(); }
  const t = new CanvasTexture(c); t.anisotropy = 8; return t;
}
/** Her portrait in cobalt on white, with a gold rim. It arrives in four pieces too. */
export function plate(kit: Kit, env: Texture): Mended {
  const seed = 4.2, pts: Vector2[] = [], n = 26; for (let i = 0; i <= n; i++) { const r = (i / n) * R; pts.push(new Vector2(r, front(r))); } for (let i = 1; i <= 6; i++) pts.push(new Vector2(R, front(R) - (i / 6) * 0.012)); for (let i = n; i >= 0; i--) { const r = (i / n) * R; pts.push(new Vector2(r, front(r) - thick(r) - 0.012)); }
  // Lathes turn around y; lay it so the face looks at us, standing on its edge.
  const g = new LatheGeometry(pts.reverse(), 160).rotateX(Math.PI / 2), sites: Site[] = [[0.05, 0.12], [-0.67, -1.13], [1.49, -0.47], [-1.45, 0.98]].map(([x, y], i) => ({ p: new Vector3(x, y, [0.02, -0.03, 0.02, -0.02][i]), g: 0 })), b = broken(sites, seed);
  const face = kit.picture(portrait); face.colorSpace = NoColorSpace;
  const body: Body = { uniforms: { uFace: { value: face }, uEdge: { value: border() } }, head: `uniform sampler2D uFace,uEdge;`,
    normal: `float pr=length(vP.xy); vec2 ou=vP.xy/max(pr,.001); float tt=clamp((pr-${WELL.toFixed(2)})/${(R - WELL).toFixed(2)},0.,1.), sl=.13*.92*6.*tt*(1.-tt)/${(R - WELL).toFixed(2)}; bool fr0=vP.z>-.02+.13*.92*tt*tt*(3.-2.*tt)-.006; on=fr0?normalize(vec3(-ou*sl,1.)):normalize(vec3(ou*sl,-1.)); float lip=smoothstep(${(R - 0.03).toFixed(3)},${R.toFixed(3)},pr); on=normalize(mix(on,vec3(ou,.25),lip*.8)); rim=${R.toFixed(2)}-pr;`,
    // Cobalt under the glaze. The picture holds how thick the pigment lies; light is lost in it the way it is in real pigment, so every tone between white and deep blue is there.
    paint: `if(fr0){ vec2 fu=.5+vP.xy/${(WELL * 2 - 0.02).toFixed(3)}; float v=pr<${WELL.toFixed(2)}?texture2D(uFace,fu).r:0.; float ink=v*v*1.32*(1.+(noise(vP.xy*7.)-.5)*.10); float bd=1.-texture2D(uEdge,vP.xy/${(2 * R).toFixed(2)}+.5).r; ink=max(ink,bd*(1.05+.35*(noise(vP.xy*9.)-.5))); diffuseColor.rgb*=exp(-ink*vec3(4.6,3.2,1.15)); } float gd=smoothstep(${(R - 0.032).toFixed(3)},${(R - 0.026).toFixed(3)},pr); seam=max(seam,gd); line*=1.-gd; vein*=1.-gd;`,
    calm: true, trim: `float tr=length(vP.xy), tz=clamp((tr-${WELL.toFixed(2)})/${(R - WELL).toFixed(2)},0.,1.); float tv=min(${(R - 0.002).toFixed(3)}-tr,-.018+.1196*tz*tz*(3.-2.*tz)-vP.z);` };
  const faces = cuts(sites, seed, 1.7, (x, y) => Math.hypot(x, y) < R, (x, y) => { const r = Math.min(R, Math.hypot(x, y)); return [front(r) - thick(r) - 0.01, front(r) - 0.002]; });
  const m = stage(deal([{ geometry: g, g: 0 }], sites, seed), faces, b, body, sites, R * 2, 9, env, { spread: 0.5, turn: 0.34, rise: 0.22, middle: 0, round: 0.85 });
  // Standing on the floor, leaning back a little.
  b.uFoot.value = R; m.root.children.forEach((c, i) => { c.position.y = i ? -R : R; c.rotation.x = i ? 0.07 : -0.07; }); return m;
}
