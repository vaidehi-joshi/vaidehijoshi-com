/** One highlight: the figure, and the two lines under it. */
export interface Highlight { big: string; head: string; body: string }
/** Timing of the new films, in screens of scrolling. Shared by the page (captions) and the scenes. */
export interface Cut { name: string; title: string; about: string; /** The highlights it shows, if not the usual four. */ words?: Highlight[]; /** When each highlight is centred. */ facts: number[]; /** How long a caption stays either side of that. */ hold: number; /** In the cup films: when the sky turns out to be coffee. */ out?: number; me: [number, number]; end: number; length: number }
/** From the coffee to the last words always takes the same time. */
const home = (out: number) => ({ out, me: [out + 1.4, out + 4.1] as [number, number], end: out + 5.55, length: out + 5.85 });
export const cuts = {
  above: { name: "above", title: "Above the clouds", about: "The moon in her coffee hangs over a sea of cloud. The numbers come up through it and stand clear, and the moon turns into the sun.", facts: [6.85, 8.5, 10.15, 11.8], hold: 0.56, ...home(13.1) },
  fullmoon: { name: "fullmoon", title: "Full moon", about: "The moon in her coffee grows until it fills the sky. The numbers stand dark against it while it turns into the sun.", facts: [7, 8.65, 10.3, 11.95], hold: 0.56, ...home(14) },
  cream: { name: "cream", title: "Cloud coffee", about: "The cream in her coffee turns out to be a sea of cloud, and the numbers stand on it with long shadows. At the end it is cream again.", facts: [7.5, 9.2, 10.9, 12.6], hold: 0.56, ...home(13.95) },
  redeye: { name: "redeye", title: "Red-eye", about: "An overnight flight, low over the clouds and always towards the moon. We fly out between the letters of every number, and by morning the moon is the sun.", facts: [7.1, 9.35, 11.6, 13.85], hold: 0.5, ...home(15.5) },
  depends: { name: "depends", title: "It depends", about: "One sculpture. What it says depends on where you stand.", facts: [5.5, 7.4, 9.3, 11.2], hold: 0.55, me: [12.65, 14.5], end: 17.2, length: 17.6 },
  second: { name: "second", title: "Second sip", about: "Full moon's numbers and Above the clouds' way home, in one take. The clouds move when you touch them.", facts: [7, 8.65, 10.3], hold: 0.56, ...home(12.9), words: [
    { big: "$65M", head: "more revenue at Walmart", body: "One drug pricing integration did that.\nI also optimized downloads for 3M invoices." },
    { big: "93%", head: "shorter lead time at Intrax", body: "I built a self-service promo code system, so nobody has to wait for an engineer." },
    { big: "AI", head: "doing investment research at Realfast", body: "I built the multi-agent system. Portfolio managers just ask it questions in Slack." },
  ] },
} satisfies Record<string, Cut>;
export type TakeName = keyof typeof cuts;
