import { cuts } from "./cuts";
import { HOME, ramp, curve, OPEN, type Kit, type Take } from "./kit";

/** It depends: one sculpture, and what it says depends on where you stand. */
export default function make(kit: Kit): Take {
  const cut = cuts.depends, watch = curve([...OPEN]);
  return { scenes: [kit.world], draw(t) { if (t < cut.facts[0]) kit.open(t, watch(t)); else kit.close(HOME, ramp(t, cut.end - 1, cut.end)); kit.show(kit.world, 0.26); } };
}
