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

/**
 * Stickers that pop onto the wall the shelf leaves free in the crate view.
 * `at` says where px counts from: the shop's left edge (l), the centred 1280
 * stage frame's left edge (c), or the shop's right edge (r). Ones that would
 * land on the crate, the record, the caption, the player or the dig note are
 * left out (see Shop.switchSteps).
 */
export interface CoverSticker extends Sticker {
  ti: number;
  at: 'l' | 'c' | 'r';
  px: number;
  py: number;
}

const COVER_POS: [number, number, number, number, CoverSticker['at']][] = [
  // [recipe, x, y, rotation, from]
  [2, 36, 470, -6, 'l'],
  [12, 150, 520, 10, 'l'],
  [16, 40, 600, 8, 'l'],
  [4, 160, 630, -8, 'l'],
  [10, 240, 548, -8, 'c'],
  [14, 370, 600, 6, 'c'],
  [3, 480, 552, -4, 'c'],
  [11, 290, 652, 6, 'c'],
  [18, 460, 724, 5, 'c'],
  [1, 610, 790, -6, 'c'],
  [15, 760, 724, 8, 'c'],
  [0, 530, 846, -4, 'c'],
  [9, 690, 850, 6, 'c'],
  [19, 850, 808, -8, 'c'],
  [7, 110, 230, 10, 'r'],
  [17, 140, 400, -6, 'r'],
  [6, 100, 540, 8, 'r'],
];

export const COVER_STICKERS: CoverSticker[] = COVER_POS.map(([k, px, py, r, at], i) => ({
  ...stk(k, '0px', '0px', 0.85, r),
  ti: (i * 5 + 2) % 7,
  at,
  px,
  py,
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
