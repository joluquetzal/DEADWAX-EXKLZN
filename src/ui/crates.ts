// Crates on the floor: milk crates and wooden slat crates, divider cards, front record.
import type { Playlist } from '../data/types';
import { INK } from '../lib/color';
import { rnd } from '../lib/rand';
import { h } from './dom';
import { FONT, RECIPE_COUNT, stickerEl, stk } from './stickers';

export const CRATE_W = 250;
export const CRATE_GAP = 28;

export interface CardStyle {
  bg: string;
  font: string;
  fs: number;
  cs: string;
}

const CARDS: CardStyle[] = [
  { bg: '#d8b07a', font: FONT.block, fs: 17, cs: 'uppercase' },
  { bg: '#ff8c3a', font: FONT.marker, fs: 22, cs: 'none' },
  { bg: '#f7d046', font: FONT.marker, fs: 22, cs: 'none' },
  { bg: '#c9a06a', font: FONT.block, fs: 17, cs: 'uppercase' },
  { bg: '#ff9fbf', font: FONT.marker, fs: 22, cs: 'none' },
  { bg: '#9fd88a', font: FONT.marker, fs: 22, cs: 'none' },
];
const TILT = [-2, 1.5, -1, 2, -1.5, 1];

interface CrateKind {
  milk: boolean;
  col?: string;
  rim?: string;
  bord?: string;
}
const CRATE: CrateKind[] = [
  { milk: true, col: '#c8322a', rim: '#e04a40', bord: '#7d1a14' },
  { milk: false },
  { milk: true, col: '#8d9196', rim: '#a7abb0', bord: '#4c5055' },
  { milk: false },
  { milk: true, col: '#2f6fb3', rim: '#4a8ad0', bord: '#1b4170' },
  { milk: false },
];
const SLEEVES = ['#f2efe6', '#1a1a1a', '#d8d2c4', '#e9e2cf'];

export function cardFor(index: number): CardStyle {
  return CARDS[index % CARDS.length];
}

function milkBody(c: CrateKind, height = 140): HTMLElement {
  const holes = Array.from({ length: 10 }, () =>
    h('span', {
      style: 'display:block;border-radius:6px;background:rgba(0,0,0,0.32);box-shadow:inset 0 3px 0 rgba(0,0,0,0.25)',
    }),
  );
  return h(
    'span',
    {
      style:
        `position:absolute;left:0;right:0;bottom:0;height:${height}px;box-sizing:border-box;background:${c.col};` +
        `border:3px solid ${c.bord};border-radius:10px 10px 6px 6px;box-shadow:0 8px 0 rgba(40,12,8,0.45)`,
    },
    h('span', {
      'aria-hidden': 'true',
      style: `position:absolute;left:0;right:0;top:0;height:16px;background:${c.rim};border-bottom:3px solid ${c.bord};border-radius:7px 7px 0 0`,
    }),
    h(
      'span',
      {
        'aria-hidden': 'true',
        style:
          'position:absolute;left:14px;right:14px;top:32px;bottom:16px;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px',
      },
      ...holes,
    ),
  );
}

/** Where the wooden crate's three stickers go: x, y, scale. */
type Spots = [string, string, number][];
const FLOOR_SPOTS: Spots = [
  ['8%', '12px', 0.75],
  ['62%', '8px', 0.7],
  ['36%', '62px', 0.8],
];
/** In the crate view the duct tape runs across the top, so the stickers sit below it. */
const VIEW_SPOTS: Spots = [
  ['4%', '80px', 0.8],
  ['28%', '88px', 0.75],
  ['50%', '80px', 0.8],
];

function woodBody(k: number, height = 140, spots = FLOOR_SPOTS): HTMLElement {
  const stickers = spots.map(([x, y, sc], j) =>
    stickerEl(
      stk(Math.floor(rnd(k * 17 + j * 5 + 200) * RECIPE_COUNT), x, y, sc, Math.round(rnd(k * 11 + j + 300) * 40 - 20)),
    ).root,
  );
  return h(
    'span',
    {
      style:
        `position:absolute;left:0;right:0;bottom:0;height:${height}px;box-sizing:border-box;overflow:hidden;` +
        'background:repeating-linear-gradient(180deg,#c99a5b 0 43px,#8f6a38 43px 46px);border:3px solid #6b4a24;' +
        'border-radius:3px 3px 6px 6px;box-shadow:0 8px 0 rgba(40,12,8,0.45)',
    },
    h('span', { 'aria-hidden': 'true', style: 'position:absolute;inset:0;display:block' }, ...stickers),
  );
}

/** The crate's front panel for the crate view: the same kind and stickers as on the floor. */
export function crateFrontEl(pl: Playlist, height: number): HTMLElement {
  const kind = CRATE[pl.index % CRATE.length];
  return kind.milk ? milkBody(kind, height) : woodBody(pl.index, height, VIEW_SPOTS);
}

export interface CrateEl {
  root: HTMLButtonElement;
  /** The front record (lifted on hover, pulled up when opening). */
  face: HTMLElement;
}

/** The record standing at the front: the first one that can be played. */
export function frontIndex(pl: Playlist): number {
  const i = pl.tracks.findIndex((t) => t.playable);
  return i < 0 ? 0 : i;
}

/**
 * left = x along the floor's track; delay = entrance stagger in ms, or null
 * for no entrance (already on the floor, or scrolled into view).
 */
export function crateEl(pl: Playlist, left: number, delay: number | null, onOpen: (e: MouseEvent) => void): CrateEl {
  const k = pl.index;
  const front = pl.tracks[frontIndex(pl)];
  const cd = cardFor(k);
  const kind = CRATE[k % CRATE.length];

  // About 10 tightly packed sleeve edges behind the front record, some plain sleeves.
  // Only a 3 px sliver of each shows, so they take the album colour, not the cover
  // image (10 fewer images per crate to load and paint).
  const edges = Array.from({ length: 10 }, (_, j) => {
    const r = pl.tracks[(10 - j) % pl.tracks.length];
    const art = j % 3 === 1 ? SLEEVES[(j + k) % SLEEVES.length] : r.c1;
    const dx = Math.round(rnd(k * 31 + j) * 6 - 3);
    const rot = (rnd(k * 13 + j + 7) * 1.2 - 0.6).toFixed(2);
    return h('span', {
      'aria-hidden': 'true',
      style:
        `position:absolute;left:12px;right:12px;top:${50 + j * 3.2}px;height:226px;box-sizing:border-box;` +
        `border:2px solid ${INK};background:${art};box-shadow:inset 0 2px 0 rgba(255,255,255,0.5);` +
        `transform:translateX(${dx}px) rotate(${rot}deg)`,
    });
  });

  const card = h(
    'span',
    {
      style:
        `position:absolute;left:14px;top:0;max-width:74%;box-sizing:border-box;background:${cd.bg};color:${INK};` +
        `border:2px solid ${INK};border-radius:6px 6px 0 0;padding:7px 14px 16px;` +
        `transform:rotate(${TILT[k % TILT.length]}deg);box-shadow:0 3px 5px rgba(0,0,0,0.3)`,
    },
    h('span', { style: `display:block;font-family:${cd.font};font-size:${cd.fs}px;line-height:1.05;text-transform:${cd.cs}` }, pl.name),
  );

  const face = h(
    'span',
    {
      class: 'face',
      style:
        `position:absolute;left:12px;right:12px;top:84px;height:226px;box-sizing:border-box;border:3px solid ${INK};` +
        `background:${front.art};box-shadow:inset 0 3px 0 rgba(255,255,255,0.5),0 4px 8px rgba(0,0,0,0.4)`,
    },
    h(
      'span',
      { style: `position:absolute;left:9px;top:9px;max-width:150px;background:#fff8e6;border:2px solid ${INK};padding:4px 7px` },
      h('span', { style: `display:block;font-family:${FONT.marker};font-size:15px;line-height:1.05` }, front.title),
      h('span', { style: 'display:block;font-size:10px;margin-top:2px' }, front.artist),
    ),
    h(
      'span',
      {
        style: `position:absolute;right:8px;top:10px;background:#ffd23f;border:2px solid ${INK};padding:1px 7px;transform:rotate(6deg);font-family:${FONT.marker};font-size:13px`,
      },
      front.side,
    ),
  );

  const root = h(
    'button',
    {
      class: delay == null ? 'crate' : 'crate rise',
      'data-cur': 'crate',
      'data-label': 'OPEN',
      'aria-label': `Open the ${pl.name} crate. Front record: ${front.title} by ${front.artist}`,
      style: `pointer-events:auto;position:absolute;left:${left}px;bottom:0;width:${CRATE_W}px;height:310px;animation-delay:${delay ?? 0}ms`,
      onclick: onOpen,
    },
    ...edges,
    card,
    face,
    kind.milk ? milkBody(kind) : woodBody(k),
  );
  return { root, face };
}
