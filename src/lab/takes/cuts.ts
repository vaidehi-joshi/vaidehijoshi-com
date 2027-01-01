/** Timing of the five new films, in screens of scrolling. Shared by the page (captions) and the scenes. */
export interface Cut { name: string; title: string; about: string; /** When each highlight is centred. */ facts: number[]; /** How long a caption stays either side of that. */ hold: number; me: [number, number]; end: number; length: number }
export const cuts = {
  night: { name: "night", title: "One night", about: "One unbroken shot: over the roof, across the clouds from moonrise to sunrise, and home through the window.", facts: [5.4, 7.6, 9.8, 12.0], hold: 0.62, me: [14.35, 16.3], end: 20.2, length: 20.6 },
  water: { name: "water", title: "Still water", about: "The moon is in her coffee. The coffee is a lake. The numbers rise out of it, and the moon turns into the sun.", facts: [6.85, 8.5, 10.15, 11.8], hold: 0.56, me: [14.5, 17.2], end: 18.65, length: 18.95 },
  steam: { name: "steam", title: "Steam", about: "The camera hardly moves. The room goes soft, and the steam from her mug does the talking.", facts: [4.7, 6.6, 8.5, 10.4], hold: 0.62, me: [13.8, 15.85], end: 17.9, length: 18.3 },
  frame: { name: "frame", title: "The frame", about: "Her window turns out to be a painting. Walk past four more, and into the last one.", facts: [6.4, 8.6, 10.8, 13.0], hold: 1.45, me: [14.9, 19.35], end: 21.05, length: 21.45 },
  porcelain: { name: "porcelain", title: "Porcelain", about: "Things arrive in pieces. She mends them in gold.", facts: [6.0, 7.95, 9.9, 11.85], hold: 0.66, me: [15.05, 17.2], end: 20.4, length: 20.75 },
} satisfies Record<string, Cut>;
export type TakeName = keyof typeof cuts;
