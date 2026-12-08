/**
 * Person colours. Index 0 and 1 are the brand blue and coral; the rest are picked to stay distinct
 * from each other, from the split violet and from the untagged grey, in light and dark mode.
 */
export const PERSON_COLORS = [
  "#2f6fed", // blue
  "#f0603f", // coral
  "#1a9a6c", // green
  "#d99a0b", // amber
  "#d4407f", // pink
  "#0e94a8", // teal
  "#8b5e34", // brown
  "#6d8f1f", // olive
  "#c2410c", // rust
  "#4f46e5", // indigo
];

export const SPLIT_COLOR = "#7b5cf0";
export const UNTAGGED_COLOR = "#9aa0a6";

export function personColor(colorIndex: number): string {
  if (colorIndex < PERSON_COLORS.length) return PERSON_COLORS[colorIndex];
  // Beyond the palette: walk the hue wheel by the golden angle, avoiding the violet range.
  let hue = (colorIndex * 137.508) % 360;
  if (hue > 240 && hue < 290) hue = (hue + 60) % 360;
  return `hsl(${hue.toFixed(0)} 65% 48%)`;
}

/** Lowest colour index not used by the given people, so two people never share a colour. */
export function nextColorIndex(used: number[]): number {
  let i = 0;
  while (used.includes(i)) i++;
  return i;
}
