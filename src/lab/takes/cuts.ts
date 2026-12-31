/** Timing of the five new films, in screens of scrolling. Shared by the page (captions) and the scenes. */
export interface Cut { name: string; title: string; about: string; /** When each highlight is centred. */ facts: number[]; /** How long a caption stays either side of that. */ hold: number; me: [number, number]; end: number; length: number }
export const cuts = {
  night: { name: "night", title: "One night", about: "One unbroken shot: over the roof, across the clouds from moonrise to sunrise, and home through the window.", facts: [5.3, 7.1, 8.9, 10.7], hold: 0.62, me: [12.1, 13.0], end: 15.6, length: 16 },
  water: { name: "water", title: "Still water", about: "The moon is in her coffee. The coffee is a lake. The numbers rise out of it, and the moon turns into the sun.", facts: [6.0, 7.7, 9.4, 11.1], hold: 0.58, me: [12.6, 13.5], end: 16.6, length: 17 },
  steam: { name: "steam", title: "Steam", about: "The camera hardly moves. The room goes soft, and the steam from her mug does the talking.", facts: [4.3, 5.9, 7.5, 9.1], hold: 0.55, me: [10.7, 11.6], end: 13.2, length: 13.6 },
  frame: { name: "frame", title: "The frame", about: "Her window turns out to be a painting. Walk past four more, and into the last one.", facts: [5.9, 7.8, 9.7, 11.6], hold: 0.7, me: [13.1, 14.0], end: 17.1, length: 17.5 },
  porcelain: { name: "porcelain", title: "Porcelain", about: "Things arrive in pieces. She mends them in gold.", facts: [5.4, 7.2, 9.0, 10.8], hold: 0.6, me: [12.3, 13.2], end: 16.2, length: 16.6 },
} satisfies Record<string, Cut>;
export type TakeName = keyof typeof cuts;
