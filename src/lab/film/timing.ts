import { highlights } from "../../data/works";

/** The film is measured in screens of scrolling. DIVE = through her eye, LAND = into the gallery, SHOW = the first highlight, HOP = one highlight to the next. */
export const DIVE = 4.9, LAND = 7.9, SHOW = 11.3, HOP = 1.7, LAST = SHOW + (highlights.length - 1) * HOP;
/** ARTIST = at the portrait, RISE = up through the ceiling, WAKE = back out of the mug. */
export const ARTIST = LAST + 4.2, RISE = ARTIST + 0.7, WAKE = RISE + 3.2, LENGTH = WAKE + 2.6;
/** How long two scenes overlap while one melts into the next. */
export const MELT = 1.2;
