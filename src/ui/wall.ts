// Sticker layout on the wall and the crate's front lip, and the wall's theme palette.
import { CREAM, INK, mix } from '../lib/color';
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

/** The 7 colours wall stickers take from the current album. */
export function themeColors(c1: string, c2: string): string[] {
  return [c2, mix(c1, '#000000', 0.35), mix(c1, '#ffffff', 0.6), CREAM, mix(c2, '#ffffff', 0.45), INK, mix(c2, c1, 0.5)];
}
