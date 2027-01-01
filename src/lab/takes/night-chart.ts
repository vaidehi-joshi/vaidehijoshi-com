import { BufferAttribute, BufferGeometry, CanvasTexture, CustomBlending, DoubleSide, Group, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, type Texture, Vector2, Vector3, Vector4 } from "three";
import linesUrl from "../../assets/me/night-lines.bin?url";
import phoneUrl from "../../assets/me/night-lines-phone.bin?url";
import moonUrl from "../../assets/me/night-moon.webp?url";
import { artist } from "../../data/works";
import { clamp, ease, type Kit } from "./kit";

/**
 * A page from a star atlas, hung in the sky: her photograph made of moonlight, sketched in fine lines first, a ring of skills
 * around it, and one golden path round the outside that runs from Cummins to San Jose, over the top, and on to the two awards.
 * One unit is one pixel of the page while the camera holds still, so the words and the stars always sit together.
 */
const FAR = 52, DEG = Math.PI / 180;
/** Places in her photo: the middle of the face, the crown. And the four stars, in degrees round the ring from the top. */
const MID = 515, CROWN = 225, STARS = [-109, -72, 72, 109], ORBIT = 1.11;
const light = { side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;
const TAIL = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`, FLAT = `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

/** The film is graded in its last step. This is that step backwards, so her photograph comes out exactly as it was printed. */
const UNGRADE = `vec3 ungrade(vec3 c){ vec3 y=clamp(mat3(0.64304,0.05927,0.00596,0.31119,0.93144,0.06393,0.04578,0.00929,0.93012)*c,0.,.97), a=1.-.983729*y, b=.0245786-.4329510*y, v=(-b+sqrt(b*b+4.*a*(.000090537+.238081*y)))/(2.*a); return max(vec3(0.),mat3(1.76474,-0.14703,-0.03634,-0.67578,1.16025,-0.16244,-0.08896,-0.01322,1.19877)*v)*.6/1.12; }`;
/** Towards the bottom she melts into the clouds. Takes a place in her photo; uMelt says where it starts and ends. */
const MELT = `uniform vec2 uMelt; uniform float uTime; float soft(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(dot(i,vec2(12.99,78.23)),dot(i+vec2(1,0),vec2(12.99,78.23)),dot(i+vec2(0,1),vec2(12.99,78.23)),dot(i+1.,vec2(12.99,78.23))))*43758.5); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }
float melt(vec2 q){ float n=soft(vec2(q.x*.008+uTime*.05,q.y*.016))*.65+soft(vec2(q.x*.021-uTime*.04,q.y*.04))*.35; return (1.-smoothstep(uMelt.x,uMelt.y,q.y+.00026*(q.x-${MID}.)*(q.x-${MID}.)+(n-.5)*64.))*(1.-smoothstep(835.,950.,q.x))*mix(1.,smoothstep(70.,250.,q.x),smoothstep(820.,900.,q.y)); }`;

/** Her portrait: one long strip per engraved line. Each corner knows how thick the line is there and when it gets drawn. */
function engraving(buf: ArrayBuffer) {
  const v = new DataView(buf), n = v.getUint16(0, true); let o = 4, total = 0; for (let i = 0; i < n; i++) { const c = v.getUint16(o, true); total += c; o += 6 + c * 4; }
  const pos = new Float32Array(total * 6), way = new Float32Array(total * 6), when = new Float32Array(total * 6), idx: number[] = []; o = 4; let k = 0;
  for (let i = 0; i < n; i++) {
    const c = v.getUint16(o, true), pts: number[][] = []; let x = v.getUint16(o + 2, true), y = v.getUint16(o + 4, true); o += 6;
    for (let j = 0; j < c; j++) { x += v.getInt8(o); y += v.getInt8(o + 1); pts.push([x / 8, y / 8, (v.getUint8(o + 2) / 255) * 8, v.getUint8(o + 3) / 255]); o += 4; }
    // One sweep from her crown down: hair from the root, everything else from her parting outwards, no stroke far ahead of the rest.
    const z = pts[c - 1], steep = Math.abs(z[1] - pts[0][1]) > Math.abs(z[0] - pts[0][0]) * 0.8, first = steep ? pts[0][1] < z[1] : Math.abs(pts[0][0] - 478) < Math.abs(z[0] - 478), late = ((i * 0.618) % 1) * 0.07;
    for (let j = 0; j < c; j++, k++) {
      const a = pts[Math.max(0, j - 1)], b = pts[Math.min(c - 1, j + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, t = clamp((pts[j][1] - 215 + Math.abs(pts[j][0] - MID) * 0.25) / 800) * 0.6 + late + 0.09 * (first ? j / (c - 1) : 1 - j / (c - 1));
      for (const s of [0, 1]) { const q = k * 2 + s; pos.set([pts[j][0], pts[j][1], pts[j][2]], q * 3); way.set([dy / l, dx / l, s * 2 - 1], q * 3); when.set([t, pts[j][1], pts[j][3]], q * 3); }
      if (j) idx.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2, k * 2 - 1, k * 2 + 1);
    }
  }
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("aWay", new BufferAttribute(way, 3)); g.setAttribute("aWhen", new BufferAttribute(when, 3)); g.setIndex(idx); return g;
}

/** The skills, lettered around the top of the ring in two rows. */
function lettering(names: string[], R: number, rows: number[], size: number) {
  const c = document.createElement("canvas"), S = 2048 / (R * 2); c.width = 2048; c.height = 1024; const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.textAlign = "left"; x.textBaseline = "alphabetic"; x.font = `600 ${size * S}px "Hanken Grotesk Variable", sans-serif`; x.letterSpacing = `${0.035 * size * S}px`;
  const widths = names.map((w) => x.measureText(w).width / S), all = widths.reduce((a, b) => a + b, 0); let cutAt = 0, sum = 0; const share = rows[0] / (rows[0] + rows[1]); while (sum + widths[cutAt] / 2 < all * share) sum += widths[cutAt++];
  const sumOf = (w: number[]) => w.reduce((a, b) => a + b, 0), gap = Math.min(...[widths.slice(0, cutAt), widths.slice(cutAt)].map((w, r) => (140 * DEG * rows[r] - sumOf(w)) / (w.length - 1)));
  [names.slice(0, cutAt), names.slice(cutAt)].forEach((set, r) => {
    const w = widths.slice(r ? cutAt : 0, r ? undefined : cutAt), rad = rows[r], span = (sumOf(w) + gap * (set.length - 1)) / rad; let a = -span / 2;
    set.forEach((word, i) => {
      for (const ch of word) { const cw = x.measureText(ch).width / S, mid = a + cw / 2 / rad; x.save(); x.translate((R + Math.sin(mid) * rad) * S, (R - Math.cos(mid) * rad) * S); x.rotate(mid); x.fillText(ch, (-cw / 2) * S, size * 0.34 * S); x.restore(); a += cw / rad; }
      if (i < set.length - 1) { const mid = a + gap / 2 / rad; x.beginPath(); x.arc((R + Math.sin(mid) * rad) * S, (R - Math.cos(mid) * rad) * S, 1.5 * S, 0, 7); x.fill(); a += gap / rad; }
    });
  });
  const t = new CanvasTexture(c); t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; return t;
}

export function makeChart(kit: Kit) {
  const root = new Group(), me = kit.part("me"), q = <T extends HTMLElement>(n: string) => kit.part(n) as T | null, parts = { head: q("head"), skills: q("skills"), more: q("more"), to: [0, 1, 2, 3].map((i) => q(`to${i}`)) };
  const u = { uDraw: { value: 0 }, uOut: { value: 0 }, uPx: { value: 1 }, uS: { value: 1 }, uShow: { value: 0 }, uMelt: { value: new Vector2(880, 1010) }, uTime: { value: 0 }, map: { value: null as Texture | null } };
  // The photograph comes up just behind the pen, like a print in its bath. Its colours are final, so the film's own grading leaves it alone.
  const moon = new Mesh(new PlaneGeometry(960, 900), new ShaderMaterial({ ...light, uniforms: u, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vU; uniform sampler2D map; uniform float uDraw,uOut,uShow; ${MELT} ${UNGRADE} void main(){ vec4 t=texture2D(map,vU,-.4); vec2 q=vec2(vU.x*960.,1100.-vU.y*900.); float pen=clamp((q.y-215.+abs(q.x-${MID}.)*.25)/800.,0.,1.)*.6, on=smoothstep(.04,.22,uDraw*1.12-pen);
      // She goes while the sky is still dark enough to hold her; the stars stay a moment longer.
      float l=dot(t.rgb,vec3(.3,.5,.2)), a=t.a*melt(q)*on*uShow*mix(.86,1.,smoothstep(0.,.03,l))*(1.-smoothstep(.0,.36,uOut)); gl_FragColor=vec4(ungrade(t.rgb)*a,a); }` }));
  const ink = new ShaderMaterial({ ...light, uniforms: u,
    vertexShader: `attribute vec3 aWay,aWhen; varying float vD,vH; varying vec3 vT; varying vec2 vQ; uniform float uPx,uS; void main(){ float h=position.z*.5*uS*uPx; vH=h; vD=aWay.z*(h+1.); vT=aWhen; vQ=position.xy; vec2 p=(vec2(position.x-${MID}.,-position.y)+aWay.xy*vD/(uS*uPx)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,0.,1.); }`,
    fragmentShader: `varying float vD,vH; varying vec3 vT; varying vec2 vQ; uniform sampler2D map; uniform float uDraw,uOut,uShow; ${MELT} void main(){ float d=abs(vD), a=max(0.,min(d+.5,vH)-max(d-.5,-vH)), age=uDraw*1.12-vT.x; if(age<0.||a<.01) discard;
      // Bright while the pen is there. Then it leaves her skin altogether and stays as a sheen in her hair, strongest where the light falls.
      float sheen=smoothstep(.0,.16,dot(texture2D(map,vec2(vQ.x/960.,(1100.-vQ.y)/900.)).rgb,vec3(.3,.5,.2))), skin=1.-smoothstep(.05,.45,vT.z), calm=smoothstep(.04,mix(.26,.15,skin),age); vec3 c=mix(vec3(.74,.68,1.0)*(1.-.45*skin),vec3(.60,.56,.84)*(.022+.19*sheen)*mix(.25,1.,smoothstep(330.,470.,vQ.y))*max(0.,vT.z-.24)*1.3,calm)+vec3(1.9,1.35,.6)*(1.-.6*skin)*exp(-age*26.); gl_FragColor=vec4(c*a*melt(vQ)*uShow*(1.-smoothstep(0.,.34,uOut)),0.);${TAIL}}` });
  const lines = new Mesh(new BufferGeometry(), ink); lines.frustumCulled = false; const her = new Group(); her.add(moon, lines); moon.position.set(480 - MID, -650, 0);
  // The ring: two fine circles, degrees like on an old instrument, and the long arcs of the sky behind it.
  const ur = { uDraw: { value: 0 }, uShow: { value: 0 }, uPx: u.uPx, uR: { value: 300 }, uWords: { value: 0 }, words: { value: null as Texture | null }, map: u.map, uHer: { value: new Vector3() }, uTurn: { value: 0 }, uMelt: u.uMelt, uTime: u.uTime, uPath: { value: new Vector4(...STARS) }, uGo: { value: -180 }, uOrb: { value: 0 }, uSize: { value: 1 }, uDeep: { value: 0.46 }, uWide: { value: 2.35 }, uFaint: { value: 0.17 } };
  const ring = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ ...light, uniforms: ur, vertexShader: `varying vec2 vP; uniform float uSize; void main(){ vP=position.xy*uSize; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vP; uniform float uDraw,uShow,uPx,uR,uWords,uTurn,uDeep,uWide,uFaint; uniform sampler2D words,map; uniform vec3 uHer; uniform vec4 uPath; uniform float uGo,uOrb; ${MELT}
      float line(float d, float w){ return clamp(w*.5*uPx-abs(d)*uPx+.5,0.,1.)*min(1.,w*uPx); }
      void main(){ vec2 p=vP; float r=length(p), a=atan(p.x,p.y), deg=degrees(a), up=abs(deg)/180., come=smoothstep(0.,.08,uDraw*1.15-up), late=smoothstep(.02,.5,uDraw);
      float c=line(r-uR,1.3)*.95+line(r-uR*.985,.8)*.5+line(r-uR*.822,1.)*.72; float t5=abs(fract((deg+uTurn)/5.+.5)-.5)*5.*.01745*r, t15=abs(fract((deg+uTurn)/15.+.5)-.5)*15.*.01745*r;
      c+=line(t5,.9)*step(uR,r)*step(r,uR*1.018)*.8+line(t15,1.1)*step(uR,r)*step(r,uR*1.036); c*=come*smoothstep(-.80,-.30,p.y/uR);
      // Faint, far bigger circles and the lines of right ascension.
      float s30=abs(fract(deg/30.+.5)-.5)*30.*.01745*r, far=smoothstep(uR*2.35,uR*1.2,r); c+=(line(r-uR*1.42,1.)+line(r-uR*1.86,1.)+line(s30,1.)*step(uR*1.05,r))*uFaint*late*far*smoothstep(-.95,-.4,p.y/uR);
      vec2 w=vec2(p.x/uR*.5+.5,p.y/uR); float ink=texture2D(words,w,-.15).a*step(r,uR)*step(0.,p.y)*smoothstep(0.,.12,uWords*1.15-(.5+deg/180.)*1.02);
      vec2 h=(p-uHer.xy)/uHer.z; vec2 q=vec2(h.x+${MID}.,-h.y); h=vec2(q.x/960.,(h.y+1100.)/900.); float body=texture2D(map,h).a*step(0.,h.x)*step(h.x,1.)*step(0.,h.y)*step(h.y,1.)*melt(q)*smoothstep(0.,.4,uDraw); c*=1.-body;
      // The golden path: one arc outside everything, resting at each star.
      vec4 near=abs(deg-uPath)*.01745*r; float rest=min(min(near.x,near.y),min(near.z,near.w)), gold=uOrb>0. ? line(r-uOrb,1.5)*step(uPath.x,deg)*step(deg,uGo)*smoothstep(uR*.045,uR*.075,rest) : 0.; vec3 path=(vec3(1.16,.86,.50)+vec3(1.6,1.1,.5)*exp(-(uGo-deg)*.22)*step(uGo,uPath.w-.01))*gold;
      float deep=uDeep*smoothstep(0.,.5,uDraw)*(1.-smoothstep(.9,uWide,r/uR))*smoothstep(-uWide*.5,-.3,p.y/uR);
      gl_FragColor=vec4((vec3(.62,.54,.98)*c+vec3(.90,.84,.98)*ink+path+vec3(.030,.014,.105)*deep)*uShow,max(deep,ink*.25)*uShow);${TAIL}}` }));
  // Stars with four fine rays, and the lines that join them.
  const quad = new PlaneGeometry(1, 1), starMat = new ShaderMaterial({ ...light, uniforms: { uOn: { value: 0 }, uGold: { value: 0 } }, vertexShader: FLAT,
    fragmentShader: `varying vec2 vP; uniform float uOn,uGold; void main(){ vec2 p=vP*2.; float r=length(p), core=smoothstep(.15,.09,r), halo=exp(-r*r*16.)*.42+exp(-r*5.)*.10, ray=exp(-abs(p.x)*64.)*pow(max(0.,1.-abs(p.y)),3.)+exp(-abs(p.y)*64.)*pow(max(0.,1.-abs(p.x)),3.); vec3 c=mix(vec3(1.05,.98,1.15),vec3(1.5,1.05,.55),uGold); gl_FragColor=vec4((c*(core*1.35+ray*.85)+mix(vec3(.55,.45,1.05),vec3(1.05,.55,.25),uGold)*halo)*uOn*(1.-smoothstep(.85,1.,r)),0.);${TAIL}}` });
  const threadMat = new ShaderMaterial({ ...light, uniforms: { uOn: { value: 0 }, uTo: { value: 0 }, uLen: { value: 1 }, uPx: u.uPx }, vertexShader: FLAT, fragmentShader: `varying vec2 vP; uniform float uOn,uTo,uLen,uPx; void main(){ float x=vP.x+.5, a=clamp(.75*uPx-abs(vP.y*10.)*uPx+.5,0.,1.)*min(1.,1.5*uPx), end=smoothstep(13.,20.,x*uLen)*smoothstep(13.,20.,(1.-x)*uLen); if(x>uTo) discard; gl_FragColor=vec4((vec3(1.16,.86,.50)+vec3(1.6,1.1,.5)*exp(-(uTo-x)*uLen*.06)*step(uTo,.999))*a*end*uOn,0.);${TAIL}}` });
  const star = () => new Mesh(quad, starMat.clone()), stars = [...Array(4)].map(star), threads = stars.slice(1).map(() => { const m = new Mesh(quad, threadMat.clone()); m.material.uniforms.uPx = u.uPx; return m; });
  const order = [ring, her, moon, lines, ...threads, ...stars]; order.forEach((o, i) => { o.renderOrder = 10 + i; o.frustumCulled = false; }); root.add(ring, her, ...threads, ...stars); root.traverse((o) => { o.frustumCulled = false; });

  let ready = false, fonts = false, fresh = 4; const font = document.fonts.load('600 32px "Hanken Grotesk Variable"', "Java").catch(() => []);
  void Promise.all([fetch(kit.phone ? phoneUrl : linesUrl).then((r) => r.arrayBuffer()), font]).then(([b]) => { lines.geometry.dispose(); lines.geometry = engraving(b); ready = fonts = true; u.map.value = kit.picture(moonUrl); }).catch(() => { ready = true; });

  let shape = "", spots: number[][] = [], k = 1, side = false; const place = (el: HTMLElement | null, x: number, y: number, css = "") => { if (el) el.style.cssText = `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;${css}`; };
  /** Put everything in its place, in pixels from the middle of the screen, y upwards. */
  function layout() {
    const { w, h } = kit.size, id = `${w}x${h}${fonts}`; side = !kit.size.tall && h < 560; const tall = kit.size.tall || side; if (id === shape || !me) return; shape = id; const X = w / 2, Y = h / 2; let s: number, R: number, cy: number, top: number, cx = 0, off = 0;
    if (tall) {
k = 1; parts.skills?.removeAttribute("style"); parts.head?.removeAttribute("style"); parts.more?.removeAttribute("style"); parts.to.forEach((el) => el?.removeAttribute("style"));
      // She gets whatever height the words leave free.
      const free = side ? h - 74 : clamp(parts.head!.getBoundingClientRect().top - me.getBoundingClientRect().top - 68, 150, w * 0.98), drop = side ? 54 : 60; cx = side ? w * 0.27 : 0; R = Math.min(w * (side ? 0.22 : 0.41), free * 0.47); cy = Y - drop - R; top = Y - drop - R * 0.2; u.uMelt.value.set(side ? 840 : 780, side ? 1010 : 965); s = (free - R * 0.2 + 4) / (u.uMelt.value.y - 10 - CROWN); ur.uOrb.value = 0; ur.uWide.value = 4.4; ur.uDeep.value = 0.5; ur.uFaint.value = 0.09;
    } else {
      ur.uWide.value = 2.6; ur.uDeep.value = 0.62; ur.uFaint.value = 0.17;
      k = Math.min(h / 810, w / 1400); off = (h - 810 * k) / 2; s = 0.665 * k; R = 338 * k; cy = Y - off - 74 * k - R; top = Y - off - 141 * k; u.uMelt.value.set(845, 1035); ur.uOrb.value = R * ORBIT;
    }
    her.scale.setScalar(s); her.position.set(cx, top + CROWN * s, 0); u.uS.value = s; ur.uR.value = R; ur.uHer.value.set(0, top + CROWN * s, s); ring.position.set(cx, cy, 0); const size = R * (tall ? 9 : 4.8); ring.scale.set(size, size, 1); ur.uSize.value = size; ur.uHer.value.y -= cy;
    if (tall) {
      const box = me.getBoundingClientRect(), dots = parts.to.map((el, i) => { const r = el!.getBoundingClientRect(); return [r.left - box.left - X + 9 + (i % 2) * 6, Y - (r.top - box.top) - 11]; }); spots = dots; ur.words.value = blank;
    } else {
      spots = STARS.map((a) => [Math.sin(a * DEG) * R * ORBIT, cy + Math.cos(a * DEG) * R * ORBIT]);
      spots.forEach(([x, y], i) => { const left = i < 2, room = X - Math.abs(x) - 22 * k, wide = Math.min(Math.max(290 * k, 215), room - w * 0.035); place(parts.to[i], left ? X + x - 20 * k - wide : X + x + 20 * k, Y - y, `width:${wide}px;text-align:${left ? "right" : "left"};translate:0 -0.8em`); });
      place(parts.head, 0, h - off - 128 * k, "width:100%;text-align:center"); place(parts.more, X, h - off - 68 * k, "translate:-50% 0");
      ur.words.value?.dispose(); const t = lettering(artist.skills.split(", "), R, [R * 0.927, R * 0.858], Math.max(16.5 * k, 13.5)); ur.words.value = t; kit.renderer.initTexture(t);
    }
    stars.forEach((m, i) => { m.position.set(spots[i][0], spots[i][1], 0); m.userData.size = tall ? 44 : 66 * k; m.scale.setScalar(m.userData.size); m.material.uniforms.uGold.value = 0.35; });
    threads.forEach((m, i) => { m.userData.off = !tall; if (m.userData.off) return; const [x, y] = spots[i], [x2, y2] = spots[i + 1], l = Math.hypot(x2 - x, y2 - y); m.position.set((x + x2) / 2, (y + y2) / 2, 0); m.rotation.z = Math.atan2(y2 - y, x2 - x); m.scale.set(l, 10, 1); m.material.uniforms.uLen.value = l; });
  }
  const blank = new CanvasTexture(Object.assign(document.createElement("canvas"), { width: 4, height: 4 })); ur.words.value = blank;
  const at = new Vector3(), px = new Vector2();
  return {
    root,
    /** Hang the chart so that it exactly fills the view from here: place, bearing and tilt in degrees, lens. */
    hang(x: number, y: number, z: number, bearing: number, pitch: number, lens: number) {
      const a = bearing * DEG, b = pitch * DEG, unit = (2 * FAR * Math.tan((lens / 2) * DEG)) / kit.size.h; root.position.set(x + Math.sin(a) * Math.cos(b) * FAR, y + Math.sin(b) * FAR, z - Math.cos(a) * Math.cos(b) * FAR); root.rotation.set(b, -a, 0, "YXZ"); root.scale.setScalar(unit); u.uPx.value = kit.size.px.y / kit.size.h;
    },
    /** draw: how much of it has been drawn. out: how far the morning has wiped it away. */
    tick(draw: number, out: number) {
      layout(); const on = draw > 0.001 && out < 0.999 && ready; if (ready && fresh) fresh--; /* A few unseen frames put the lines on the graphics card. */ const early = !ready || fresh > 0; root.visible = on || early; u.uShow.value = ur.uShow.value = on ? 1 : 0; u.uDraw.value = clamp((draw - 0.29) / 0.55); u.uOut.value = out; u.uTime.value = kit.clock; ur.uDraw.value = ease(draw, 0.0, 0.5); ur.uShow.value *= 1 - ease(out, 0.1, 0.75); ur.uWords.value = ease(draw, 0.42, 0.86); ur.uTurn.value = (1 - ease(draw, 0, 1)) * -24 + out * 8;
      const tall = kit.size.tall || side, gone = 1 - ease(out, 0.25, 0.9), from = tall ? 0.56 : 0.44, step = tall ? 0.075 : 0.1, lit = (i: number) => ease(draw, from + i * step, from + i * step + 0.09); ur.uGo.value = [0, 1, 2].reduce((g, i) => g + (STARS[i + 1] - STARS[i]) * ease(draw, from + 0.04 + i * step, from + 0.05 + (i + 1) * step), STARS[0]) - (draw < from ? 99 : 0);
      stars.forEach((m, i) => { const v = lit(i); m.material.uniforms.uOn.value = v * gone; m.scale.setScalar(m.userData.size * (0.6 + 0.4 * v + 0.06 * Math.sin(kit.clock * 1.3 + i * 2.1))); m.visible = v * gone > 0.003 || early; });
      threads.forEach((m, i) => { const v = ease(draw, from + 0.04 + i * step, from + 0.04 + (i + 1) * step); m.material.uniforms.uTo.value = v; m.material.uniforms.uOn.value = gone; m.visible = (v > 0.003 && gone > 0.003 && !m.userData.off) || early; });
      const show = (el: HTMLElement | null, t: number) => { if (el) el.style.opacity = String(ease(draw, t, t + 0.12)); };
      parts.to.forEach((el, i) => show(el, from + 0.02 + i * step)); show(parts.head, tall ? 0.5 : 0.62); if (tall) show(parts.skills, 0.84); show(parts.more, 0.86);
      // The words ride along with the sky.
      kit.size.px.y && at.copy(root.position).project(kit.cam); px.set((at.x * kit.size.w) / 2, (at.y * kit.size.h) / 2); if (on) kit.pin("me", clamp(px.x, -3000, 3000), -clamp(px.y, -3000, 3000));
    },
  };
}
