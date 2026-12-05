// The crate view ("Covers"): the open crate stands on the wall, seen straight on,
// covers facing you, one record per album. The front record stands high out of
// the crate and sways; scrolling lifts it out and drops it in at the back, and
// the others move up one. The crate is the same one as on the floor, with its
// name on duct tape.
//
// Motion is continuous: `pos` glides toward `tgt` (whole records) every frame
// and each record is placed from its distance to `pos`, so fast scrolling runs
// through many records smoothly instead of queueing one flip after another.
import type { Playlist } from '../data/types';
import { crateFrontEl } from './crates';
import { h } from './dom';

/** One record in the crate (an album, or a single). */
export interface CrateRecord {
  key: string;
  title: string;
  artist: string;
  /** CSS background for the cover. */
  art: string;
  playable: boolean;
  /** "5 songs" or "single". */
  note: string;
}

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

/** Glide speed toward the target; it speeds up the further behind it is. */
const GLIDE_K = 8;
const GLIDE_K_PER_RECORD = 2.2;
/** How far ahead of the shown record scrolling may go. */
const MAX_AHEAD = 40;
/** Wheel: one record per notch (|delta| ≥ NOTCH), or per WHEEL_STEP of small trackpad deltas. */
const NOTCH = 50;
const WHEEL_STEP = 45;

interface Place {
  x: number;
  y: number;
  rot: number;
  s: number;
  /** Brightness. */
  b: number;
}

const side = (k: number): number => (k % 2 ? -1 : 1);
/** The k-th record behind the front one: close together, alternating a little left and right. */
const peek = (k: number): Place => ({ x: side(k) * (1 + k * 2), y: -k * 8, rot: side(k) * k * 0.6, s: 1 - k * 0.025, b: 1 - k * 0.07 });
/** The front record, standing high. */
const LIFT: Place = { x: 0, y: -112, rot: -2, s: 1, b: 1 };
/** Lifted all the way out, on its way to the back. */
const HIGH: Place = { x: 0, y: -236, rot: 3, s: 1, b: 1 };

const mix = (a: Place, b: Place, u: number): Place => ({
  x: a.x + (b.x - a.x) * u,
  y: a.y + (b.y - a.y) * u,
  rot: a.rot + (b.rot - a.rot) * u,
  s: a.s + (b.s - a.s) * u,
  b: a.b + (b.b - a.b) * u,
});
const easeOut = (u: number): number => 1 - (1 - u) * (1 - u);
const easeIn = (u: number): number => u * u;
const smooth = (u: number): number => u * u * (3 - 2 * u);

const reduced = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class CrateView {
  readonly root: HTMLElement;
  private readonly layer: HTMLElement;
  private crate: HTMLElement | null = null;
  private tag: HTMLElement | null = null;
  private plId = '';
  private recs: CrateRecord[] = [];
  /** Shown position (records, fractional) and where it is going (whole records). */
  private pos = 0;
  private tgt = 0;
  private acc = 0;
  private raf = 0;
  private lastT = 0;
  /** Mounted records by unwrapped position. */
  private els = new Map<number, HTMLElement>();

  /**
   * onPick: the front record was clicked. onSettle: a record came to rest in
   * front (after scrolling, or when filled). onMove: the records started moving.
   */
  constructor(
    private readonly onPick: (r: CrateRecord, e: MouseEvent) => void,
    private readonly onSettle: (r: CrateRecord | undefined) => void,
    private readonly onMove: () => void,
  ) {
    this.layer = h('div', { class: 'cv-records' });
    const anchor = h(
      'div',
      { class: 'cv-anchor', style: `left:${CV_W / 2 - S / 2}px;top:${CV_BOTTOM - BASE - S}px;width:${S}px;height:${S}px` },
      this.layer,
    );
    this.root = h('div', { class: 'crate-view' }, anchor);
    this.root.hidden = true;
  }

  /** The record at the front (or arriving there). */
  get front(): CrateRecord | undefined {
    return this.recs.length ? this.at(this.tgt) : undefined;
  }

  /** Fill the crate with `recs`, `start` at the front. */
  show(pl: Playlist, recs: CrateRecord[], start: number): void {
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
    this.recs = recs;
    this.pos = this.tgt = start;
    this.acc = 0;
    this.remount();
    this.onSettle(this.front);
  }

  /** Same records, redrawn where they are (one turned SOLD OUT). */
  replace(recs: CrateRecord[]): void {
    if (recs.length !== this.recs.length) return;
    this.recs = recs;
    this.remount();
  }

  /** Move `d` records: forward (1) sends the front record to the back. */
  step(d: number): void {
    if (this.recs.length < 2 || !d) return;
    const here = Math.round(this.pos);
    this.tgt = Math.max(here - MAX_AHEAD, Math.min(here + MAX_AHEAD, this.tgt + d));
    if (reduced()) this.pos = this.tgt;
    if (!this.raf) this.onMove();
    this.kick();
  }

  /** A wheel delta: a mouse notch moves one record, a trackpad moves by distance. */
  wheel(delta: number): void {
    if (Math.abs(delta) >= NOTCH) {
      this.acc = 0;
      this.step(Math.sign(delta));
      return;
    }
    this.acc += delta;
    if (Math.abs(this.acc) >= WHEEL_STEP) {
      const n = Math.trunc(this.acc / WHEEL_STEP);
      this.acc -= n * WHEEL_STEP;
      this.step(n);
    }
  }

  private at(i: number): CrateRecord {
    const n = this.recs.length;
    const k = Math.round(i);
    return this.recs[((k % n) + n) % n];
  }

  private remount(): void {
    for (const el of this.els.values()) el.remove();
    this.els.clear();
    this.render();
  }

  private kick(): void {
    if (this.raf) return;
    this.lastT = 0;
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (t: number): void => {
    const dt = this.lastT ? Math.min(0.05, (t - this.lastT) / 1000) : 1 / 60;
    this.lastT = t;
    const gap = this.tgt - this.pos;
    const k = GLIDE_K + Math.min(12, Math.abs(gap)) * GLIDE_K_PER_RECORD;
    this.pos += gap * (1 - Math.exp(-k * dt));
    if (Math.abs(this.tgt - this.pos) < 0.003) this.pos = this.tgt;
    this.render();
    this.raf = this.pos === this.tgt ? 0 : requestAnimationFrame(this.tick);
    if (!this.raf) this.onSettle(this.front);
  };

  private render(): void {
    const n = this.recs.length;
    const want = new Set<number>();
    if (n) {
      const N = Math.min(PEEKS, n - 1);
      const base = Math.floor(this.pos);
      for (let k = base - 1; k <= base + N + 1; k++) {
        const r = k - this.pos;
        if (r <= -1 || r >= N + 1 || (N === 0 && r !== 0)) continue;
        want.add(k);
        let el = this.els.get(k);
        if (!el) {
          el = this.slot(this.at(k));
          this.layer.append(el);
          this.els.set(k, el);
        }
        this.place(el, r, N);
      }
    }
    for (const [k, el] of this.els) {
      if (want.has(k)) continue;
      el.remove();
      this.els.delete(k);
    }
    if (this.tag) this.tag.textContent = n ? `${((Math.round(this.pos) % n) + n) % n + 1} of ${n}` : '';
  }

  /** Put a record `r` places behind the front one (negative: on its way out to the back). */
  private place(el: HTMLElement, r: number, N: number): void {
    let p: Place;
    let z: number;
    let op = 1;
    if (r >= 1) {
      // Behind the front record; the last one fades in at the back.
      const k0 = Math.floor(r);
      p = mix(peek(k0), peek(k0 + 1), r - k0);
      z = 50 - Math.round(r * 10);
      if (r > N) op = N + 1 - r;
    } else if (r >= 0) {
      // Rising to the front.
      p = mix(LIFT, peek(1), smooth(r));
      z = 60 - Math.round(r * 10);
    } else {
      // Lifted out over the others, then dropped in at the back.
      const t = -r;
      if (t < 0.4) {
        p = mix(LIFT, HIGH, easeOut(t / 0.4));
        z = 70;
      } else {
        const u = (t - 0.4) / 0.6;
        p = mix(HIGH, peek(N + 1), easeIn(u));
        z = 1;
        if (u > 0.6) op = 1 - (u - 0.6) / 0.4;
      }
    }
    el.style.transform = `perspective(800px) translate(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px) rotate(${p.rot.toFixed(2)}deg) scale(${p.s.toFixed(4)})`;
    el.style.filter = p.b < 0.999 ? `brightness(${p.b.toFixed(3)})` : '';
    el.style.zIndex = String(z);
    el.style.opacity = op < 1 ? op.toFixed(3) : '';
    const front = r > -0.5 && r <= 0.5;
    el.inert = !front;
    el.classList.toggle('cv-pick', front);
    el.classList.toggle('bob', r === 0 && this.pos === this.tgt && !reduced());
  }

  private slot(rec: CrateRecord): HTMLElement {
    return h(
      'button',
      {
        class: 'cv-slot',
        'data-cur': rec.playable ? 'crate' : 'sp',
        'data-label': 'PLAY',
        'aria-label': rec.playable ? `Play ${rec.title} by ${rec.artist}` : `${rec.title} by ${rec.artist}: sold out, can't be played here`,
        'aria-disabled': rec.playable ? false : 'true',
        onclick: (e: MouseEvent) => this.onPick(rec, e),
      },
      h(
        'span',
        { class: rec.playable ? 'cv-cover' : 'cv-cover sold', style: `background:${rec.art}` },
        h('span', { class: 'cv-label' }, h('b', {}, rec.title), h('i', {}, rec.artist)),
        h('span', { class: 'cv-count' }, rec.note),
        rec.playable ? null : h('span', { class: 'cv-sold' }, 'SOLD OUT'),
      ),
    );
  }
}
