// Die-cut stickers: recipes, shapes and the element builder (prototype REC, SHAPE, stk).
import { h } from './dom';

export const FONT = {
  marker: "'Permanent Marker',cursive",
  block: "'Archivo Black',sans-serif",
  mono: "'DM Mono',monospace",
  pen: "'Caveat',cursive",
};

const DISC_PATTERN =
  'radial-gradient(circle,#e63b2e 0 18%,#141210 19% 28%,#3a3330 29% 31%,#141210 32% 44%,#3a3330 45% 47%,#141210 48%)';
const CHECK = 'repeating-conic-gradient(#141210 0 25%,#ffffff 0 50%) 0 0/14px 14px';
const STRIPES = 'repeating-linear-gradient(-45deg,#f2c14e 0 8px,#ffb347 8px 16px)';

type ShapeName = 'circle' | 'pill' | 'rect' | 'round' | 'burst' | 'star' | 'bolt' | 'tag';

interface Recipe {
  shape: ShapeName;
  w: number;
  h: number;
  bg: string;
  fg?: string;
  text: string;
  fs?: number;
  font?: string;
  ls?: string;
  /** A pattern background: never re-themed on the wall. */
  pat?: boolean;
}

const REC: Recipe[] = [
  { shape: 'circle', w: 56, h: 56, bg: DISC_PATTERN, text: '', pat: true },
  { shape: 'pill', w: 96, h: 38, bg: '#f2c14e', text: 'NO SKIPS', fs: 13 },
  { shape: 'burst', w: 76, h: 76, bg: '#e63b2e', fg: '#ffffff', text: 'STAFF\nPICK', fs: 12 },
  { shape: 'circle', w: 58, h: 58, bg: '#1d4fa0', fg: '#ffffff', text: '33\nRPM', fs: 14 },
  { shape: 'star', w: 70, h: 70, bg: '#ffd23f', text: '' },
  { shape: 'rect', w: 120, h: 34, bg: '#141210', fg: '#f2c14e', text: 'B-SIDES ONLY', fs: 11, ls: '0.04em' },
  { shape: 'circle', w: 42, h: 42, bg: '#ffffff', fg: '#e63b2e', text: 'VG+', fs: 12 },
  { shape: 'round', w: 52, h: 52, bg: CHECK, text: '', pat: true },
  { shape: 'bolt', w: 46, h: 66, bg: '#ffd23f', text: '' },
  { shape: 'circle', w: 100, h: 56, bg: '#2f8f5b', fg: '#ffffff', text: 'DIG\nDEEPER', font: FONT.marker, fs: 17 },
  { shape: 'round', w: 64, h: 50, bg: '#ff9fbf', text: 'HI-FI', fs: 15 },
  { shape: 'rect', w: 114, h: 40, bg: '#fff8e6', fg: '#14307a', text: 'play it again', font: FONT.pen, fs: 25 },
  { shape: 'circle', w: 46, h: 46, bg: '#e63b2e', fg: '#ffffff', text: '45', fs: 18 },
  { shape: 'circle', w: 70, h: 70, bg: '#14307a', fg: '#f2c14e', text: 'CRATE\nDIGGERS\nCLUB', fs: 9 },
  { shape: 'burst', w: 60, h: 60, bg: '#ff9fbf', text: 'RARE', fs: 12 },
  { shape: 'rect', w: 98, h: 34, bg: STRIPES, text: 'MIXTAPE', fs: 13, pat: true },
  { shape: 'tag', w: 86, h: 36, bg: '#2f8f5b', fg: '#ffffff', text: 'NEW IN', fs: 13 },
  { shape: 'rect', w: 128, h: 30, bg: '#ff7a45', text: 'HANDLE WITH CARE', font: FONT.mono, fs: 11 },
  { shape: 'circle', w: 64, h: 64, bg: '#141210', fg: '#ff9fbf', text: 'LOUD\nIS\nGOOD', fs: 11 },
  { shape: 'circle', w: 86, h: 48, bg: '#8ec5e8', fg: '#14307a', text: 'side A', font: FONT.marker, fs: 18 },
];

export const RECIPE_COUNT = REC.length;

/** A star/burst polygon: n points, inner radius in %, start angle. */
function poly(n: number, inner: number, start: number): string {
  const p: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = start + (Math.PI * i) / n;
    const r = i % 2 ? inner : 50;
    p.push(`${(50 + r * Math.cos(a)).toFixed(1)}% ${(50 + r * Math.sin(a)).toFixed(1)}%`);
  }
  return `polygon(${p.join(',')})`;
}

const SHAPE: Record<ShapeName, { clip: string; rad: string }> = {
  circle: { clip: 'none', rad: '50%' },
  pill: { clip: 'none', rad: '999px' },
  rect: { clip: 'none', rad: '3px' },
  round: { clip: 'none', rad: '12px' },
  burst: { clip: poly(12, 40, 0), rad: '0' },
  star: { clip: poly(5, 22, -Math.PI / 2), rad: '0' },
  bolt: { clip: 'polygon(42% 0,88% 0,62% 40%,92% 40%,22% 100%,42% 56%,10% 56%)', rad: '0' },
  tag: { clip: 'polygon(16% 0,100% 0,100% 100%,16% 100%,0 50%)', rad: '3px' },
};

export interface Sticker {
  x: string;
  y: string;
  w: number;
  h: number;
  r: number;
  bg: string;
  fg: string;
  pat: boolean;
  clip: string;
  rad: string;
  text: string;
  font: string;
  fs: number;
  ls: string;
  pad: number;
}

/** Sticker from recipe k (wraps), placed at x/y, scaled and rotated. */
export function stk(k: number, x: string, y: string, scale: number, rot: number): Sticker {
  const r = REC[((k % REC.length) + REC.length) % REC.length];
  const sh = SHAPE[r.shape];
  return {
    x,
    y,
    w: Math.round(r.w * scale),
    h: Math.round(r.h * scale),
    r: rot,
    bg: r.bg,
    fg: r.fg ?? '#141210',
    pat: !!r.pat,
    clip: sh.clip,
    rad: sh.rad,
    text: r.text,
    font: r.font ?? FONT.block,
    fs: Math.max(7, Math.round((r.fs ?? 12) * scale)),
    ls: r.ls ?? '0',
    pad: scale < 0.75 ? 3 : 4,
  };
}

export interface StickerEl {
  root: HTMLElement;
  /** Wrapper that carries the pop animation. */
  pop: HTMLElement;
  /** The coloured face (re-themed on the wall). */
  face: HTMLElement;
}

/** White die-cut border, then the coloured face. */
export function stickerEl(s: Sticker, shadow = 0.35, popDelay?: number): StickerEl {
  const face = h(
    'span',
    {
      style:
        `position:absolute;inset:${s.pad}px;background:${s.bg};color:${s.fg};clip-path:${s.clip};` +
        `border-radius:${s.rad};display:flex;align-items:center;justify-content:center;text-align:center;` +
        `font-family:${s.font};font-size:${s.fs}px;line-height:0.95;letter-spacing:${s.ls};` +
        `white-space:pre-line;overflow:hidden;transition:background-color 1.1s var(--ease),color .8s`,
    },
    s.text,
  );
  const pop = h(
    'span',
    { style: `position:absolute;inset:0;display:block${popDelay != null ? `;animation-delay:${popDelay}ms` : ''}` },
    h('span', { style: `position:absolute;inset:0;background:#ffffff;clip-path:${s.clip};border-radius:${s.rad}` }),
    face,
  );
  const root = h(
    'span',
    {
      style:
        `position:absolute;left:${s.x};top:${s.y};width:${s.w}px;height:${s.h}px;` +
        `transform:rotate(${s.r}deg);filter:drop-shadow(0 2px 2px rgba(0,0,0,${shadow}))`,
    },
    pop,
  );
  return { root, pop, face };
}
