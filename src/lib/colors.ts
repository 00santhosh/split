/**
 * Person colours. Each person has a colour pair used for their gradient (selected chips, avatar rings,
 * share image). Both ends keep white text above 4.5:1. The first four follow the app's accents:
 * blue, pink, orange, green. None is violet, so people never look like the "Split" chip.
 */
export const PERSON_GRADIENTS: [string, string][] = [
  ["#1d4ed8", "#2563eb"], // blue
  ["#be185d", "#db2777"], // pink
  ["#b83c0b", "#c2410c"], // orange
  ["#0e7a4d", "#15803d"], // green
  ["#0b5e58", "#0f766e"], // teal
  ["#991b1b", "#b91c1c"], // red
  ["#854d0e", "#a16207"], // amber
  ["#075985", "#0369a1"], // sky
  ["#86198f", "#a21caf"], // fuchsia
  ["#334155", "#475569"], // slate
];

export const PERSON_COLORS = PERSON_GRADIENTS.map(([, to]) => to);

/** Violet used for anything shared ("Split", "By share"). Matches the brand gradient. */
export const SPLIT_COLOR = "#5b4ad9";
export const SPLIT_GRADIENT: [string, string] = ["#4f3fd6", "#6d5cf0"];
export const UNTAGGED_COLOR = "#9aa0a6";

function hue(colorIndex: number) {
  // Beyond the palette: walk the hue wheel by the golden angle, avoiding the violet range.
  let h = (colorIndex * 137.508) % 360;
  if (h > 240 && h < 290) h = (h + 60) % 360;
  return h.toFixed(0);
}

export function personColor(colorIndex: number): string {
  if (colorIndex < PERSON_COLORS.length) return PERSON_COLORS[colorIndex];
  return `hsl(${hue(colorIndex)} 70% 36%)`;
}

export function personGradient(colorIndex: number): [string, string] {
  if (colorIndex < PERSON_GRADIENTS.length) return PERSON_GRADIENTS[colorIndex];
  return [`hsl(${hue(colorIndex)} 75% 30%)`, `hsl(${hue(colorIndex)} 70% 36%)`];
}

/** CSS background for a person's gradient. */
export function gradientCss([from, to]: [string, string]) {
  return `linear-gradient(135deg, ${from} 0%, ${to} 100%)`;
}

/** Lowest colour index not used by the given people, so two people never share a colour. */
export function nextColorIndex(used: number[]): number {
  let i = 0;
  while (used.includes(i)) i++;
  return i;
}

/* ---------- 3D avatars (Microsoft Fluent Emoji, MIT licence) ---------- */

export const AVATARS = [
  "p01", "p02", "p03", "p04", "p05", "p06", "p07", "p08",
  "p09", "p10", "p11", "p12", "p13", "p14", "p15", "p16",
  "f01", "f02", "f03", "f04",
].map((id) => `/3d/${id}.webp`);

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** The avatar picture for a person. People saved before avatars existed get a stable one from their id. */
export function avatarSrc(person: { id: string; avatar?: number }): string {
  const i = person.avatar ?? hash(person.id) % 16;
  return AVATARS[((i % AVATARS.length) + AVATARS.length) % AVATARS.length];
}

/** First human avatar nobody else uses yet. */
export function nextAvatar(used: (number | undefined)[]): number {
  for (let i = 0; i < 16; i++) if (!used.includes(i)) return i;
  return used.length % 16;
}
