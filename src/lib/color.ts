// Colour helpers from the prototype (`mix`, `lum`, `onC`).

export const INK = '#141210';
export const CREAM = '#fff8e6';
export const WALL_BASE = '#ece6da';

function toRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function toHex(rgb: number[]): string {
  return (
    '#' +
    rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
  );
}

/** Linear mix of two hex colours, t = 0 → a, t = 1 → b. */
export function mix(a: string, b: string, t: number): string {
  const x = toRgb(a);
  const y = toRgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}

/** Relative luminance (WCAG). */
export function lum(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Ink colour that reads on the given background. */
export function onColor(hex: string): string {
  return lum(hex) > 0.24 ? INK : CREAM;
}

/** Wall colour for an album colour. */
export function wallField(albumColor: string): string {
  return mix(WALL_BASE, albumColor, 0.72);
}
