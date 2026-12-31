import { findEdge, script } from "./graph";
import type { RunState, SceneHandle } from "./webgl";

const HOP_MS = 950;
const READ_MS = 1700;

export function startHero(hero: HTMLElement) {
  const stage = hero.querySelector<HTMLElement>("[data-stage]")!;
  const button = hero.querySelector<HTMLButtonElement>("[data-run]")!;
  const live = hero.querySelector<HTMLElement>("[data-live]")!;
  const labels = new Map<string, HTMLElement>();
  hero.querySelectorAll<HTMLElement>("[data-label]").forEach((el) => labels.set(el.dataset.label!, el));

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const state: RunState = { active: null, hop: null };
  let scene: SceneHandle | null = null;
  let run = 0;

  const setActive = (id: string | null) => {
    state.active = id;
    hero.querySelectorAll("[data-node]").forEach((el) =>
      el.classList.toggle("is-active", el.getAttribute("data-node") === id));
    if (motion.matches) scene?.draw();
  };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  function travel(from: string, to: string, id: number) {
    const { index, reversed } = findEdge(from, to);
    if (motion.matches || !scene || index < 0) return Promise.resolve();
    return new Promise<void>((done) => {
      const start = performance.now();
      const step = (now: number) => {
        if (id !== run) return done();
        const p = Math.min(1, Math.max(0, (now - start) / HOP_MS));
        state.hop = { edge: index, reversed, progress: p };
        if (p < 1) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });
  }

  async function throwBug() {
    const id = ++run;
    hero.classList.remove("is-done");
    button.textContent = "Start over";
    let at = "in";
    for (const { node, says } of script) {
      setActive(null);
      await travel(at, node, id);
      if (id !== run) return;
      state.hop = null;
      const bubble = labels.get(node)?.querySelector("[data-says]");
      if (bubble) bubble.textContent = says;
      live.textContent = `${labels.get(node)?.dataset.name}: ${says}`;
      setActive(node);
      await wait(READ_MS + says.length * 22);
      if (id !== run) return;
      at = node;
    }
    setActive(null);
    await travel(at, "out", id);
    if (id !== run) return;
    hero.classList.add("is-done");
    live.textContent = "Bug fixed. She knew all along.";
    state.hop = null;
    button.textContent = "Throw them another";
  }
  button.addEventListener("click", throwBug);

  async function load() {
    try {
      const { createScene } = await import("./webgl");
      scene?.destroy();
      scene = createScene({ stage, labels, state, still: motion.matches });
      hero.classList.add("has-webgl");
    } catch {
      // No WebGL: the static drawing stays, and the button still works on it.
      scene = null;
      hero.classList.remove("has-webgl");
    }
  }
  const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 200));
  const start = () => idle(() => void load());
  if (document.readyState === "complete") start();
  else addEventListener("load", start, { once: true });
  motion.addEventListener("change", () => void load());
}
