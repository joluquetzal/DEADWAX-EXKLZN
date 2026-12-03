// The shop: the wall stage (cover, record, tonearm, caption, player) on top,
// crates or an open crate on the floor below. Port of prototype "G".
import type { Playlist } from '../data/types';
import { CREAM, INK, mix, onColor, wallField } from '../lib/color';
import { CRATE_GAP, CRATE_W, cardFor, crateEl } from './crates';
import { h, svg } from './dom';
import { DIVIDER_MARGIN, DIVIDER_W, SPINE_GAP, dividerEl, shelfBackEl, shelfLipEl, spineEl } from './shelf';
import { stickerEl, type StickerEl } from './stickers';
import { WALL_STICKERS, themeColors } from './wall';

/** Picking a song plays it once the record is out. false = wait for DROP, as in the Deadwax demo. */
export const AUTOPLAY_ON_PICK = true;

const WALL_H = 690;
/** Pointer below this y can drag the floor; wheel works below WHEEL_Y. */
const DRAG_Y = 520;
const WHEEL_Y = 480;
const DRAG_THRESHOLD = 6;
const WHEEL_FACTOR = 0.9;
const GLIDE_K = 6;
const GLIDE_K_DRAG = 18;
const SPIN_RPM = 33.333;
const SPIN_K = 2.4;
const RECORD_OUT_PX = 180;
const ARM_REST = -4;
const ARM_PLAY = 24.8;

// Pick sequence timings (ms).
const T_PULL = 480; // the picked spine rises before the cover flies
const T_NO_PULL = 120;
const T_RECORD_OUT = 950;
const T_NEEDLE = 520;
const T_CRATE_OPEN = 380;

const ICON_PLAY =
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="#141210" stroke="#141210" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>';
const ICON_PAUSE =
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#141210" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';
const ICON_PREV =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#141210" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 5v14M18 5l-9 7 9 7z"/></svg>';
const ICON_NEXT =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#141210" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 5v14M6 5l9 7-9 7z"/></svg>';
const ICON_SCREEN =
  '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="3"/><path d="M10 9.5v5l4.5-2.5z"/></svg>';

interface State {
  /** Open crate, or null on the crates screen. */
  pl: string | null;
  /** Last opened crate (for the pill's second segment). */
  lastPl: string | null;
  /** Playlist and index of the record on the wall. */
  nowPl: string;
  rec: number;
  playing: boolean;
  /** Record tucked behind the cover (during a pick). */
  discIn: boolean;
  /** Spine index rising during a pick. */
  pulling: number | null;
  /** Crate whose front record is pulled up while it opens. */
  crPull: string | null;
  /** Counts picks; its parity restarts the flip/swipe/pop animations. */
  flip: number;
  /** Where the cover flies in from, relative to its slot. */
  fx: number;
  fy: number;
}

interface Point {
  x: number;
  y: number;
  scale: number;
}

interface CoverSide {
  el: HTMLElement;
  label: HTMLElement;
}

export class Shop {
  readonly root: HTMLDivElement;
  private readonly lists: Playlist[];
  private s: State;

  // Motion state (outside State: changes every frame).
  private off = 0;
  private tgt = 0;
  private rot = 0;
  private spd = 0;
  private lastT = 0;
  private dragging = false;
  private drag: { x: number; start: number; moved: boolean } | null = null;
  private justDragged = false;
  private busy = false;
  private loop = false;
  private total = 0;
  private spinning = false;
  private timers: number[] = [];
  private raf = 0;

  // Cursor.
  private ptr = false;
  private curMode = '';
  private curLabel = '';
  private ink = INK;
  private field = '#ece6da';

  // Elements.
  private wall: (StickerEl & { ti: number; pat: boolean })[] = [];
  private segInd!: HTMLElement;
  private seg1!: HTMLButtonElement;
  private seg2!: HTMLButtonElement;
  private status!: HTMLElement;
  private statusDot!: HTMLElement;
  private statusText!: Text;
  private disc!: HTMLButtonElement;
  private discSpin!: HTMLElement;
  private discCenter!: HTMLElement;
  private discSide!: HTMLElement;
  private cover!: HTMLButtonElement;
  private coverSides: CoverSide[] = [];
  private coverArt!: HTMLElement;
  private coverTitle!: HTMLElement;
  private coverArtist!: HTMLElement;
  private coverSide!: HTMLElement;
  private arm!: HTMLElement;
  private armParts: HTMLElement[] = [];
  private caption!: HTMLElement;
  private capSwipes: HTMLElement[] = [];
  private capArtist!: HTMLElement;
  private capTitle!: HTMLElement;
  private capSide!: HTMLElement;
  private capCrate!: Text;
  private panel!: HTMLElement;
  private playBtn!: HTMLButtonElement;
  private bottom!: HTMLElement;
  private track: HTMLElement | null = null;
  private cur!: HTMLElement;
  private curText!: HTMLElement;

  private builtView: string | null = null;
  private builtWidth = 0;
  private crateFaces: { id: string; face: HTMLElement }[] = [];
  private spines: { index: number; inner: HTMLElement }[] = [];

  constructor(lists: Playlist[]) {
    if (lists.length === 0) throw new Error('no playlists');
    this.lists = lists;
    this.s = {
      pl: null,
      lastPl: null,
      nowPl: lists[0].id,
      rec: 0,
      playing: false,
      discIn: false,
      pulling: null,
      crPull: null,
      flip: 0,
      fx: 0,
      fy: 360,
    };
    this.root = h('div', { class: 'shop' });
    this.build();
  }

  /** Call once the root is in the document. */
  start(): void {
    this.update();
    this.raf = requestAnimationFrame(this.tick);
  }

  /** The shop width changed (window resize): rebuild the floor if it needs more copies to loop. */
  resized(): void {
    if (Math.abs(this.root.offsetWidth - this.builtWidth) > 1) {
      this.builtView = null;
      this.update();
    }
  }

  // ---------------------------------------------------------------- build

  private build(): void {
    const root = this.root;

    // Wall stickers.
    const wallLayer = h('span', { 'aria-hidden': 'true', class: 'wall-stickers' });
    for (const w of WALL_STICKERS) {
      const el = stickerEl(w, 0.3, w.delay);
      this.wall.push({ ...el, ti: w.ti, pat: w.pat });
      wallLayer.append(el.root);
    }

    const floor = h('div', { 'aria-hidden': 'true', class: 'floor' });

    // Nav pill: Crates | <playlist name>
    this.segInd = h('span', { 'aria-hidden': 'true', class: 'seg-ind' });
    this.seg1 = h('button', { class: 'seg seg-crates', 'data-cur': 'sp', onclick: () => this.goCrates() }, 'Crates');
    this.seg2 = h('button', { class: 'seg seg-open', 'data-cur': 'sp', onclick: () => this.goOpen() });
    const nav = h('nav', { class: 'nav', 'aria-label': 'Shop' }, h('div', { class: 'pill' }, this.segInd, this.seg1, this.seg2));

    // Status line.
    this.statusDot = h('span', { class: 'status-dot' });
    this.statusText = document.createTextNode('');
    this.status = h('div', { class: 'status', role: 'status' }, this.statusDot, this.statusText);

    // Record (behind the cover, slides out to the right).
    this.discSide = h('span', { class: 'disc-side' });
    this.discCenter = h('span', { class: 'disc-center' }, this.discSide, h('span', { class: 'disc-hole' }));
    this.discSpin = h('span', { 'aria-hidden': 'true', class: 'disc-grooves' }, this.discCenter);
    this.disc = h(
      'button',
      { class: 'discb', 'data-cur': 'disc', onclick: () => this.toggle() },
      h('span', { 'aria-hidden': 'true', class: 'disc-shadow' }),
      this.discSpin,
      h('span', { 'aria-hidden': 'true', class: 'disc-sheen' }),
    );

    // Cover: a 3D box whose spine faces make the spine *become* the cover.
    const side = (right: boolean): CoverSide => {
      const label = h('span', { class: 'cover-side-label' });
      const el = h('span', { 'aria-hidden': 'true', class: `cover-side ${right ? 'cover-side-r' : 'cover-side-l'}` }, label);
      return { el, label };
    };
    this.coverSides = [side(false), side(true)];
    this.coverTitle = h('span', { class: 'cover-title' });
    this.coverArtist = h('span', { class: 'cover-artist' });
    this.coverSide = h('span', { class: 'cover-sticker' });
    this.coverArt = h(
      'span',
      { class: 'cover-art' },
      h('span', { class: 'cover-label' }, this.coverTitle, this.coverArtist),
      this.coverSide,
      h('span', { class: 'cover-vg' }, 'VG+'),
    );
    this.cover = h(
      'button',
      { class: 'cover', 'data-cur': 'disc', onclick: () => this.toggle() },
      this.coverSides[0].el,
      this.coverSides[1].el,
      this.coverArt,
    );

    // Tonearm.
    this.armParts = [h('div', { class: 'arm-pivot' }), h('div', { class: 'arm-rod' }), h('div', { class: 'arm-head' })];
    this.arm = h('div', { 'aria-hidden': 'true', class: 'arm' }, ...this.armParts);

    const stage = h('div', { class: 'stage' }, this.disc, this.cover, this.arm);

    // Caption: artist, title, side sticker + crate.
    this.capArtist = h('span', { class: 'cap-artist' });
    this.capTitle = h('span', { class: 'cap-title', style: 'animation-delay:40ms' });
    this.capSide = h('span', { class: 'cap-side' });
    this.capCrate = document.createTextNode('');
    const capRow = h('span', { class: 'cap-row', style: 'animation-delay:80ms' }, this.capSide, this.capCrate);
    this.capSwipes = [this.capArtist, this.capTitle, capRow];
    this.caption = h(
      'div',
      { class: 'caption' },
      h('div', { class: 'cap-clip' }, this.capArtist),
      h('div', { class: 'cap-clip cap-clip-title' }, this.capTitle),
      h('div', { class: 'cap-clip cap-clip-row' }, capRow),
    );

    // Player panel: the YouTube player must stay visible, uncovered, at least 200×200.
    const prev = h('button', { class: 'stb stb-small', 'data-cur': 'sp', 'aria-label': 'Previous record', onclick: () => this.step(-1) }, svg(ICON_PREV));
    this.playBtn = h('button', { class: 'stb stb-play', 'data-cur': 'sp', onclick: () => this.toggle() });
    const next = h('button', { class: 'stb stb-small', 'data-cur': 'sp', 'aria-label': 'Next record', onclick: () => this.step(1) }, svg(ICON_NEXT));
    this.panel = h(
      'div',
      { class: 'panel' },
      h('div', { class: 'panel-controls' }, prev, this.playBtn, next),
      h('div', { id: 'player-slot', class: 'player-slot' }, svg(ICON_SCREEN), h('span', {}, 'YouTube player (stays visible)')),
    );

    // Floor contents (crates or open crate) are rebuilt when the view changes.
    this.bottom = h('div', { style: 'display:contents' });

    // Custom cursor.
    this.curText = h('span', { class: 'ct' });
    this.cur = h('div', { 'aria-hidden': 'true', class: 'cur' }, h('span', { class: 'ring' }), h('span', { class: 'dot' }), this.curText);

    root.append(wallLayer, floor, nav, this.status, stage, this.caption, this.panel, this.bottom, this.cur);

    root.addEventListener('pointermove', (e) => this.onMove(e));
    root.addEventListener('pointerdown', (e) => this.onDown(e));
    root.addEventListener('pointerup', () => this.onUp());
    root.addEventListener('pointercancel', () => this.onUp());
    root.addEventListener('pointerleave', () => {
      this.curMode = '';
      this.ptr = false;
      this.updateCursor();
      this.onUp();
    });
    root.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  private buildCrates(): void {
    const width = this.root.offsetWidth;
    this.total = this.lists.length * (CRATE_W + CRATE_GAP);
    this.loop = true;
    const copies = Math.ceil(width / this.total) + 2;
    const track = this.trackEl(30, CRATE_GAP);
    this.crateFaces = [];
    for (let c = 0; c < copies; c++) {
      this.lists.forEach((pl, j) => {
        const el = crateEl(pl, Math.min(900, j * 70), (e) => this.openCrate(pl, e));
        this.crateFaces.push({ id: pl.id, face: el.face });
        track.append(el.root);
      });
    }
    this.track = track;
    this.spines = [];
    this.bottom.replaceChildren(track);
  }

  private buildShelf(open: Playlist): void {
    const width = this.root.offsetWidth;
    this.total = DIVIDER_W + DIVIDER_MARGIN * 2 + SPINE_GAP + open.tracks.reduce((a, t) => a + t.spineW + SPINE_GAP, 0);
    this.loop = this.total > width - 96; // short lists don't loop
    const copies = this.loop ? Math.ceil(width / this.total) + 2 : 1;
    const track = this.trackEl(20, SPINE_GAP);
    const cd = cardFor(open.index);
    this.spines = [];
    for (let c = 0; c < copies; c++) {
      track.append(dividerEl(open.name, cd));
      open.tracks.forEach((t, j) => {
        const el = spineEl(t, Math.min(900, 40 + j * 28), (e) => this.pickSpine(open, t.index, e));
        this.spines.push({ index: t.index, inner: el.inner });
        track.append(el.root);
      });
    }
    this.track = track;
    this.crateFaces = [];
    this.bottom.replaceChildren(shelfBackEl(), track, shelfLipEl());
  }

  private trackEl(bottom: number, gap: number): HTMLElement {
    return h('div', {
      class: 'track',
      style: `bottom:${bottom}px;gap:${gap}px`,
    });
  }

  // ---------------------------------------------------------------- render

  private list(id: string): Playlist | undefined {
    return this.lists.find((l) => l.id === id);
  }

  private setState(patch: Partial<State>): void {
    Object.assign(this.s, patch);
    this.update();
  }

  private update(): void {
    const s = this.s;
    const nowList = this.list(s.nowPl) ?? this.lists[0];
    const cur = nowList.tracks[s.rec] ?? nowList.tracks[0];
    const open = s.pl ? (this.list(s.pl) ?? null) : null;
    const last = s.lastPl ? (this.list(s.lastPl) ?? null) : null;
    const field = wallField(cur.c1);
    const ink = onColor(field);
    const odd = s.flip % 2 === 1;
    const playing = s.playing;
    this.field = field;
    this.ink = ink;
    this.spinning = playing && !s.discIn;

    // Wall takes the album's colour; stickers re-theme with a staggered pop.
    this.root.style.backgroundColor = field;
    const theme = themeColors(cur.c1, cur.c2);
    for (const w of this.wall) {
      w.pop.className = odd ? 'popB' : 'popA';
      if (!w.pat) {
        const bg = theme[w.ti];
        w.face.style.background = bg;
        w.face.style.color = onColor(bg);
      }
    }

    // Nav pill.
    this.segInd.style.width = `${open ? 210 : 110}px`;
    this.segInd.style.transform = `translateX(${open ? 110 : 0}px)`;
    this.seg1.style.color = open ? INK : CREAM;
    this.seg2.style.color = open ? CREAM : INK;
    this.seg2.textContent = open ? open.name : last ? last.name : 'no crate open';
    this.seg1.setAttribute('aria-pressed', String(!open));
    this.seg2.setAttribute('aria-pressed', String(!!open));

    // Status.
    this.status.style.color = ink;
    this.statusDot.style.background = playing ? '#e63b2e' : '#8a847a';
    this.statusText.data = `${playing ? 'On the platter' : 'Needle up'} · sample playlists`;

    // Record + cover.
    const discLabel = `${playing ? 'Lift the needle on ' : 'Drop the needle on '}${cur.title}`;
    this.disc.setAttribute('aria-label', discLabel);
    this.disc.style.transform = `translateX(${s.discIn ? 0 : RECORD_OUT_PX}px)`;
    this.discCenter.style.background = cur.art;
    this.discSide.textContent = cur.side;

    this.cover.setAttribute('aria-label', discLabel);
    this.cover.className = `cover ${odd ? 'flB' : 'flA'}`;
    this.cover.style.setProperty('--fx', `${s.fx}px`);
    this.cover.style.setProperty('--fy', `${s.fy}px`);
    for (const side of this.coverSides) {
      side.el.style.background = cur.c1;
      side.el.style.color = cur.fg;
      side.label.textContent = cur.title;
    }
    this.coverArt.style.background = cur.art;
    this.coverTitle.textContent = cur.title;
    this.coverArtist.textContent = cur.artist;
    this.coverSide.textContent = cur.side;

    // Tonearm swings on when the record is out and playing.
    this.arm.style.transform = `rotate(${this.spinning ? ARM_PLAY : ARM_REST}deg)`;
    for (const p of this.armParts) p.style.background = ink;

    // Caption rolls in.
    this.caption.style.color = ink;
    for (const el of this.capSwipes) {
      el.classList.toggle('swA', !odd);
      el.classList.toggle('swB', odd);
    }
    this.capArtist.textContent = cur.artist;
    this.capTitle.textContent = cur.title;
    this.capSide.textContent = cur.side;
    this.capCrate.data = `from the ${nowList.name} crate`;

    // Player panel.
    this.panel.style.backgroundColor = mix(cur.c1, '#000000', 0.55);
    this.playBtn.setAttribute('aria-label', discLabel);
    const icon = playing ? 'pause' : 'play';
    if (this.playBtn.dataset.icon !== icon) {
      this.playBtn.dataset.icon = icon;
      this.playBtn.replaceChildren(svg(playing ? ICON_PAUSE : ICON_PLAY));
    }

    // Floor.
    const view = open ? open.id : '';
    if (view !== this.builtView) {
      this.builtView = view;
      this.builtWidth = this.root.offsetWidth;
      if (open) this.buildShelf(open);
      else this.buildCrates();
    }
    for (const c of this.crateFaces) c.face.style.transform = `translateY(${s.crPull === c.id ? -80 : 0}px)`;
    if (open) {
      const onStage = s.nowPl === open.id ? s.rec : -1;
      for (const sp of this.spines) {
        // The picked spine's slot stays empty while its record is on the wall.
        const out = sp.index === onStage && !s.discIn;
        const pulling = s.pulling === sp.index;
        sp.inner.style.transform = `translateY(${out || pulling ? '-42%' : '0'})`;
        sp.inner.style.opacity = out ? '0' : '1';
      }
    }

    this.updateCursor();
  }

  private updateCursor(): void {
    this.root.classList.toggle('ptr', this.ptr);
    this.cur.className = `cur ${this.curMode}`;
    this.curText.textContent = this.curMode === 'disc' ? (this.s.playing ? 'LIFT' : 'DROP') : this.curLabel;
  }

  // ---------------------------------------------------------------- motion loop

  private tick = (t: number): void => {
    const last = this.lastT || t;
    const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
    this.lastT = t;

    // Floor glide: ease toward the target, loop by wrapping the offset.
    this.off += (this.tgt - this.off) * (1 - Math.exp(-(this.dragging ? GLIDE_K_DRAG : GLIDE_K) * dt));
    if (this.track) {
      if (this.loop && this.total > 0) {
        const m = ((this.off % this.total) + this.total) % this.total;
        this.track.style.transform = `translateX(${(-(this.total + m)).toFixed(1)}px)`;
      } else this.track.style.transform = 'none';
    }

    // Record spin eases up to 33⅓ rpm and back down to 0.
    const target = this.spinning ? SPIN_RPM : 0;
    this.spd += (target - this.spd) * (1 - Math.exp(-SPIN_K * dt));
    this.rot = (this.rot + (this.spd / 60) * 360 * dt) % 360;
    this.discSpin.style.transform = `rotate(${this.rot.toFixed(2)}deg)`;

    this.raf = requestAnimationFrame(this.tick);
  };

  // ---------------------------------------------------------------- actions

  private later(fn: () => void, ms: number): void {
    this.timers.push(window.setTimeout(fn, ms));
  }

  /** The pick sequence: tuck, fly the cover in, record out, needle down. */
  private load(plId: string, i: number, autoplay: boolean, from: { x: number; y: number }, pullSpine: boolean): void {
    this.busy = true;
    this.setState({ discIn: true, playing: false, pulling: pullSpine ? i : null });
    this.later(() => {
      this.setState({ nowPl: plId, rec: i, flip: this.s.flip + 1, fx: from.x, fy: from.y, pulling: null });
      this.later(() => {
        this.setState({ discIn: false });
        this.later(() => {
          if (autoplay) this.setState({ playing: true });
          this.busy = false;
        }, T_NEEDLE);
      }, T_RECORD_OUT);
    }, pullSpine ? T_PULL : T_NO_PULL);
  }

  private pickSpine(pl: Playlist, i: number, e: MouseEvent): void {
    if (this.justDragged || this.busy) return;
    if (this.s.nowPl === pl.id && this.s.rec === i) {
      this.setState({ playing: !this.s.playing });
      return;
    }
    this.load(pl.id, i, AUTOPLAY_ON_PICK, this.flyFrom(e), true);
  }

  private openCrate(pl: Playlist, e: MouseEvent): void {
    if (this.justDragged || this.busy) return;
    const from = this.flyFrom(e);
    this.setState({ crPull: pl.id });
    this.later(() => {
      this.off = 0;
      this.tgt = 0;
      const s = this.s;
      this.setState({ pl: pl.id, lastPl: pl.id, crPull: null });
      // Put the crate's front record on the wall, unless something is playing.
      if (!s.playing && !(s.nowPl === pl.id && s.rec === 0)) this.load(pl.id, 0, false, from, false);
    }, T_CRATE_OPEN);
  }

  private toggle(): void {
    if (this.busy || this.justDragged) return;
    this.setState({ playing: !this.s.playing });
  }

  /** Previous / next within the crate the current record came from. */
  private step(d: number): void {
    if (this.busy) return;
    const l = this.list(this.s.nowPl);
    if (!l) return;
    const i = (this.s.rec + d + l.tracks.length) % l.tracks.length;
    this.load(l.id, i, AUTOPLAY_ON_PICK, { x: 0, y: 360 }, false);
  }

  private goCrates(): void {
    if (!this.s.pl) return;
    this.off = 0;
    this.tgt = 0;
    this.setState({ pl: null });
  }

  private goOpen(): void {
    if (this.s.pl || !this.s.lastPl) return;
    this.off = 0;
    this.tgt = 0;
    this.setState({ pl: this.s.lastPl });
  }

  // ---------------------------------------------------------------- input

  /** Pointer position in shop coordinates (the shop is scaled to fit the window). */
  private pt(e: { clientX: number; clientY: number }): Point {
    const rr = this.root.getBoundingClientRect();
    const scale = rr.width / (this.root.offsetWidth || rr.width) || 1;
    return { x: (e.clientX - rr.left) / scale, y: (e.clientY - rr.top) / scale, scale };
  }

  /** Offset from the cover slot to the picked element, for the fly-in. */
  private flyFrom(e: MouseEvent): { x: number; y: number } {
    const el = e.currentTarget as HTMLElement | null;
    if (!el) return { x: 0, y: 340 };
    const p = this.pt({ clientX: 0, clientY: 0 });
    const rr = this.root.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const cx = (er.left + er.width / 2 - rr.left) / p.scale;
    const cy = (er.top + Math.min(er.height, 300 * p.scale) * 0.45 - rr.top) / p.scale;
    // Cover slot center: x = shop centre - 50 (stage x 590), y = 280.
    return { x: Math.round(cx - (this.root.offsetWidth / 2 - 50)), y: Math.round(cy - 280) };
  }

  private onMove(e: PointerEvent): void {
    const p = this.pt(e);
    const floor = p.y > WALL_H;
    this.cur.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
    this.cur.style.color = floor ? CREAM : this.ink;
    this.curText.style.color = floor ? INK : this.field;

    const wasPtr = this.ptr;
    if (e.pointerType === 'mouse') this.ptr = true;
    const target = e.target instanceof Element ? e.target.closest('[data-cur]') : null;
    const mode = target?.getAttribute('data-cur') ?? '';
    const label = target?.getAttribute('data-label') ?? '';
    if (mode !== this.curMode || label !== this.curLabel || wasPtr !== this.ptr) {
      this.curMode = mode;
      this.curLabel = label;
      this.updateCursor();
    }

    const d = this.drag;
    if (d) {
      const dx = (e.clientX - d.x) / p.scale;
      if (Math.abs(dx) > DRAG_THRESHOLD) {
        d.moved = true;
        this.dragging = true;
      }
      if (d.moved) this.tgt = d.start - dx;
    }
  }

  private onDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    if (this.pt(e).y < DRAG_Y) return;
    this.drag = { x: e.clientX, start: this.tgt, moved: false };
  }

  private onUp(): void {
    if (this.drag?.moved) {
      // Swallow the click that ends a drag.
      this.justDragged = true;
      window.setTimeout(() => {
        this.justDragged = false;
      }, 0);
    }
    this.drag = null;
    this.dragging = false;
  }

  private onWheel(e: WheelEvent): void {
    if (this.pt(e).y < WHEEL_Y) return;
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    this.tgt += d * WHEEL_FACTOR;
  }

  private onKey(e: KeyboardEvent): void {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        this.step(-1);
        break;
      case 'ArrowRight':
        e.preventDefault();
        this.step(1);
        break;
      case ' ':
        e.preventDefault(); // also stops a focused button from clicking
        this.toggle();
        break;
      case 'Escape':
        this.goCrates();
        break;
    }
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.timers.forEach((t) => clearTimeout(t));
  }
}
