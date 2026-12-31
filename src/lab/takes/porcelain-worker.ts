import { carve } from "./porcelain-carve";

/** Carves the words off to the side, so the page itself never stutters for it. */
self.onmessage = ({ data: [i, ...job] }: MessageEvent<[number, ...Parameters<typeof carve>]>) => {
  const c = carve(...job), all = [c.shell, c.faces].flatMap((m) => [m.pos, m.nor, m.own, m.grp, m.idx]).filter((a) => a !== undefined);
  self.postMessage([i, c], { transfer: [...all.map((a) => a.buffer), c.map.half.buffer] });
};
