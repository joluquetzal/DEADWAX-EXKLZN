// Sticker layout on the wall and the crate's front lip, and the wall's theme palette.
import { CREAM, INK, hsl, hueSat, lum, wallField } from '../lib/color';
import { rnd } from '../lib/rand';
import { RECIPE_COUNT, stk, type Sticker } from './stickers';

export interface WallSticker extends Sticker {
  /** Index into the theme palette. */
  ti: number;
  /** Pop stagger in ms. */
  delay: number;
}

const WALL_POS: [string, string][] = [];
// A row along the top of the wall…
for (let i = 0; i < 12; i++) {
  WALL_POS.push([`${(3 + i * 8.1 + rnd(i) * 3).toFixed(1)}%`, `${Math.round(76 + rnd(i + 40) * 28)}px`]);
}
// …a cluster on the left…
for (let i = 0; i < 6; i++) {
  WALL_POS.push([
    `${(2 + (i % 3) * 8.5 + rnd(i + 70) * 3).toFixed(1)}%`,
    `${Math.round(160 + Math.floor(i / 3) * 110 + rnd(i + 80) * 30)}px`,
  ]);
}
// …and one on the right.
for (let i = 0; i < 6; i++) {
  WALL_POS.push([
    `${(75 + (i % 3) * 7.5 + rnd(i + 90) * 2).toFixed(1)}%`,
    `${Math.round(140 + Math.floor(i / 3) * 90 + rnd(i + 95) * 24)}px`,
  ]);
}

export const WALL_STICKERS: WallSticker[] = WALL_POS.map(([x, y], i) => ({
  ...stk(Math.floor(rnd(i + 3) * RECIPE_COUNT), x, y, 0.75 + rnd(i + 99) * 0.4, Math.round(rnd(i + 7) * 50 - 25)),
  ti: (i * 3) % 7,
  delay: i * 35,
}));

export const LIP_STICKERS: Sticker[] = [
  stk(2, '2%', '6px', 0.8, -10),
  stk(6, '14%', '22px', 0.9, 8),
  stk(16, '56%', '20px', 0.85, -6),
  stk(13, '72%', '4px', 0.85, 10),
  stk(1, '86%', '22px', 0.85, -8),
];

/**
 * The 7 colours wall stickers take from the current album: they contrast with the
 * wall. Hues around the opposite of the album colour, and the opposite brightness:
 * deep inks on a light wall, bright neon on a dark one. A grey album gets reds.
 */
export function themeColors(c1: string): string[] {
  const [h1, s1] = hueSat(c1);
  const light = lum(wallField(c1)) > 0.24;
  const base = s1 < 0.12 ? 10 : h1 + 180;
  const L = light ? [0.34, 0.26, 0.4, 0.3] : [0.62, 0.7, 0.58, 0.74];
  const S = light ? 0.8 : 0.95;
  return [
    hsl(base, S, L[0]),
    hsl(base - 40, S, L[1]),
    hsl(base + 40, S, L[2]),
    light ? INK : CREAM,
    hsl(base + 80, S, L[3]),
    light ? hsl(base, S, 0.2) : '#ffffff',
    hsl(base - 80, S, L[1]),
  ];
}
