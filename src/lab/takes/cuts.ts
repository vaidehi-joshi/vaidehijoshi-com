/** Timing of the five new films, in screens of scrolling. Shared by the page (captions) and the scenes. */
export interface Cut { name: string; title: string; about: string; /** When each highlight is centred. */ facts: number[]; /** How long a caption stays either side of that. */ hold: number; /** In the cup films: when the sky turns out to be coffee. */ out?: number; me: [number, number]; end: number; length: number }
/** From the coffee to the last words always takes the same time. */
const home = (out: number) => ({ out, me: [out + 1.4, out + 4.1] as [number, number], end: out + 5.55, length: out + 5.85 });
export const cuts = {
  above: { name: "above", title: "Above the clouds", about: "The moon in her coffee hangs over a sea of cloud. The numbers come up through it and stand clear, and the moon turns into the sun.", facts: [6.85, 8.5, 10.15, 11.8], hold: 0.56, ...home(13.1) },
  fullmoon: { name: "fullmoon", title: "Full moon", about: "A long lens and an enormous moon. The clouds drift across it in layers, and the numbers stand right in front of it.", facts: [6.85, 8.5, 10.15, 11.8], hold: 0.56, ...home(13.1) },
  cream: { name: "cream", title: "Cloud coffee", about: "The clouds are the cream in her coffee. Seen from high above, the numbers stand on them with long shadows.", facts: [6.85, 8.5, 10.15, 11.8], hold: 0.56, ...home(13.1) },
  redeye: { name: "redeye", title: "Red-eye", about: "An overnight flight, low over the clouds, from moonlight into morning. The numbers come up out of the distance.", facts: [6.85, 8.5, 10.15, 11.8], hold: 0.56, ...home(13.1) },
  depends: { name: "depends", title: "It depends", about: "One sculpture. What it says depends on where you stand.", facts: [6.2, 8.2, 10.2, 12.2], hold: 0.6, me: [14.6, 17.0], end: 19.4, length: 19.8 },
} satisfies Record<string, Cut>;
export type TakeName = keyof typeof cuts;
