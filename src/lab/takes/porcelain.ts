import { curve, HOME, OPEN, type Kit, type Take } from "./kit";
import { cuts } from "./cuts";
/** Placeholder: opening and ending only. */
export default function make(kit: Kit): Take {
  const cut = cuts.porcelain, path = curve([...OPEN, [3, 0.12, 1.4, 0.55, 0, 1.3, -0.7, 32]]);
  return { scenes: [kit.world], draw(t) { if (t < 4) kit.open(t, path(t)); else kit.close(HOME, Math.min(1, Math.max(0, (t - cut.end + 1) / 1))); kit.show(kit.world, 0.26); } };
}
