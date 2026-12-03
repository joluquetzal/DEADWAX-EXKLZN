// The open crate: a long wooden crate with the divider card, spines and a front lip.
// Items are absolutely positioned along the track so the shop can keep only
// the ones near the viewport in the DOM (long playlists).
import type { Track } from '../data/types';
import { INK } from '../lib/color';
import { h } from './dom';
import type { CardStyle } from './crates';
import { FONT, stickerEl } from './stickers';
import { LIP_STICKERS } from './wall';

export const DIVIDER_W = 150;
export const DIVIDER_MARGIN = 14;
export const SPINE_GAP = 4;

/** delay = entrance stagger in ms, or null when it appears by scrolling. */
export function dividerEl(name: string, cd: CardStyle, left: number, delay: number | null): HTMLElement {
  return h(
    'div',
    {
      class: delay == null ? '' : 'rise',
      style:
        `position:absolute;left:${left + DIVIDER_MARGIN}px;bottom:0;width:${DIVIDER_W}px;height:300px;box-sizing:border-box;` +
        `background:${cd.bg};border:2px solid ${INK};border-radius:8px 8px 0 0;padding:14px 14px 0;` +
        `transform:rotate(-1.5deg);box-shadow:0 3px 6px rgba(0,0,0,0.3);animation-delay:${delay ?? 0}ms`,
    },
    h(
      'div',
      {
        style: `font-family:${cd.font};font-size:${Math.round(cd.fs * 1.4)}px;line-height:1.05;text-transform:${cd.cs};color:${INK}`,
      },
      name,
    ),
  );
}

export interface SpineEl {
  root: HTMLButtonElement;
  /** The moving part: pulled up when picked, hidden while on the wall. */
  inner: HTMLElement;
}

/** A red "SOLD OUT" strip across an unplayable spine. */
function soldOutEl(): HTMLElement {
  return h(
    'span',
    {
      'aria-hidden': 'true',
      style:
        `position:absolute;left:50%;top:34px;width:78px;margin-left:-39px;padding:3px 0;background:#e63b2e;color:#ffffff;` +
        `border:2px solid #ffffff;font:400 11px/1 ${FONT.block};text-align:center;letter-spacing:0.04em;` +
        'transform:rotate(-62deg);filter:drop-shadow(0 2px 2px rgba(0,0,0,0.35))',
    },
    'SOLD OUT',
  );
}

export function spineEl(t: Track, left: number, delay: number | null, onPick: (e: MouseEvent) => void): SpineEl {
  const inner = h(
    'span',
    {
      class: 'spi',
      style:
        `position:absolute;inset:0;box-sizing:border-box;background:${t.c1};color:${t.fg};border:2px solid ${INK};` +
        `border-radius:3px 3px 0 0;box-shadow:inset 0 12px 0 ${t.c2},inset 3px 0 0 rgba(255,255,255,0.25)`,
    },
    h(
      'span',
      {
        style:
          'position:absolute;left:0;right:0;top:20px;bottom:70px;display:flex;align-items:center;justify-content:flex-start;' +
          'gap:8px;writing-mode:vertical-rl;transform:rotate(180deg);white-space:nowrap;overflow:hidden',
      },
      h('span', { style: `font-family:${FONT.block};font-size:13px;line-height:1` }, t.title),
      h('span', { style: 'font-size:10px;line-height:1' }, t.artist),
    ),
  );
  const classes = ['sp'];
  if (delay != null) classes.push('rise');
  if (!t.playable) classes.push('sold');
  const root = h(
    'button',
    {
      class: classes.join(' '),
      'data-cur': 'sp',
      'aria-label': t.playable ? `Pull out ${t.title} by ${t.artist}` : `${t.title} by ${t.artist}: sold out, can't be played here`,
      'aria-disabled': t.playable ? false : 'true',
      style: `pointer-events:auto;position:absolute;left:${left}px;bottom:0;width:${t.spineW}px;height:${t.spineH}px;animation-delay:${delay ?? 0}ms`,
      onclick: onPick,
    },
    inner,
    t.playable ? null : soldOutEl(),
  );
  return { root, inner };
}

/** Dark wood back panel behind the spines. */
export function shelfBackEl(): HTMLElement {
  return h('span', {
    'aria-hidden': 'true',
    class: 'rise-fast',
    style:
      'position:absolute;left:0;right:0;bottom:0;height:262px;z-index:4;' +
      'background:repeating-linear-gradient(90deg,rgba(0,0,0,0.08) 0 2px,transparent 2px 9px),#6b4a24;border-top:4px solid #4a3218',
  });
}

/**
 * The 80 px wooden front lip. With `controls` (the song letters) they are
 * stamped on it; without, it keeps its stickers and "dig gently please" note.
 */
export function shelfLipEl(controls?: HTMLElement): HTMLElement {
  const lip = h('div', {
    class: 'rise-fast',
    style:
      'position:absolute;left:0;right:0;bottom:0;height:80px;z-index:7;box-sizing:border-box;overflow:hidden;' +
      'background:repeating-linear-gradient(180deg,#c99a5b 0 37px,#8f6a38 37px 40px);border-top:3px solid #6b4a24;' +
      'box-shadow:0 -6px 12px rgba(40,12,8,0.35)',
  });
  if (controls) {
    lip.append(controls);
    return lip;
  }
  lip.append(
    h('span', { 'aria-hidden': 'true', style: 'position:absolute;inset:0;display:block' }, ...LIP_STICKERS.map((s) => stickerEl(s).root)),
    h(
      'span',
      {
        style:
          `position:absolute;left:30%;top:20px;background:#fff8e6;border:2px solid ${INK};padding:2px 12px;` +
          `transform:rotate(-2deg);font-family:${FONT.pen};font-weight:600;font-size:23px;color:#14307a`,
      },
      'dig gently please',
    ),
  );
  return lip;
}
