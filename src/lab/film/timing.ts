import { works } from "../../data/works";

/** The film is measured in screens of scrolling. */
/** Stops along the wall: hello, the jobs, the projects sign, the projects, the artist. */
export const STOPS = works.length + 3;
/** DIVE = through her eye, LAND = into the gallery, WALK = standing at the wall, STEP = one picture to the next. */
export const DIVE = 4.2, LAND = 6.8, WALK = 9, STEP = 1.15, LAST = WALK + (STOPS - 1) * STEP;
/** RISE = up through the ceiling, WAKE = back out of the mug. */
export const RISE = LAST + 0.4, WAKE = RISE + 1.6, LENGTH = WAKE + 2.2;
/** How long two scenes overlap while one melts into the next. */
export const MELT = 1;
