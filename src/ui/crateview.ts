// The crate view ("Covers"): the open crate stands on the wall, seen straight on,
// covers facing you. The front record stands high out of the crate and sways;
// scrolling lifts it out and drops it in at the back, and the others move up one.
// The crate is the same one as on the floor, with its name on duct tape.
import type { Playlist, Track } from '../data/types';
import { crateFrontEl } from './crates';
import { h } from './dom';

/** Crate front, in shop pixels. */
export const CV_W = 350;
const CV_H = 150;
/** The crate's centre is this far from the shop's right edge. */
export const CV_RIGHT = 340;
/** Bottom of the crate front (shop y). */
export const CV_BOTTOM = 556;

/** Cover size, how far it stands in the crate, and how many show behind the front one. */
const S = 236;
const BASE = 22;
const PEEKS = 4;
/** How high the front record goes when it is lifted out. */
const HIGH = -236;

const P = 'perspective(800px) ';
const side = (k: number): number => (k % 2 ? -1 : 1);
/** The k-th record behind the front one: close together, alternating a little left and right. */
const peek = (k: number): string =>
  `${P}translate(${side(k) * (1 + k * 2)}px,${-k * 8}px) rotate(${side(k) * k * 0.6}deg) scale(${1 - k * 0.025})`;
const LIFT = `${P}translateY(-112px) rotate(-2deg)`;
const OVER = `${P}translateY(-128px) rotate(-3deg)`;
const HI = `${P}translateY(${HIGH}px) rotate(3deg)`;
const EASE = 'cubic-bezier(.3,.7,.4,1)';

const reduced = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
const D = (ms: number): number => (reduced() ? 1 : ms);

export class CrateView {
  readonly root: HTMLElement;
  private readonly anchor: HTMLElement;
  /** Records behind the front one. */
  private readonly pk: HTMLElement;
  /** The front record. */
  private readonly fr: HTMLElement;
  private crate: HTMLElement | null = null;
  private tag: HTMLElement | null = null;
  private cur: HTMLElement | null = null;
  private plId = '';
  private list: Track[] = [];
  private i = 0;
  private busy = false;
  private queued = 0;
  /** Bumped by show(): a step still animating stops touching the records. */
  private gen = 0;

  constructor(private readonly onPick: (t: Track, e: MouseEvent) => void) {
    this.pk = h('div', { class: 'cv-peeks' });
    this.fr = h('div', { class: 'cv-front' });
    this.anchor = h(
      'div',
      { class: 'cv-anchor', style: `left:${CV_W / 2 - S / 2}px;top:${CV_BOTTOM - BASE - S}px;width:${S}px;height:${S}px` },
      this.pk,
      this.fr,
    );
    this.root = h('div', { class: 'crate-view' }, this.anchor);
    this.root.hidden = true;
  }

  /** The record at the front. */
  get front(): Track | undefined {
    return this.list.length ? this.at(this.i) : undefined;
  }

  /** Fill the crate with `list`, `start` at the front. */
  show(pl: Playlist, list: Track[], start: number): void {
    if (pl.id !== this.plId) {
      this.plId = pl.id;
      this.tag = h('span', { class: 'cv-tag' });
      const crate = h(
        'div',
        { class: 'cv-crate', style: `top:${CV_BOTTOM - CV_H}px;width:${CV_W}px;height:${CV_H}px` },
        crateFrontEl(pl, CV_H),
        h('span', { class: 'duct' }, h('b', {}, pl.name)),
        this.tag,
      );
      if (this.crate) this.crate.replaceWith(crate);
      else this.root.append(crate);
      this.crate = crate;
    }
    this.list = list;
    this.i = start;
    this.redraw();
  }

  /** Draw the records again without animating (a record turned SOLD OUT). */
  redraw(): void {
    this.gen++;
    this.busy = false;
    this.queued = 0;
    this.fr.replaceChildren();
    this.peeks();
    if (this.list.length) this.placeFront();
    this.count();
  }

  /** Flip forward (1) or back (-1). While a flip runs, the latest one asked for waits. */
  async step(d: number): Promise<void> {
    if (this.list.length < 2) return;
    if (this.busy) {
      this.queued = d;
      return;
    }
    this.busy = true;
    const g = this.gen;
    try {
      await this.cycle(d, g);
    } catch {
      /* an animation was cancelled */
    }
    if (g !== this.gen) return;
    this.busy = false;
    const q = this.queued;
    this.queued = 0;
    if (q) void this.step(q);
  }

  private at(i: number): Track {
    const n = this.list.length;
    return this.list[((i % n) + n) % n];
  }

  private count(): void {
    const n = this.list.length;
    if (this.tag) this.tag.textContent = n ? `${((this.i % n) + n) % n + 1} of ${n}` : '';
  }

  private coverEl(t: Track): HTMLElement {
    return h(
      'span',
      { class: t.playable ? 'cv-cover' : 'cv-cover sold', style: `background:${t.art}` },
      h('span', { class: 'cv-label' }, h('b', {}, t.title), h('i', {}, t.artist)),
      t.playable ? null : h('span', { class: 'cv-sold' }, 'SOLD OUT'),
    );
  }

  /** A record; the front one is a button that plays it. */
  private slot(t: Track, front: boolean): HTMLElement {
    if (!front) return h('div', { class: 'cv-slot' }, this.coverEl(t));
    return h(
      'button',
      {
        class: 'cv-slot cv-pick',
        'data-cur': t.playable ? 'crate' : 'sp',
        'data-label': 'PLAY',
        'aria-label': t.playable ? `Play ${t.title} by ${t.artist}` : `${t.title} by ${t.artist}: sold out, can't be played here`,
        'aria-disabled': t.playable ? false : 'true',
        onclick: (e: MouseEvent) => this.onPick(t, e),
      },
      this.coverEl(t),
    );
  }

  private peeks(): HTMLElement[] {
    this.pk.replaceChildren();
    const els: HTMLElement[] = [];
    const n = Math.min(PEEKS, this.list.length - 1);
    for (let k = n; k >= 1; k--) {
      const s = this.slot(this.at(this.i + k), false);
      s.style.transform = peek(k);
      s.style.filter = `brightness(${1 - k * 0.07})`;
      this.pk.append(s);
      els[k] = s;
    }
    return els;
  }

  private placeFront(): HTMLElement {
    const s = this.slot(this.at(this.i), true);
    s.style.transform = LIFT;
    if (!reduced()) s.classList.add('bob');
    this.fr.append(s);
    this.cur = s;
    return s;
  }

  private async cycle(d: number, g: number): Promise<void> {
    const old = this.cur;
    if (!old) return;
    const n = Math.min(PEEKS, this.list.length - 1);
    const focused = document.activeElement === old;
    old.classList.remove('bob');
    this.i += d;
    this.count();
    if (d > 0) {
      // The front record lifts out…
      old.style.zIndex = '3';
      await old.animate([{ transform: LIFT }, { transform: HI }], { duration: D(320), easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'forwards' }).finished;
      if (g !== this.gen) return;
      // …the others move up one…
      const els = this.peeks();
      els.forEach((e, k) => e?.animate([{ transform: peek(k + 1) }, { transform: peek(k) }], { duration: D(420), easing: EASE }));
      old.style.zIndex = '';
      old.inert = true; // on its way to the back: no longer the record you can play
      this.pk.prepend(old);
      // …and it drops in at the back.
      const back = old.animate(
        [
          { transform: HI },
          { transform: `${peek(n + 1)} translateY(${HIGH * 0.55}px)`, offset: 0.45 },
          { transform: peek(n + 1), opacity: 1, offset: 0.8 },
          { transform: peek(n + 1), opacity: 0 },
        ],
        { duration: D(560), easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' },
      );
      const nf = this.placeFront();
      if (focused) nf.focus();
      const rise = nf.animate([{ transform: peek(1) }, { transform: OVER, offset: 0.7 }, { transform: LIFT }], {
        duration: D(480),
        delay: D(60),
        easing: EASE,
        fill: 'backwards',
      });
      await Promise.all([back.finished, rise.finished]);
      old.remove();
    } else {
      // The last record comes out of the back…
      const el = this.slot(this.at(this.i), true);
      el.inert = true; // until it is in front
      this.pk.prepend(el);
      const shift = ([...this.pk.children] as HTMLElement[]).slice(1).reverse();
      shift.forEach((e, j) => e.animate([{ transform: peek(j + 1) }, { transform: peek(j + 2) }], { duration: D(420), easing: EASE, fill: 'forwards' }));
      old.animate([{ transform: LIFT }, { transform: peek(1) }], { duration: D(420), easing: EASE, fill: 'forwards' });
      await el.animate(
        [
          { transform: peek(n + 1), opacity: 0 },
          { transform: `${peek(n + 1)} translateY(${HIGH * 0.55}px)`, opacity: 1, offset: 0.5 },
          { transform: HI },
        ],
        { duration: D(460), easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' },
      ).finished;
      if (g !== this.gen) return;
      // …and goes in front.
      this.peeks();
      old.remove();
      el.getAnimations().forEach((a) => a.cancel());
      el.style.transform = LIFT;
      el.inert = false;
      this.fr.append(el);
      this.cur = el;
      if (focused) el.focus();
      await el.animate([{ transform: HI }, { transform: OVER, offset: 0.7 }, { transform: LIFT }], { duration: D(380), easing: EASE }).finished;
      if (g === this.gen && !reduced()) el.classList.add('bob');
    }
  }
}
