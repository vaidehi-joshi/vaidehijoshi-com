import { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer, type IUniform } from "three";

export interface Option {
  /** What the button does. */
  poke(): void;
  destroy(): void;
}
export interface Ctx { host: HTMLElement; still: boolean; say(line: string): void }

/** Pointer in -1..1 on both axes, eased by the caller. */
export function trackPointer(host: HTMLElement) {
  const p = new Vector2(0, 0);
  const state = { p, inside: false };
  const move = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    p.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    state.inside = true;
  };
  addEventListener("pointermove", move, { passive: true });
  addEventListener("pointerdown", move, { passive: true });
  return { state, stop() { removeEventListener("pointermove", move); removeEventListener("pointerdown", move); } };
}

export function makeRenderer(host: HTMLElement, dpr: number) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, dpr));
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.append(renderer.domElement);
  return renderer;
}

/** Runs frames while visible; draws once if motion is reduced. */
export function run(renderer: WebGLRenderer, host: HTMLElement, still: boolean, resize: (w: number, h: number) => void, frame: (dt: number) => void) {
  const fit = () => {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    resize(w, h);
    if (still) frame(0);
  };
  const ro = new ResizeObserver(fit);
  ro.observe(host);
  fit();
  let last = performance.now();
  if (!still) renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!document.hidden) frame(dt);
  });
  return () => {
    ro.disconnect();
    renderer.setAnimationLoop(null);
    renderer.dispose();
    renderer.domElement.remove();
  };
}

/** A full-screen fragment shader that lowers its resolution if frames run long. */
export function fullscreen(host: HTMLElement, still: boolean, fragmentShader: string, uniforms: Record<string, IUniform>, tick: (dt: number) => void) {
  const renderer = makeRenderer(host, 1.25);
  const scene = new Scene();
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const res = { value: new Vector2(1, 1) };
  const mat = new ShaderMaterial({
    uniforms: { ...uniforms, uRes: res }, fragmentShader, depthTest: false,
    vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
  });
  const geo = new PlaneGeometry(2, 2);
  scene.add(new Mesh(geo, mat));
  let avg = 0.016, since = 0;
  const stop = run(renderer, host, still, () => renderer.getDrawingBufferSize(res.value), (dt) => {
    tick(dt);
    renderer.render(scene, cam);
    avg += (dt - avg) * 0.05;
    since += dt;
    if (since > 1.5 && avg > 0.024 && renderer.getPixelRatio() > 0.55) {
      renderer.setPixelRatio(renderer.getPixelRatio() * 0.8);
      renderer.setSize(host.clientWidth, host.clientHeight, false);
      renderer.getDrawingBufferSize(res.value);
      since = 0; avg = 0.016;
    }
  });
  return () => { stop(); geo.dispose(); mat.dispose(); };
}
