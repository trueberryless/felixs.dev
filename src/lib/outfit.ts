/** What a friend wears, drawn around a body with a radius of 22. */
export type Outfit =
  | "flower"
  | "glasses"
  | "headphones"
  | "heart"
  | "party-hat"
  | "santa-hat"
  | "sprout"
  | "tie"
  | "witch-hat";

const SPROUT_MS = 40_000;
const FLOWER_MS = 120_000;

const PETALS = [0, 72, 144, 216, 288]
  .map(
    (turn) =>
      `<circle cx="0" cy="-37" r="3.6" fill="var(--accent)" transform="rotate(${turn} 0 -33)"/>`
  )
  .join("");

const DRAWINGS: Record<Outfit, string> = {
  flower: `<path d="M0-20Q2-26 0-31" fill="none" stroke="currentColor" stroke-width="2.4"/>${PETALS}<circle cx="0" cy="-33" r="2.8" fill="var(--card-bg)"/>`,
  glasses: `<g fill="none" stroke="var(--accent)" stroke-width="1.8"><ellipse cx="-8.4" cy="-2.5" rx="7.2" ry="11"/><ellipse cx="8.4" cy="-2.5" rx="7.2" ry="11"/><path d="M-1.4-4Q0-5.4 1.4-4"/></g>`,
  headphones: `<path d="M-23-1A23.5 23.5 0 0 1 23-1" fill="none" stroke="var(--accent)" stroke-width="3.5"/><rect x="-28" y="-7" width="8" height="15" rx="4" fill="var(--accent)"/><rect x="20" y="-7" width="8" height="15" rx="4" fill="var(--accent)"/>`,
  heart: `<path d="M0-20Q2-25 0-29" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M0-27C-11-35-6-42 0-37C6-42 11-35 0-27Z" fill="oklch(0.68 0.2 10)"/>`,
  "party-hat": `<g transform="rotate(12 0 -20)"><path d="M-9.5-17Q0-13.5 9.5-17L1.2-38Q0-40-1.2-38Z" fill="var(--accent)"/><circle cx="0" cy="-39" r="3.6" fill="currentColor"/></g>`,
  "santa-hat": `<path d="M-15-15C-13-33 2-38 17-29Q22-26 23-19Q15-25 13-16Z" fill="#d8403a"/><path d="M-15.5-15.5Q0-23 14.5-15.5" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="6"/><circle cx="20.5" cy="-18" r="4.6" fill="#fff"/>`,
  sprout: `<path d="M0-20Q1-25 0-29" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M0-28C-3-36-11-36-12-34C-11-28-4-26 0-28ZM0-28C3-36 11-36 12-34C11-28 4-26 0-28Z" fill="var(--accent)"/>`,
  tie: `<path d="M-3.2 9H3.2L2 12.5L4.2 20L0 23L-4.2 20L-2 12.5Z" fill="var(--accent)"/>`,
  "witch-hat": `<g transform="rotate(-7 0 -18)"><path d="M-10-17L-1-41Q3-44 5-39L10-17Z" fill="oklch(0.55 0.17 300)"/><path d="M-10.4-19Q0-16 10.4-19L9.4-23Q0-20-9-23Z" fill="var(--accent)"/><ellipse cx="0" cy="-16.5" rx="19" ry="3.8" fill="oklch(0.55 0.17 300)"/></g>`,
};

const ON_HEAD: Record<string, Outfit> = {
  "/events": "party-hat",
  "/music": "headphones",
};
const ELSEWHERE: Record<string, Outfit> = {
  "/books": "glasses",
  "/resume": "tie",
};

/** Dresses a friend for the page, the season and how long it has lived. */
export function getOutfits(path: string, now: Date, born: number): Outfit[] {
  const page = path.replace(/\/$/, "");
  const outfits: Outfit[] = [];
  const elsewhere = ELSEWHERE[page];
  if (elsewhere) outfits.push(elsewhere);

  const age = now.getTime() - born;
  const onHead = ON_HEAD[page];
  const seasonal = getSeasonal(now);
  if (onHead) outfits.push(onHead);
  else if (seasonal) outfits.push(seasonal);
  else if (age > FLOWER_MS) outfits.push("flower");
  else if (age > SPROUT_MS) outfits.push("sprout");
  return outfits;
}

/** For a few days a year. On all others they grow something of their own. */
function getSeasonal(now: Date): Outfit | undefined {
  const day = (now.getMonth() + 1) * 100 + now.getDate();
  if (day === 1231 || day === 101) return "party-hat";
  if (day >= 1201) return "santa-hat";
  if (day >= 1025 && day <= 1031) return "witch-hat";
  if (day === 214) return "heart";
  return undefined;
}

export function drawOutfits(outfits: Outfit[]): string {
  return outfits.map((outfit) => `<g>${DRAWINGS[outfit]}</g>`).join("");
}
