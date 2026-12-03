// Album colours: the prototype's palette (fallback when a cover can't be
// sampled), generated cover patterns, and colours derived from a sampled cover.
import { INK, lum, mix } from './color';

/** [album colour, accent, text on album colour] */
export const PAL: [string, string, string][] = [
  ['#1d2b64', '#f2c14e', '#ffffff'], ['#7b1e3a', '#f4a6b8', '#ffffff'], ['#145340', '#c8e6a0', '#ffffff'],
  ['#f2c14e', '#e63b2e', '#141210'], ['#f4a6b8', '#1d2b64', '#141210'], ['#a8d8ea', '#ff7a45', '#141210'],
  ['#ff7a45', '#141210', '#141210'], ['#3b2f6b', '#8ec5e8', '#ffffff'], ['#e8dcc4', '#b3261e', '#141210'],
  ['#0f3d56', '#ffd23f', '#ffffff'], ['#b3261e', '#fff8e6', '#ffffff'], ['#2b2b2b', '#ff8fb1', '#ffffff'],
  ['#c8e6a0', '#145340', '#141210'],
];

/** Generated cover patterns (CSS backgrounds) from two colours. */
export const ARTS: ((a: string, b: string) => string)[] = [
  (a, b) => `radial-gradient(circle at 32% 66%,${b} 0 21%,transparent 22%),${a}`,
  (a, b) => `repeating-linear-gradient(135deg,${a} 0 18px,${b} 18px 36px)`,
  (a, b) => `linear-gradient(180deg,${a} 0 58%,${b} 58% 64%,${a} 64% 70%,${b} 70%)`,
  (a, b) => `conic-gradient(from 90deg at 58% 62%,${b} 0 25%,${a} 0)`,
  (a, b) => `repeating-radial-gradient(circle at 72% 78%,${a} 0 14px,${b} 14px 28px)`,
  (a, b) => `radial-gradient(circle,${b} 0 4px,transparent 5px) 0 0/22px 22px,${a}`,
];

export function paletteFor(seed: number): [string, string, string] {
  return PAL[seed % PAL.length];
}

/** The cover image, center-cropped to a square, over the album colour. */
export function coverArt(url: string, base: string): string {
  return `url("${url.replace(/"/g, '%22')}") center / cover no-repeat, ${base}`;
}

/** Accent and text colour for a colour sampled from a cover. */
export function deriveColors(c1: string): { c1: string; c2: string; fg: string } {
  const light = lum(c1) > 0.24;
  return {
    c1,
    c2: light ? mix(c1, '#000000', 0.55) : mix(c1, '#ffffff', 0.62),
    fg: light ? INK : '#ffffff',
  };
}
