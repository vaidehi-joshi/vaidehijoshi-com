import { highlights } from "../../data/works";

/** The film is measured in screens of scrolling. DIVE = through her eye, LAND = into the gallery, SHOW = the first highlight, HOP = one highlight to the next. */
export const DIVE = 4.2, LAND = 6.8, SHOW = 9.6, HOP = 1.5, LAST = SHOW + (highlights.length - 1) * HOP;
/** ARTIST = at the portrait, RISE = up through the ceiling, WAKE = back out of the mug. */
export const ARTIST = LAST + 2.9, RISE = ARTIST + 0.7, WAKE = RISE + 2.1, LENGTH = WAKE + 2.2;
/** How long two scenes overlap while one melts into the next. */
export const MELT = 1;
