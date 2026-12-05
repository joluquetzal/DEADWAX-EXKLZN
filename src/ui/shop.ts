// The shop: the wall stage (cover, record, tonearm, caption, player) on top,
// crates or an open crate on the floor below. Port of prototype "G", driving
// a Deck (the YouTube player, or nothing for the sample data).
import type { Playlist, Track } from '../data/types';
import { CREAM, INK, mix, onColor, wallField } from '../lib/color';
import { colorize } from '../lib/extract';
import { loadJson, saveJson } from '../lib/store';
import { SilentDeck, YouTubeDeck, type Deck, type DeckEvents } from '../player/deck';
import { CRATE_GAP, CRATE_W, cardFor, crateEl, frontIndex } from './crates';
import { groupAlbums, type Album } from '../data/albums';
import { CV_BOTTOM, CV_RIGHT, CrateView, type CrateRecord } from './crateview';
import { h, svg } from './dom';
import { LETTERS, letterCounts, letterOf, matches } from './filters';
import { DIVIDER_MARGIN, DIVIDER_W, SPINE_GAP, dividerEl, shelfBackEl, shelfLipEl, spineEl } from './shelf';
import { stickerEl, type StickerEl } from './stickers';
import { COVER_STICKERS, WALL_STICKERS, themeColors, type CoverSticker } from './wall';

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
const TRACK_LEFT = 48;
/** Crates stand this far up from the bottom, behind the letter tabs' rail. */
const CRATES_BOTTOM = 62;
/** Spines further than this outside the viewport are taken out of the DOM. */
const SHELF_MARGIN = 320;

// Pick sequence timings (ms).
const T_PULL = 480; // the picked spine rises before the cover flies
const T_NO_PULL = 120;
const T_RECORD_OUT = 950;
const T_NEEDLE = 520;
const T_CRATE_OPEN = 380;

// The crate view. The record and cover move by STAGE_MOVE and grow by STAGE_GROW
// (around the cover's centre); the shelf, caption and player move down.
const FRAME_H = 920;
const STAGE_W = 1280;
/** The cover's centre in the stage frame (cover at 440,130, 300×300). */
const COVER_CX = 590;
const COVER_CY = 280;
const STAGE_MOVE = { x: -200, y: 70 };
const STAGE_GROW = 1.15;
const CAPTION_DROP = 300;
/** The liner notes in the crate view: from here to the dig note, at most LINER_MAX_W wide. */
const LINER_LEFT = 48;
const LINER_TOP = 560;
const LINER_MAX_W = 620;
const PANEL_DROP = 318;

/** One part of the Shelf → Covers switch (played backwards for Covers → Shelf). */
interface SwitchStep {
  el: HTMLElement;
  kf: Keyframe[];
  start: number;
  dur: number;
  ease: string;
}
type Rect = [number, number, number, number];

const LAST_KEY = 'crate-digger.last.v1';
// v2: v1 also stored songs that failed for passing reasons; those get another chance.
const UNPLAYABLE_KEY = 'crate-digger.unplayable.v2';
const OLD_UNPLAYABLE_KEYS = ['crate-digger.unplayable.v1'];

/**
 * YouTube player errors that mean the video itself can't play here:
 * 100 = removed or private, 101 / 150 = the owner blocks playback outside YouTube.
 * Anything else (2 = bad request, 5 = player error, …) may pass, so it's not remembered.
 */
const BLOCKED_CODES = new Set([100, 101, 150]);
/** Stop skipping after this many passing errors in a row (something else is wrong). */
const MAX_PASSING_FAILS = 3;
const NOTICE_MS = 9000;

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

export type Source = 'sample' | 'youtube';

export interface Action {
  label: string;
  run: () => void;
}

/** The note card taped to the wall (signed out, errors). */
export interface Card {
  title: string;
  note: string;
  error?: string;
  action?: Action;
}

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

/**
 * One item along the floor's track (one copy of the loop): a crate on the
 * crates screen; a spine, or the divider card (neither set), in an open crate.
 */
interface FloorItem {
  x: number;
  w: number;
  track?: Track;
  crate?: Playlist;
}

/** What's on the floor. Only items near the viewport are in the DOM (see syncFloor). */
interface Floor {
  /** The open crate, or null on the crates screen. */
  pl: Playlist | null;
  items: FloorItem[];
  copies: number;
  /** Crates that rise in when first mounted (new to the floor). */
  fresh: Set<string>;
}

interface Mounted {
  el: HTMLElement;
  /** A spine's moving part. */
  inner: HTMLElement | null;
  track: Track | null;
  /** A crate's front record (lifted while the crate opens). */
  face: HTMLElement | null;
  crate: Playlist | null;
  x: number;
}

export function loadUnplayable(): Set<string> {
  try {
    for (const k of OLD_UNPLAYABLE_KEYS) localStorage.removeItem(k);
  } catch {
    /* storage blocked */
  }
  return new Set(loadJson<string[]>(UNPLAYABLE_KEY, []));
}

export class Shop {
  readonly root: HTMLDivElement;
  private lists: Playlist[];
  private source: Source = 'sample';
  private sourceNote = 'sample playlists';
  /** A passing message that replaces the note for a few seconds. */
  private notice: string | null = null;
  private noticeTimer = 0;
  /** Player errors in a row that weren't "blocked" (see BLOCKED_CODES). */
  private passingFails = 0;
  private action: Action | null = null;
  private deck: Deck = new SilentDeck();
  private readonly unplayable: Set<string>;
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
  /** A pick or crate opening is animating; new actions wait in `queued`. */
  private busy = false;
  /** The latest action asked for while busy; runs when the animation ends. */
  private queued: (() => void) | null = null;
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
  private statusBtn!: HTMLButtonElement;
  private card!: HTMLElement;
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
  private playerSlot!: HTMLElement;
  private playBtn!: HTMLButtonElement;
  private bottom!: HTMLElement;
  private track: HTMLElement | null = null;
  private cur!: HTMLElement;
  private curText!: HTMLElement;

  // Finding: crate tabs, song letters, type to dig.
  /** Crate tab picked (null = ALL). */
  private crateLetter: string | null = null;
  /** Song letter picked inside the open crate (null = ALL). */
  private songLetter: string | null = null;
  private songBy: 'title' | 'artist' = 'title';
  /** What has been typed to dig ('' = not digging). */
  private dig = '';
  private crateCounts = new Map<string, number>();
  private rail!: HTMLElement;
  private railTabs = new Map<string, { btn: HTMLButtonElement; count: HTMLElement }>();
  private songBar!: HTMLElement;
  private songTabs = new Map<string, HTMLButtonElement>();
  private byTitleBtn!: HTMLButtonElement;
  private byArtistBtn!: HTMLButtonElement;
  private digNote!: HTMLElement;
  private digInput!: HTMLInputElement;
  private digCount!: HTMLElement;
  private emptyNote!: HTMLElement;

  // Two views of the open crate: the shelf of spines, or the crate of covers.
  private view: 'shelf' | 'covers' = 'shelf';
  /** The switch animation is running. */
  private switching = false;
  private switchAnims: Animation[] = [];
  private switchGen = 0;
  private crateView!: CrateView;
  /** What the crate view shows (crate id + albums); '' = fill it afresh. */
  private cvKey = '';
  /** The albums in the crate view, in its order. */
  private albums: Album[] = [];
  /** The album at rest in front of the crate view (its liner notes show). */
  private frontKey = '';
  /** What the liner notes show now, to redraw only when it changes. */
  private linerSig = '';
  private liner!: HTMLElement;
  private linerNow!: HTMLElement;
  private linerBody!: HTMLElement;
  /** The album being played: previous / next stay in it, and it stops at its end. */
  private scope: { pl: string; key: string; title: string; idx: number[] } | null = null;
  private viewSwitch!: HTMLElement;
  private viewInd!: HTMLElement;
  private shelfBtn!: HTMLButtonElement;
  private coversBtn!: HTMLButtonElement;
  private flipHint!: HTMLElement;
  private extra: (StickerEl & { s: CoverSticker })[] = [];
  private floorEl!: HTMLElement;
  private stage!: HTMLElement;
  private shelfBack: HTMLElement | null = null;
  private shelfLip: HTMLElement | null = null;

  // Floor.
  /** Next floor rebuild animates every item in (not only new crates). */
  private floorEnter = false;
  private builtView: string | null = null;
  private builtWidth = 0;
  /** Set by setPlaylists: rebuild the floor, animating only crates not shown before. */
  private floorStale = false;
  private cratesShown = new Set<string>();
  private floor: Floor | null = null;
  /** Last transforms written by the motion loop (skip identical writes). */
  private lastTrackTransform = '';
  private lastDiscTransform = '';
  /** Tracks whose colour arrived, re-rendered together once per frame. */
  private colored = new Set<Track>();
  private colorFrame = 0;
  private mounted = new Map<string, Mounted>();
  private lastShift = Number.NaN;

  constructor(lists: Playlist[]) {
    if (lists.length === 0) throw new Error('no playlists');
    this.lists = lists;
    this.unplayable = loadUnplayable();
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
    this.crateCounts = letterCounts(lists.map((l) => l.name));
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

  // ---------------------------------------------------------------- data

  get sourceKind(): Source {
    return this.source;
  }

  /**
   * Replace the crates. The record on the wall stays if it is still in a
   * crate; otherwise the last remembered record (or the first crate's front
   * record) goes up, paused. Crates not on the floor before slide in.
   */
  setPlaylists(lists: Playlist[], source: Source): void {
    if (lists.length === 0) return;
    const switching = source !== this.source;
    this.lists = lists;
    this.source = source;
    this.crateCounts = letterCounts(lists.map((l) => l.name));
    if (this.crateLetter && !this.crateCounts.has(this.crateLetter)) this.crateLetter = null;
    if (source === 'youtube' && !this.deck.real) this.deck = new YouTubeDeck(this.playerSlot, this.deckEvents);
    if (switching) this.cratesShown.clear();
    this.scope = null; // songs may have moved; previous / next follow the crate again
    this.cvKey = '';

    const s = this.s;
    if (s.pl && !this.list(s.pl)) s.pl = null;
    if (s.lastPl && !this.list(s.lastPl)) s.lastPl = null;

    // Keep the record on the wall if it is still there (its index may have moved).
    const onWall = switching ? null : this.currentTrack();
    const nowList = this.list(s.nowPl);
    const kept = onWall && nowList ? nowList.tracks.find((t) => t.videoId === onWall.videoId && t.index === s.rec) ?? nowList.tracks.find((t) => t.videoId === onWall.videoId) : undefined;

    if (kept && nowList) {
      s.rec = kept.index;
      this.floorStale = true;
      this.update();
    } else {
      const back = this.recall() ?? { pl: lists[0].id, rec: frontIndex(lists[0]) };
      if (this.busy) this.cancelPick();
      if (s.playing) this.setPlaying(false);
      Object.assign(s, { nowPl: back.pl, rec: back.rec, lastPl: s.lastPl ?? back.pl, flip: s.flip + 1, fx: 0, fy: 360, discIn: false, pulling: null });
      this.floorStale = true;
      this.update();
      const t = this.currentTrack();
      this.deck.cue(t);
      colorize(t, (c) => this.trackColored(c), true);
      this.remember();
    }
  }

  /** The status line: "Needle up · <note>" and an optional action button. */
  setNote(note: string, action: Action | null): void {
    this.sourceNote = note;
    this.action = action;
    this.update();
  }

  /** Show (or hide with null) the note card on the wall. */
  showCard(card: Card | null): void {
    if (!card) {
      this.card.hidden = true;
      this.card.replaceChildren();
      return;
    }
    const parts: Node[] = [
      h('span', { 'aria-hidden': 'true', class: 'tape-piece tape-l' }),
      h('span', { 'aria-hidden': 'true', class: 'tape-piece tape-r' }),
      h('h2', { class: 'card-title' }, card.title),
      h('p', { class: 'card-note' }, card.note),
    ];
    if (card.error) parts.push(h('p', { class: 'card-error', role: 'alert' }, card.error));
    if (card.action) parts.push(h('button', { class: 'card-btn', 'data-cur': 'sp', onclick: card.action.run }, card.action.label));
    this.card.replaceChildren(...parts);
    this.card.hidden = false;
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
    // More stickers for the wall the shelf leaves free in the crate view.
    const extraLayer = h('span', { 'aria-hidden': 'true', class: 'wall-stickers wall-extra' });
    for (const s of COVER_STICKERS) {
      const el = stickerEl(s, 0.3);
      this.extra.push({ ...el, s });
      extraLayer.append(el.root);
    }

    const floor = h('div', { 'aria-hidden': 'true', class: 'floor' });
    this.floorEl = floor;

    // Nav pill: Crates | <playlist name>
    this.segInd = h('span', { 'aria-hidden': 'true', class: 'seg-ind' });
    this.seg1 = h('button', { class: 'seg seg-crates', 'data-cur': 'sp', onclick: () => this.goCrates() }, 'Crates');
    this.seg2 = h('button', { class: 'seg seg-open', 'data-cur': 'sp', onclick: () => this.goOpen() });
    const nav = h('nav', { class: 'nav', 'aria-label': 'Shop' }, h('div', { class: 'pill' }, this.segInd, this.seg1, this.seg2));

    // Shelf | Covers, beside the pill while a crate is open.
    this.viewInd = h('span', { 'aria-hidden': 'true', class: 'vs-ind' });
    this.shelfBtn = h('button', { class: 'vs-btn', 'data-cur': 'sp', onclick: () => this.setView('shelf') }, 'Shelf');
    this.coversBtn = h('button', { class: 'vs-btn', 'data-cur': 'sp', onclick: () => this.setView('covers') }, 'Covers');
    this.viewSwitch = h('div', { class: 'vswitch', role: 'group', 'aria-label': 'Crate view' }, this.viewInd, this.shelfBtn, this.coversBtn);
    this.crateView = new CrateView(
      (r, e) => this.pickAlbum(r, e),
      (r) => {
        this.frontKey = r?.key ?? '';
        this.liner.classList.remove('moving');
        this.renderLiner();
      },
      () => this.liner.classList.add('moving'),
    );
    // Liner notes: in the crate view they replace the caption, for the album in front.
    this.linerNow = h('div', { class: 'ln-now' });
    this.linerBody = h('div', { class: 'ln-body' });
    this.liner = h('section', { class: 'liner', 'aria-label': 'Songs on this album' }, this.linerNow, this.linerBody);
    this.liner.hidden = true;
    this.flipHint = h('div', { 'aria-hidden': 'true', class: 'flip-hint' }, 'scroll to flip');

    // Status line + its action (refresh / open the shop).
    this.statusDot = h('span', { class: 'status-dot' });
    this.statusText = document.createTextNode('');
    this.statusBtn = h('button', { class: 'status-btn', 'data-cur': 'sp', onclick: () => this.action?.run() });
    this.status = h('div', { class: 'status' }, this.statusDot, h('span', { role: 'status' }, this.statusText), this.statusBtn);

    // Note card on the wall.
    this.card = h('div', { class: 'card' });
    this.card.hidden = true;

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
    this.stage = stage;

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
    this.playerSlot = h(
      'div',
      { class: 'player-slot', 'data-cur': 'native' },
      svg(ICON_SCREEN),
      h('span', {}, 'The YouTube player appears here once your crates are in.'),
    );
    this.panel = h('div', { class: 'panel' }, h('div', { class: 'panel-controls' }, prev, this.playBtn, next), this.playerSlot);

    // Floor contents (crates or open crate) are rebuilt when the view changes.
    this.bottom = h('div', { style: 'display:contents' });

    // Crate tabs: ALL, A–Z, # on a wooden rail along the bottom of the floor.
    const tabs = h('div', { class: 'rail-tabs' });
    for (const L of ['ALL', ...LETTERS]) {
      const count = h('span', { class: 'tab-count' });
      const btn = h(
        'button',
        { class: L === 'ALL' ? 'tab tab-all' : 'tab', 'data-cur': 'sp', onclick: () => this.pickCrateLetter(L === 'ALL' ? null : L) },
        h('span', { class: 'tab-letter' }, L),
        count,
      );
      this.railTabs.set(L, { btn, count });
      tabs.append(btn);
    }
    this.rail = h('nav', { class: 'rail', 'aria-label': 'Crates by letter' }, h('span', { 'aria-hidden': 'true', class: 'rail-wood' }), tabs);

    // Song letters, stamped on the open crate's front lip, with "by title / by artist".
    this.byTitleBtn = h('button', { class: 'by-btn', 'data-cur': 'sp', onclick: () => this.setSongBy('title') }, 'by title');
    this.byArtistBtn = h('button', { class: 'by-btn', 'data-cur': 'sp', onclick: () => this.setSongBy('artist') }, 'by artist');
    const stamps = h('nav', { class: 'stamps', 'aria-label': 'Songs by letter' });
    for (const L of ['ALL', ...LETTERS]) {
      const btn = h('button', { class: L === 'ALL' ? 'stamp stamp-all' : 'stamp', 'data-cur': 'sp', onclick: () => this.pickSongLetter(L === 'ALL' ? null : L) }, L);
      this.songTabs.set(L, btn);
      stamps.append(btn);
    }
    this.songBar = h('div', { class: 'song-bar' }, h('div', { class: 'by', role: 'group', 'aria-label': 'Letters by' }, this.byTitleBtn, this.byArtistBtn), stamps);

    // "Type to dig": a taped note that appears when you start typing.
    this.digInput = h('input', {
      id: 'dig',
      class: 'dig-input',
      type: 'text',
      autocomplete: 'off',
      spellcheck: 'false',
      'aria-describedby': 'dig-count',
      oninput: () => this.setDig(this.digInput.value),
      onkeydown: (e: KeyboardEvent) => this.onDigKey(e),
      onblur: () => this.update(), // an empty note goes away when you click elsewhere
    });
    this.digCount = h('span', { id: 'dig-count', class: 'dig-count' });
    this.digNote = h(
      'div',
      { class: 'dig', role: 'search' },
      h('span', { 'aria-hidden': 'true', class: 'tape-piece tape-l' }),
      h('span', { 'aria-hidden': 'true', class: 'tape-piece tape-r' }),
      h('label', { class: 'dig-label', for: 'dig' }, 'digging for…'),
      this.digInput,
      h('div', { class: 'dig-foot' }, this.digCount, h('button', { class: 'dig-clear', 'data-cur': 'sp', onclick: () => this.clearDig() }, 'Esc · clear')),
    );
    this.digNote.hidden = true;
    this.emptyNote = h('div', { class: 'empty-note', role: 'status' });
    this.emptyNote.hidden = true;

    // Custom cursor.
    this.curText = h('span', { class: 'ct' });
    this.cur = h('div', { 'aria-hidden': 'true', class: 'cur' }, h('span', { class: 'ring' }), h('span', { class: 'dot' }), this.curText);

    root.append(
      wallLayer,
      extraLayer,
      floor,
      nav,
      this.viewSwitch,
      this.status,
      this.card,
      this.digNote,
      stage,
      this.caption,
      this.liner,
      this.panel,
      this.bottom,
      this.crateView.root,
      this.flipHint,
      this.rail,
      this.emptyNote,
      this.cur,
    );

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

  /** animateAll: every crate rises (entering the screen); else only crates not shown before. */
  /** The crates on the floor: the typed dig wins over the picked tab. */
  private visibleCrates(): Playlist[] {
    if (this.dig.trim()) return this.lists.filter((l) => matches(this.dig, l.name));
    if (this.crateLetter) return this.lists.filter((l) => letterOf(l.name) === this.crateLetter);
    return this.lists;
  }

  /** The songs in the open crate: the typed dig wins over the picked letter. */
  private visibleTracks(pl: Playlist): Track[] {
    if (this.dig.trim()) return pl.tracks.filter((t) => matches(this.dig, t.title, t.artist));
    if (this.songLetter) return pl.tracks.filter((t) => letterOf(this.songBy === 'title' ? t.title : t.artist) === this.songLetter);
    return pl.tracks;
  }

  /** animateAll: every crate rises (entering the screen); else only crates not shown before. */
  private buildCrates(animateAll: boolean): void {
    const width = this.root.offsetWidth;
    const lists = this.visibleCrates();
    const step = CRATE_W + CRATE_GAP;
    this.total = lists.length * step;
    this.loop = this.total > width - TRACK_LEFT * 2;
    const copies = this.loop ? Math.ceil(width / this.total) + 2 : 1;
    const fresh = new Set(lists.filter((pl) => animateAll || !this.cratesShown.has(pl.id)).map((pl) => pl.id));
    this.cratesShown = new Set(lists.map((l) => l.id));
    this.floor = { pl: null, items: lists.map((pl, i) => ({ x: i * step, w: CRATE_W, crate: pl })), copies, fresh };
    this.mounted.clear();
    this.track = this.trackEl(CRATES_BOTTOM);
    this.shelfBack = null;
    this.shelfLip = null;
    this.bottom.replaceChildren(this.track);
    this.syncFloor(true);
  }

  private buildShelf(open: Playlist, entering: boolean): void {
    const width = this.root.offsetWidth;
    const items: FloorItem[] = [{ x: 0, w: DIVIDER_W + DIVIDER_MARGIN * 2 }];
    let x = DIVIDER_W + DIVIDER_MARGIN * 2 + SPINE_GAP;
    for (const t of this.visibleTracks(open)) {
      items.push({ x, w: t.spineW, track: t });
      x += t.spineW + SPINE_GAP;
    }
    this.total = x;
    this.loop = this.total > width - TRACK_LEFT * 2; // short lists don't loop
    const copies = this.loop ? Math.ceil(width / this.total) + 2 : 1;
    this.floor = { pl: open, items, copies, fresh: new Set() };
    this.mounted.clear();
    this.track = this.trackEl(20);
    this.shelfBack = shelfBackEl();
    this.shelfLip = shelfLipEl(this.songBar);
    this.bottom.replaceChildren(this.shelfBack, this.track, this.shelfLip);
    this.syncFloor(entering);
  }

  private trackEl(bottom: number): HTMLElement {
    this.lastTrackTransform = '';
    return h('div', { class: 'track', style: `bottom:${bottom}px` });
  }

  /** How far the looping track is shifted left (track coordinates). */
  private shift(): number {
    if (!this.loop || this.total <= 0) return 0;
    const m = ((this.off % this.total) + this.total) % this.total;
    return this.total + m;
  }

  /**
   * Mount the crates or spines near the viewport, unmount the rest. With 40
   * playlists the looping floor would otherwise hold ~120 crates (and their
   * images), all re-painted and hit-tested on every change.
   */
  private syncFloor(entering = false): void {
    const floor = this.floor;
    const track = this.track;
    if (!floor || !track) return;
    const shift = this.shift();
    this.lastShift = shift;
    const width = this.root.offsetWidth;
    const left = shift - TRACK_LEFT; // track x at the window's left edge
    const lo = left - SHELF_MARGIN;
    const hi = left + width + SHELF_MARGIN;
    const want = new Set<string>();
    for (let c = 0; c < floor.copies; c++) {
      const base = c * this.total;
      if (base + this.total < lo || base > hi) continue;
      floor.items.forEach((it, i) => {
        const x = base + it.x;
        if (x + it.w < lo || x > hi) return;
        const key = `${c}:${i}`;
        want.add(key);
        if (!this.mounted.has(key)) this.mount(key, it, x, entering ? left : null);
      });
    }
    for (const [key, m] of this.mounted) {
      if (!want.has(key)) {
        m.el.remove();
        this.mounted.delete(key);
      }
    }
  }

  /** enterFrom: the track x at the window's left edge when entering (stagger from there), else null. */
  private mount(key: string, it: FloorItem, x: number, enterFrom: number | null, before?: Element): void {
    const floor = this.floor!;
    let m: Mounted;
    if (it.crate) {
      const pl = it.crate;
      const rank = enterFrom == null ? 0 : Math.max(0, Math.round((x - enterFrom) / (CRATE_W + CRATE_GAP)));
      const delay = enterFrom != null && floor.fresh.has(pl.id) ? Math.min(900, rank * 70) : null;
      const el = crateEl(pl, x, delay, (e) => this.openCrate(pl, e));
      el.face.style.transform = `translateY(${this.s.crPull === pl.id ? -80 : 0}px)`;
      m = { el: el.root, inner: null, track: null, face: el.face, crate: pl, x };
    } else if (it.track && floor.pl) {
      const t = it.track;
      const open = floor.pl;
      const delay = enterFrom != null ? Math.min(900, 40 + t.index * 28) : null;
      const sp = spineEl(t, x, delay, (e) => this.pickSpine(open, t.index, e));
      m = { el: sp.root, inner: sp.inner, track: t, face: null, crate: null, x };
      this.applySpine(m);
    } else {
      const open = floor.pl!;
      m = { el: dividerEl(open.name, cardFor(open.index), x, enterFrom != null ? 0 : null), inner: null, track: null, face: null, crate: null, x };
    }
    this.mounted.set(key, m);
    if (before) this.track!.insertBefore(m.el, before);
    else this.track!.append(m.el);
  }

  /** Re-render a track's spines (colour arrived, or it turned unplayable). */
  private remountTrack(t: Track): void {
    if (!this.floor?.pl) return;
    // Snapshot first: mount() re-adds the key, which a live Map iteration would visit again.
    const hits = [...this.mounted].filter(([, m]) => m.track === t);
    for (const [key, m] of hits) {
      const next = m.el.nextSibling as Element | null;
      m.el.remove();
      this.mounted.delete(key);
      this.mount(key, { x: m.x, w: t.spineW, track: t }, m.x, null, next ?? undefined);
    }
  }

  private applySpine(m: Mounted): void {
    const open = this.floor?.pl;
    if (!m.inner || !m.track || !open) return;
    const s = this.s;
    const onStage = s.nowPl === open.id ? s.rec : -1;
    // The picked spine's slot stays empty while its record is on the wall.
    const out = m.track.index === onStage && !s.discIn;
    const pulling = s.pulling === m.track.index;
    m.inner.style.transform = `translateY(${out || pulling ? '-42%' : '0'})`;
    m.inner.style.opacity = out ? '0' : m.track.playable ? '1' : '0.5';
  }

  // ---------------------------------------------------------------- render

  private list(id: string): Playlist | undefined {
    return this.lists.find((l) => l.id === id);
  }

  private currentTrack(): Track {
    const l = this.list(this.s.nowPl) ?? this.lists[0];
    return l.tracks[this.s.rec] ?? l.tracks[0];
  }

  private setState(patch: Partial<State>): void {
    Object.assign(this.s, patch);
    this.update();
  }

  private update(): void {
    const s = this.s;
    const nowList = this.list(s.nowPl) ?? this.lists[0];
    const cur = this.currentTrack();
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
    const theme = themeColors(cur.c1);
    const paint = (w: StickerEl, ti: number, pat: boolean) => {
      w.pop.className = odd ? 'popB' : 'popA';
      if (pat) return;
      const bg = theme[ti];
      w.face.style.background = bg;
      w.face.style.color = onColor(bg);
    };
    for (const w of this.wall) paint(w, w.ti, w.pat);
    for (const x of this.extra) paint(x, x.s.ti, x.s.pat);

    // Nav pill.
    this.segInd.style.width = `${open ? 210 : 110}px`;
    this.segInd.style.transform = `translateX(${open ? 110 : 0}px)`;
    this.seg1.style.color = open ? INK : CREAM;
    this.seg2.style.color = open ? CREAM : INK;
    this.seg2.textContent = open ? open.name : last ? last.name : 'no crate open';
    this.seg1.setAttribute('aria-pressed', String(!open));
    this.seg2.setAttribute('aria-pressed', String(!!open));

    // Shelf | Covers (a crate that went away takes the crate view with it).
    if (!open && this.view === 'covers') this.resetView();
    const covers = this.view === 'covers';
    this.viewSwitch.hidden = !open;
    this.viewInd.style.transform = `translateX(${covers ? 84 : 0}px)`;
    this.shelfBtn.setAttribute('aria-pressed', String(!covers));
    this.coversBtn.setAttribute('aria-pressed', String(covers));

    // Status.
    this.status.style.color = ink;
    this.statusDot.style.background = playing ? '#e63b2e' : '#8a847a';
    this.statusText.data = `${playing ? 'On the platter' : 'Needle up'} · ${this.notice ?? this.sourceNote}`;
    this.statusBtn.hidden = !this.action;
    this.statusBtn.textContent = this.action?.label ?? '';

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
    this.liner.style.color = ink;
    for (const el of this.capSwipes) {
      el.classList.toggle('swA', !odd);
      el.classList.toggle('swB', odd);
    }
    this.capArtist.textContent = cur.artist;
    this.capTitle.textContent = cur.title;
    this.capSide.textContent = cur.side;
    const sc = this.scope;
    const pos = sc && sc.pl === nowList.id && sc.idx.length > 1 ? sc.idx.indexOf(s.rec) : -1;
    this.capCrate.data = pos >= 0 ? `${pos + 1} of ${sc!.idx.length} on ${sc!.title}` : `from the ${nowList.name} crate`;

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
    if (view !== this.builtView || this.floorStale) {
      const entering = view !== this.builtView || this.floorEnter;
      this.builtView = view;
      this.builtWidth = this.root.offsetWidth;
      this.floorStale = false;
      this.floorEnter = false;
      if (open) this.buildShelf(open, entering);
      else this.buildCrates(entering);
    }
    this.updateFinding(open);
    if (open && this.view === 'covers') {
      this.syncCrateView(open);
      this.renderLiner();
    }
    for (const m of this.mounted.values()) {
      if (m.face && m.crate) m.face.style.transform = `translateY(${s.crPull === m.crate.id ? -80 : 0}px)`;
      else this.applySpine(m);
    }

    this.updateCursor();
  }

  /** Crate tabs, song letters, the dig note and the "nothing here" note. */
  private updateFinding(open: Playlist | null): void {
    const digging = this.dig.trim() !== '';

    this.rail.hidden = !!open;
    if (!open) {
      for (const [L, tab] of this.railTabs) {
        const n = L === 'ALL' ? this.lists.length : (this.crateCounts.get(L) ?? 0);
        const on = !digging && (L === 'ALL' ? this.crateLetter === null : this.crateLetter === L);
        tab.btn.classList.toggle('on', on);
        tab.btn.disabled = n === 0;
        tab.btn.setAttribute('aria-pressed', String(on));
        tab.btn.setAttribute('aria-label', L === 'ALL' ? `All crates, ${n}` : n ? `Crates starting with ${L}, ${n}` : `No crates starting with ${L}`);
        tab.count.textContent = n ? String(n) : '';
      }
    } else {
      const key = (t: Track) => letterOf(this.songBy === 'title' ? t.title : t.artist);
      const have = new Set(open.tracks.map(key));
      for (const [L, btn] of this.songTabs) {
        const on = !digging && (L === 'ALL' ? this.songLetter === null : this.songLetter === L);
        btn.classList.toggle('on', on);
        btn.disabled = L !== 'ALL' && !have.has(L);
        btn.setAttribute('aria-pressed', String(on));
        btn.setAttribute('aria-label', L === 'ALL' ? 'All songs' : `Songs ${this.songBy === 'title' ? 'titled' : 'by artists'} starting with ${L}`);
      }
      this.byTitleBtn.classList.toggle('on', this.songBy === 'title');
      this.byArtistBtn.classList.toggle('on', this.songBy === 'artist');
      this.byTitleBtn.setAttribute('aria-pressed', String(this.songBy === 'title'));
      this.byArtistBtn.setAttribute('aria-pressed', String(this.songBy === 'artist'));
    }

    // Type to dig.
    // The crate view counts albums.
    const covers = open && this.view === 'covers';
    const shown = open ? (covers ? this.visibleAlbums(open).length : this.visibleTracks(open).length) : this.visibleCrates().length;
    const total = open ? (covers ? groupAlbums(open.tracks).length : open.tracks.length) : this.lists.length;
    const what = open ? (covers ? 'albums' : 'songs') : 'crates';
    this.digNote.hidden = !digging && document.activeElement !== this.digInput;
    if (this.digInput.value !== this.dig) this.digInput.value = this.dig;
    this.digCount.textContent = digging ? `${shown} of ${total} ${what}${shown ? ' · Enter picks the first' : ''}` : `${total} ${what}`;

    // Nothing left on the floor.
    const filter = digging ? `"${this.dig.trim()}"` : open ? (this.songLetter ? `${this.songLetter}` : '') : (this.crateLetter ?? '');
    // In the crate view the dig note says it, and the crate keeps what it shows.
    this.emptyNote.hidden = shown > 0 || !filter || this.view === 'covers';
    this.flipHint.classList.toggle('off', digging);
    this.emptyNote.textContent = digging ? `nothing in the bins for ${filter}` : `no ${what} under ${filter}`;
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
      const shift = this.shift();
      const tr = shift ? `translateX(${(-shift).toFixed(1)}px)` : 'none';
      if (tr !== this.lastTrackTransform) {
        this.track.style.transform = tr;
        this.lastTrackTransform = tr;
      }
      if (this.floor && Math.abs(shift - this.lastShift) > 24) this.syncFloor();
    }

    // Record spin eases up to 33⅓ rpm and back down to 0.
    const target = this.spinning ? SPIN_RPM : 0;
    this.spd += (target - this.spd) * (1 - Math.exp(-SPIN_K * dt));
    this.rot = (this.rot + (this.spd / 60) * 360 * dt) % 360;
    const disc = `rotate(${this.rot.toFixed(2)}deg)`;
    if (disc !== this.lastDiscTransform) {
      this.discSpin.style.transform = disc;
      this.lastDiscTransform = disc;
    }

    this.raf = requestAnimationFrame(this.tick);
  };

  // ---------------------------------------------------------------- deck

  private deckEvents: DeckEvents = {
    // The visitor used YouTube's own controls.
    playing: () => {
      if (!this.busy && !this.s.playing) this.setState({ playing: true });
    },
    paused: () => {
      if (!this.busy && this.s.playing) this.setState({ playing: false });
    },
    ended: () => {
      this.passingFails = 0;
      this.whenIdle(() => this.step(1, true));
    },
    failed: (code) => this.trackFailed(code),
  };

  /** Show a message in the status line for a few seconds. */
  private flash(message: string, ms = NOTICE_MS): void {
    this.notice = message;
    clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => {
      this.notice = null;
      this.update();
    }, ms);
    this.update();
  }

  private setPlaying(playing: boolean): void {
    if (playing === this.s.playing) return;
    this.setState({ playing });
    if (playing) this.deck.play();
    else this.deck.pause();
  }

  /**
   * The player reported an error for the record on the wall.
   * Blocked (100/101/150): SOLD OUT for good, then the next record.
   * Anything else: skip it this time only; after a few in a row, stop and say so.
   */
  private trackFailed(code: number): void {
    const t = this.currentTrack();
    if (!t.playable) return;
    const blocked = BLOCKED_CODES.has(code);
    console.info(`"${t.title}" (${t.videoId ?? 'no id'}) failed with YouTube error ${code}${blocked ? ': blocked outside YouTube' : ''}.`);
    if (blocked) {
      this.passingFails = 0;
      t.playable = false;
      if (t.videoId) {
        this.unplayable.add(t.videoId);
        saveJson(UNPLAYABLE_KEY, [...this.unplayable]);
      }
      this.remountTrack(t);
      if (this.view === 'covers') this.crateView.replace(this.albums.map((a) => this.recordOf(a)));
      this.flash(`skipped "${t.title}": blocked outside YouTube (error ${code})`);
    } else {
      this.passingFails++;
      if (this.passingFails >= MAX_PASSING_FAILS) {
        this.setPlaying(false);
        this.flash(`the YouTube player keeps failing (error ${code}); an ad blocker or extension may be in the way`, 30000);
        return;
      }
      this.flash(`skipped "${t.title}": YouTube player error ${code}`);
    }
    this.whenIdle(() => {
      if (this.currentTrack() === t) this.step(1, true);
    });
  }

  /** A cover's colour arrived. Opening a big crate sends dozens; re-render once per frame. */
  private trackColored(t: Track): void {
    this.colored.add(t);
    if (this.colorFrame) return;
    this.colorFrame = requestAnimationFrame(() => {
      this.colorFrame = 0;
      const batch = [...this.colored];
      this.colored.clear();
      const current = this.currentTrack();
      for (const x of batch) this.remountTrack(x);
      if (batch.includes(current)) this.update();
    });
  }

  // ---------------------------------------------------------------- actions

  private later(fn: () => void, ms: number): void {
    this.timers.push(window.setTimeout(fn, ms));
  }

  private whenIdle(fn: () => void): void {
    if (this.busy) this.later(() => this.whenIdle(fn), 150);
    else fn();
  }

  private cancelPick(): void {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = [];
    this.busy = false;
    this.queued = null;
  }

  /** The animation finished: run what was asked for meanwhile (latest wins). */
  private settle(): void {
    this.busy = false;
    const next = this.queued;
    this.queued = null;
    next?.();
  }

  /** While busy, remember the action instead of dropping it. Returns true if deferred. */
  private defer(action: () => void): boolean {
    if (!this.busy) return false;
    this.queued = action;
    return true;
  }

  /** Remember the record on the wall, to put it back (paused) after a reload. */
  private remember(): void {
    if (this.source !== 'youtube') return;
    const t = this.currentTrack();
    saveJson(LAST_KEY, { pl: this.s.nowPl, rec: this.s.rec, videoId: t.videoId ?? null });
  }

  private recall(): { pl: string; rec: number } | null {
    const last = loadJson<{ pl: string; rec: number; videoId: string | null } | null>(LAST_KEY, null);
    const l = last ? this.list(last.pl) : undefined;
    if (!last || !l) return null;
    const byIndex = l.tracks[last.rec];
    if (byIndex && byIndex.videoId === last.videoId && byIndex.playable) return { pl: l.id, rec: byIndex.index };
    const byVideo = l.tracks.find((t) => t.videoId === last.videoId && t.playable);
    return byVideo ? { pl: l.id, rec: byVideo.index } : null;
  }

  /** The pick sequence: tuck, fly the cover in, record out, needle down. */
  private load(plId: string, i: number, autoplay: boolean, from: { x: number; y: number }, pullSpine: boolean): void {
    const target = this.list(plId)?.tracks[i];
    if (!target) return;
    this.busy = true;
    colorize(target, (t) => this.trackColored(t), true);
    this.setPlaying(false);
    this.setState({ discIn: true, pulling: pullSpine ? i : null });
    this.later(() => {
      this.setState({ nowPl: plId, rec: i, flip: this.s.flip + 1, fx: from.x, fy: from.y, pulling: null });
      this.deck.cue(target);
      this.remember();
      this.later(() => {
        this.setState({ discIn: false });
        this.later(() => {
          if (autoplay && target.playable) this.setPlaying(true);
          this.settle();
        }, T_NEEDLE);
      }, T_RECORD_OUT);
    }, pullSpine ? T_PULL : T_NO_PULL);
  }

  private pickSpine(pl: Playlist, i: number, e: MouseEvent): void {
    if (this.justDragged) return;
    if (!pl.tracks[i]?.playable) return;
    const from = this.flyFrom(e); // measure now: the spine may scroll away while we wait
    if (this.defer(() => this.pick(pl, i, from))) return;
    this.pick(pl, i, from);
  }

  /** pullSpine: the spine rises first (on the shelf; not in the crate view). */
  private pick(pl: Playlist, i: number, from: { x: number; y: number }, pullSpine = this.view === 'shelf'): void {
    this.passingFails = 0; // a fresh choice gets fresh tries
    this.scope = null; // a song on its own: the crate plays on after it
    if (this.s.nowPl === pl.id && this.s.rec === i) {
      this.toggle();
      return;
    }
    this.load(pl.id, i, AUTOPLAY_ON_PICK, from, pullSpine);
  }

  /** The front record in the crate view was clicked: play its album. */
  private pickAlbum(r: CrateRecord, e: MouseEvent): void {
    const pl = this.s.pl ? this.list(this.s.pl) : undefined;
    const a = this.albums.find((x) => x.key === r.key);
    if (!pl || !a || !r.playable) return;
    const from = this.flyFrom(e);
    if (this.defer(() => this.playAlbum(pl, a, from))) return;
    this.playAlbum(pl, a, from);
  }

  /**
   * Play an album from its first song. Its songs (the ones in this crate) play
   * in playlist order; previous / next stay in the album, and it stops at its end.
   * Clicking the album that is playing is play / pause.
   */
  private playAlbum(pl: Playlist, a: Album, from: { x: number; y: number }, start?: Track): void {
    const first = start?.playable ? start : a.tracks.find((t) => t.playable);
    if (!first) return;
    const idx = a.tracks.map((t) => t.index);
    const sc = this.scope;
    const playingIt = sc && sc.pl === pl.id && sc.key === a.key && this.s.nowPl === pl.id && idx.includes(this.s.rec);
    // The album (or, from the liner notes, the very song) that is on: play / pause.
    if (playingIt && (!start || start.index === this.s.rec)) {
      this.toggle();
      return;
    }
    this.passingFails = 0;
    this.scope = { pl: pl.id, key: a.key, title: a.title, idx };
    if (this.s.nowPl === pl.id && this.s.rec === first.index) {
      this.update();
      if (!this.s.playing) this.setPlaying(true);
      return;
    }
    this.load(pl.id, first.index, AUTOPLAY_ON_PICK, from, false);
  }

  private openCrate(pl: Playlist, e: MouseEvent): void {
    if (this.justDragged) return;
    const from = this.flyFrom(e);
    if (this.defer(() => this.open(pl, from))) return;
    this.open(pl, from);
  }

  private open(pl: Playlist, from: { x: number; y: number }): void {
    this.busy = true; // a second click (double-click) waits instead of opening twice
    this.setState({ crPull: pl.id });
    this.later(() => {
      this.off = 0;
      this.tgt = 0;
      const s = this.s;
      const front = frontIndex(pl);
      // A new crate starts unfiltered (the crate search doesn't apply to songs).
      this.dig = '';
      this.songLetter = null;
      this.setState({ pl: pl.id, lastPl: pl.id, crPull: null });
      // Sample the covers in the background so the spines take their colours.
      for (const t of pl.tracks) colorize(t, (c) => this.trackColored(c));
      // Put the crate's front record on the wall, unless something is playing.
      if (!s.playing && !(s.nowPl === pl.id && s.rec === front)) {
        this.busy = false;
        this.load(pl.id, front, false, from, false);
      } else this.settle();
    }, T_CRATE_OPEN);
  }

  private toggle(): void {
    if (this.justDragged) return;
    if (this.defer(() => this.toggle())) return;
    if (!this.currentTrack().playable) {
      this.step(1);
      return;
    }
    this.setPlaying(!this.s.playing);
  }

  /**
   * Previous / next playable record within the crate the current one came from,
   * or within the album being played. auto (a song ended or failed): an album
   * stops after its last song instead of starting over.
   */
  private step(d: number, auto = false): void {
    if (this.defer(() => this.step(d, auto))) return;
    const l = this.list(this.s.nowPl);
    if (!l) return;
    const sc = this.scope && this.scope.pl === l.id ? this.scope : null;
    const order = sc ? sc.idx : l.tracks.map((t) => t.index);
    const at = order.indexOf(this.s.rec);
    const n = order.length;
    for (let k = 1; k <= n; k++) {
      const p = at + d * k;
      if (sc && auto && (p >= n || p < 0)) {
        this.setPlaying(false);
        this.flash(`end of "${sc.title}"`);
        return;
      }
      const i = order[((p % n) + n) % n];
      if (l.tracks[i].playable) {
        this.load(l.id, i, AUTOPLAY_ON_PICK, { x: 0, y: 360 }, false);
        return;
      }
    }
    this.setPlaying(false); // nothing playable left in this crate (or album)
  }

  private goCrates(): void {
    if (!this.s.pl) return;
    this.resetView();
    this.off = 0;
    this.tgt = 0;
    this.dig = '';
    this.setState({ pl: null });
  }

  private goOpen(): void {
    if (this.s.pl || !this.s.lastPl) return;
    this.off = 0;
    this.tgt = 0;
    this.dig = '';
    this.setState({ pl: this.s.lastPl });
  }

  // ---------------------------------------------------------------- shelf / covers

  /**
   * Switch the open crate between the shelf of spines and the crate of covers.
   * To covers: the spines drop in a wave, the shelf slides down, the caption
   * and player move down, the record moves down-left and grows, stickers where
   * the crate goes pop off, new ones pop onto the free wall, and the crate
   * rolls in from the right. To the shelf: the same, backwards.
   */
  private setView(v: 'shelf' | 'covers'): void {
    const open = this.s.pl ? this.list(this.s.pl) : undefined;
    if (v === this.view || this.switching || !open) return;
    const cov = v === 'covers';
    this.view = v;
    this.switching = true;
    if (cov) {
      this.cvKey = '';
      this.linerSig = '';
      this.crateView.root.hidden = false;
      this.liner.hidden = false;
    } else {
      this.bottom.style.visibility = '';
    }
    this.root.classList.toggle('covers', cov);
    this.update();

    const steps = this.switchSteps();
    const total = Math.max(...steps.map((s) => s.start + s.dur));
    const D = (ms: number) => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : ms);
    this.switchAnims.forEach((a) => a.cancel());
    this.switchAnims = steps.map(({ el, kf, start, dur, ease }) =>
      el.animate(kf, {
        delay: D(cov ? start : total - start - dur),
        duration: D(dur),
        easing: ease,
        fill: 'both',
        direction: cov ? 'normal' : 'reverse',
      }),
    );
    const g = ++this.switchGen;
    void Promise.all(this.switchAnims.map((a) => a.finished)).then(
      () => {
        if (g !== this.switchGen) return;
        this.switching = false;
        if (cov) {
          // Shelf rebuilds (a dig) happen out of sight while the crate is shown.
          this.bottom.style.visibility = 'hidden';
        } else {
          this.crateView.root.hidden = true;
          this.liner.hidden = true;
          this.switchAnims.forEach((a) => a.cancel());
          this.switchAnims = [];
        }
        this.update();
      },
      () => {},
    );
  }

  /** Back to the shelf at once (leaving the crate). */
  private resetView(): void {
    if (this.view === 'shelf' && !this.switching) return;
    this.switchGen++;
    this.switchAnims.forEach((a) => a.cancel());
    this.switchAnims = [];
    this.switching = false;
    this.view = 'shelf';
    this.cvKey = '';
    this.root.classList.remove('covers');
    this.bottom.style.visibility = '';
    this.crateView.root.hidden = true;
    this.liner.hidden = true;
  }

  /**
   * The crate's albums the crate view shows: all of them, or those the dig finds
   * (by album, artist or any song in it), or those with a song under the picked letter.
   */
  private visibleAlbums(open: Playlist): Album[] {
    const all = groupAlbums(open.tracks);
    if (this.dig.trim()) return all.filter((a) => matches(this.dig, a.title, a.artist) || a.tracks.some((t) => matches(this.dig, t.title, t.artist)));
    if (this.songLetter) {
      const shown = new Set(this.visibleTracks(open));
      return all.filter((a) => a.tracks.some((t) => shown.has(t)));
    }
    return all;
  }

  private recordOf(a: Album): CrateRecord {
    const cover = a.tracks.find((t) => t.playable) ?? a.tracks[0];
    const n = a.tracks.length;
    return {
      key: a.key,
      title: a.title,
      artist: a.artist,
      art: cover.art,
      playable: a.tracks.some((t) => t.playable),
      note: a.single ? 'single' : `${n} song${n === 1 ? '' : 's'}`,
    };
  }

  /** Fill the crate view with the crate's albums (or the ones the dig or letter keeps). */
  private syncCrateView(open: Playlist): void {
    const albums = this.visibleAlbums(open);
    if (!albums.length) return; // nothing matches: the crate keeps what it shows
    const key = `${open.id}:${albums.map((a) => `${a.key}#${a.tracks.length}`).join('|')}`;
    if (key === this.cvKey) return;
    // Afresh: the album on the wall goes in front if it is from this crate. A new filter: its first match.
    const onWall = this.cvKey === '' && this.s.nowPl === open.id ? albums.findIndex((a) => a.tracks.some((t) => t.index === this.s.rec)) : -1;
    this.cvKey = key;
    this.albums = albums;
    this.crateView.show(open, albums.map((a) => this.recordOf(a)), Math.max(0, onWall));
  }

  /**
   * The liner notes for the album in front: what is playing, the artist and
   * album, how many of its songs are in this crate, and those songs (click one
   * to play the album from there). Redrawn only when something in it changed.
   */
  private renderLiner(): void {
    const open = this.s.pl ? this.list(this.s.pl) : undefined;
    const a = this.albums.find((x) => x.key === this.frontKey);
    if (!open || !a || this.view !== 'covers') return;
    const s = this.s;
    const cur = this.currentTrack();
    const sig = [a.key, s.nowPl, s.rec, s.playing, cur.title, a.tracks.map((t) => (t.playable ? 1 : 0)).join('')].join('|');
    if (sig === this.linerSig) return;
    const fresh = !this.linerSig.startsWith(`${a.key}|`);
    this.linerSig = sig;

    // What is on the platter, whichever album is in front.
    const label = `${s.playing ? 'now playing' : 'needle up'} · ${cur.title}`;
    if (s.playing) this.linerNow.replaceChildren(h('span', { 'aria-hidden': 'true', class: 'ln-spin' }), label);
    else this.linerNow.replaceChildren(label);

    const here = s.nowPl === open.id;
    const n = a.tracks.length;
    // Down the first column, then the second.
    const list = h('ol', { class: 'ln-list', style: `--rows:${Math.ceil(n / 2)}` });
    a.tracks.forEach((t, j) => {
      const on = here && s.rec === t.index;
      const row = h(
        'button',
        {
          class: `ln-row${on ? ' on' : ''}${t.playable ? '' : ' sold'}`,
          'data-cur': 'sp',
          'aria-label': t.playable ? `Play ${a.title} from ${t.title}` : `${t.title}: sold out, can't be played here`,
          'aria-disabled': t.playable ? false : 'true',
          'aria-current': on ? 'true' : false,
          onclick: (e: MouseEvent) => this.pickAlbumSong(a, t, e),
        },
        h('span', { class: 'ln-n' }, String(j + 1).padStart(2, '0')),
        on && s.playing ? h('span', { 'aria-hidden': 'true', class: 'ln-spin' }) : null,
        h('span', { class: 'ln-ti' }, t.title),
      );
      list.append(h('li', {}, row));
    });
    this.linerBody.replaceChildren(
      h('div', { class: 'ln-artist' }, a.artist),
      h('div', { class: 'ln-album' }, a.title),
      h(
        'div',
        { class: 'ln-meta' },
        h('span', { class: 'ln-count' }, a.single ? 'single' : `${n} song${n === 1 ? '' : 's'}`),
        a.single ? `in the ${open.name} crate` : `of this album in the ${open.name} crate`,
      ),
      list,
    );
    if (fresh) {
      this.linerBody.classList.remove('ln-in');
      void this.linerBody.offsetWidth; // restart the animation
      this.linerBody.classList.add('ln-in');
    }
  }

  /** A song in the liner notes was clicked: play its album from that song. */
  private pickAlbumSong(a: Album, t: Track, e: MouseEvent): void {
    const pl = this.s.pl ? this.list(this.s.pl) : undefined;
    if (!pl || !t.playable) return;
    const from = this.flyFrom(e);
    if (this.defer(() => this.playAlbum(pl, a, from, t))) return;
    this.playAlbum(pl, a, from, t);
  }

  /** The switch, as steps for the way to covers. Positions depend on the shop's width. */
  private switchSteps(): SwitchStep[] {
    const W = this.root.offsetWidth;
    const steps: SwitchStep[] = [];
    const add = (el: HTMLElement, kf: Keyframe[], start: number, dur: number, ease = 'cubic-bezier(.45,0,.25,1)') =>
      steps.push({ el, kf, start, dur, ease });
    const sink = 'cubic-bezier(.5,0,.8,.4)';
    const popIn = 'cubic-bezier(.3,.7,.4,1)';

    // The spines and the divider drop out of sight in a wave, left to right.
    const shift = this.shift();
    for (const m of this.mounted.values()) {
      const x = m.x - shift + TRACK_LEFT;
      if (x > W + 40 || x + 200 < 0) continue;
      add(m.el, [{ translate: '0 0' }, { translate: '0 -18px', offset: 0.3 }, { translate: '0 340px' }], (Math.max(0, x) / W) * 380, 520, 'ease-in-out');
    }
    // The shelf, its lip and the floor slide down.
    if (this.shelfBack) add(this.shelfBack, [{ translate: '0 0' }, { translate: '0 300px' }], 300, 560, sink);
    if (this.shelfLip) add(this.shelfLip, [{ translate: '0 0' }, { translate: '0 110px' }], 260, 520, sink);
    add(this.floorEl, [{ translate: '0 0' }, { translate: '0 240px' }], 300, 560, sink);

    // The caption goes (the liner notes take its place) and the player moves down into the space.
    add(this.caption, [{ translate: '0 0', opacity: 1 }, { translate: `0 ${CAPTION_DROP / 3}px`, opacity: 0 }], 380, 420, 'ease-in');
    const k = parseFloat(this.root.style.getPropertyValue('--panel-k')) || 1;
    const panelH = this.panel.offsetHeight * k;
    const panelW = this.panel.offsetWidth * k;
    const panelTop = this.panel.offsetTop;
    const drop = Math.min(PANEL_DROP, FRAME_H - 12 - panelTop - panelH);
    add(this.panel, [{ translate: '0 0' }, { translate: `0 ${drop}px` }], 460, 720);

    // The record and its cover move down and to the left, growing a little.
    add(
      this.stage,
      [{ transform: 'none' }, { transform: `translate(${STAGE_MOVE.x}px,${STAGE_MOVE.y}px) scale(${STAGE_GROW})` }],
      460,
      780,
    );

    // Where things land; stickers there pop off, new ones only go elsewhere.
    const cx = W - CV_RIGHT;
    const stageL = (W - STAGE_W) / 2;
    const moved = (x: number, y: number): [number, number] => [
      stageL + COVER_CX + STAGE_MOVE.x + (x - COVER_CX) * STAGE_GROW,
      COVER_CY + STAGE_MOVE.y + (y - COVER_CY) * STAGE_GROW,
    ];
    const panelL = W - 32 - panelW;
    const noteR = Math.min(cx - 18, panelL - 16);
    const noteL = noteR - 370;
    this.root.style.setProperty('--dig-x', `${noteL}px`);
    this.root.style.setProperty('--dig-y', `${CV_BOTTOM + 18}px`);
    // The liner notes reach from the left edge to the dig note.
    const linerW = Math.min(LINER_MAX_W, noteL - 24 - LINER_LEFT);
    this.root.style.setProperty('--liner-w', `${linerW}px`);
    const keep: Rect[] = [
      [cx - 190, 160, cx + 190, CV_BOTTOM + 14], // the crate and its covers
      [...moved(430, 120), ...moved(935, 445)], // the record, cover and tonearm
      [LINER_LEFT - 10, LINER_TOP - 10, LINER_LEFT + linerW + 10, FRAME_H], // the liner notes
      [panelL - 10, panelTop + drop - 10, W, FRAME_H], // the player
      [noteL - 10, CV_BOTTOM + 8, noteR + 10, CV_BOTTOM + 150], // the dig note and the hint
    ];
    const hits = (x0: number, y0: number, x1: number, y1: number) =>
      keep.some(([a, b, c, d]) => x0 < c && x1 > a && y0 < d && y1 > b);

    let j = 0;
    const stays: Rect[] = [];
    for (const w of this.wall) {
      const r = w.root;
      const x = r.offsetLeft;
      const y = r.offsetTop;
      if (!hits(x, y, x + r.offsetWidth, y + r.offsetHeight)) {
        stays.push([x, y, x + r.offsetWidth, y + r.offsetHeight]);
        continue;
      }
      add(
        r,
        [{ scale: '1', rotate: '0deg' }, { scale: '1.18', rotate: '8deg', offset: 0.35 }, { scale: '0', rotate: '-24deg', opacity: 0 }],
        480 + Math.min(j++, 12) * 45,
        380,
        'ease-in',
      );
    }
    if (!this.card.hidden) add(this.card, [{ scale: '1', opacity: 1 }, { scale: '0', opacity: 0 }], 480, 380, 'ease-in');

    // New stickers don't go on the ones that stay either.
    keep.push(...stays);
    j = 0;
    for (const x of this.extra) {
      const s = x.s;
      const left = s.at === 'l' ? s.px : s.at === 'r' ? W - s.px : stageL + s.px;
      x.root.style.left = `${left}px`;
      x.root.style.top = `${s.py}px`;
      const off = left < 8 || left + s.w > W - 8 || hits(left, s.py, left + s.w, s.py + s.h);
      x.root.hidden = off;
      if (off) continue;
      add(
        x.root,
        [
          { scale: '0', rotate: '-25deg', opacity: 0 },
          { scale: '1.15', rotate: '5deg', opacity: 1, offset: 0.6 },
          { scale: '1', rotate: '0deg', opacity: 1 },
        ],
        980 + j++ * 50,
        420,
        popIn,
      );
    }

    // The crate rolls in from the right; the hint pops on.
    add(this.crateView.root, [{ translate: '800px 0' }, { translate: '-18px 0', offset: 0.8 }, { translate: '0 0' }], 1050, 780, 'cubic-bezier(.2,.7,.3,1)');
    add(this.flipHint, [{ scale: '0', opacity: 0 }, { scale: '1.15', opacity: 1, offset: 0.6 }, { scale: '1', opacity: 1 }], 1500, 420, popIn);
    add(this.liner, [{ translate: '0 60px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 1250, 560, popIn);
    return steps;
  }

  // ---------------------------------------------------------------- finding

  /** Rebuild the floor for a new filter, scrolled back to the start. */
  private refilter(animateAll: boolean): void {
    this.off = 0;
    this.tgt = 0;
    this.floorStale = true;
    this.floorEnter = animateAll;
    this.update();
  }

  private pickCrateLetter(L: string | null): void {
    this.dig = '';
    this.crateLetter = L;
    this.refilter(true);
  }

  private pickSongLetter(L: string | null): void {
    this.dig = '';
    this.songLetter = L;
    this.refilter(true);
  }

  private setSongBy(by: 'title' | 'artist'): void {
    if (by === this.songBy) return;
    this.songBy = by;
    this.songLetter = null; // a letter means something else now
    this.refilter(true);
  }

  /** Typing digs: the tabs go back to ALL; crates that stay keep their place. */
  private setDig(q: string): void {
    if (q === this.dig) return;
    this.dig = q;
    this.crateLetter = null;
    this.songLetter = null;
    this.refilter(false);
  }

  private clearDig(): void {
    this.dig = '';
    this.digInput.blur();
    this.refilter(false);
  }

  /** Start digging with the first typed character, from anywhere in the shop. */
  private startDig(ch: string): void {
    this.digNote.hidden = false;
    this.digInput.focus();
    this.setDig(this.dig + ch);
  }

  private onDigKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.clearDig();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      this.digPickFirst();
    }
  }

  /** Enter: open the first matching crate, or play the first matching song. */
  private digPickFirst(): void {
    const open = this.s.pl ? this.list(this.s.pl) : undefined;
    const fly = { x: 0, y: 360 };
    if (open && this.view === 'covers') {
      // The crate view: play the front album if it matches, else the first matching album.
      const albums = this.visibleAlbums(open).filter((a) => a.tracks.some((t) => t.playable));
      const a = albums.find((x) => x.key === this.crateView.front?.key) ?? albums[0];
      if (!a) return;
      this.digInput.blur();
      if (this.defer(() => this.playAlbum(open, a, fly))) return;
      this.playAlbum(open, a, fly);
    } else if (open) {
      const t = this.visibleTracks(open).find((x) => x.playable);
      if (!t) return;
      this.digInput.blur();
      if (this.defer(() => this.pick(open, t.index, fly))) return;
      this.pick(open, t.index, fly);
    } else {
      const pl = this.visibleCrates()[0];
      if (!pl) return;
      this.digInput.blur();
      if (this.defer(() => this.open(pl, fly))) return;
      this.open(pl, fly);
    }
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
    // Cover slot center: x = shop centre - 50 (stage x 590), y = 280; moved and grown in the crate view.
    const covers = this.view === 'covers';
    const k = covers ? STAGE_GROW : 1;
    const ox = this.root.offsetWidth / 2 - (STAGE_W / 2 - COVER_CX) + (covers ? STAGE_MOVE.x : 0);
    const oy = COVER_CY + (covers ? STAGE_MOVE.y : 0);
    return { x: Math.round((cx - ox) / k), y: Math.round((cy - oy) / k) };
  }

  private onMove(e: PointerEvent): void {
    const p = this.pt(e);
    const floor = p.y > WALL_H && this.view === 'shelf';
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
    if (this.view === 'covers') return;
    if (this.pt(e).y < DRAG_Y) return;
    if (e.target instanceof Element && e.target.closest('.panel')) return;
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
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (this.view === 'covers') {
      // Anywhere on the wall flips the crate (not over the player).
      if (e.target instanceof Element && e.target.closest('.panel')) return;
      // A long album's song list scrolls itself.
      const songs = e.target instanceof Element ? e.target.closest('.ln-list') : null;
      if (songs && songs.scrollHeight > songs.clientHeight + 1) return;
      e.preventDefault();
      this.crateView.wheel(d);
      return;
    }
    if (this.pt(e).y < WHEEL_Y) return;
    e.preventDefault();
    this.tgt += d * WHEEL_FACTOR;
  }

  private onKey(e: KeyboardEvent): void {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // Typing in the dig note (or any field) is handled there.
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    // A letter, digit or symbol starts digging (Space stays play / pause).
    if (e.key.length === 1 && e.key !== ' ' && this.card.hidden) {
      e.preventDefault();
      this.startDig(e.key);
      return;
    }
    // Holding ↑ / ↓ keeps flipping through the crate view.
    if (e.repeat && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    if (e.key === 'Escape' && this.dig) {
      this.clearDig();
      return;
    }
    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        this.step(-1);
        break;
      case 'ArrowRight':
        e.preventDefault();
        this.step(1);
        break;
      case 'ArrowUp':
      case 'ArrowDown':
        // Flip through the crate view.
        if (this.view !== 'covers') break;
        e.preventDefault();
        this.crateView.step(e.key === 'ArrowDown' ? 1 : -1);
        break;
      case ' ':
        e.preventDefault(); // also stops a focused button from clicking
        this.toggle();
        break;
      case 'Escape':
        // From the crate view back to the shelf, from the shelf back to the crates.
        if (this.view === 'covers') this.setView('shelf');
        else this.goCrates();
        break;
    }
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.timers.forEach((t) => clearTimeout(t));
  }
}
