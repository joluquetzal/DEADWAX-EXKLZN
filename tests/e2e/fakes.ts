// Stand-ins for everything Google: Identity Services, the YouTube Data API,
// the IFrame player and i.ytimg.com thumbnails. Installed per test with
// page.route(), so every test starts from a known shop.
import type { Page, Route } from '@playwright/test';
import { crc32, deflateSync } from 'node:zlib';

// ------------------------------------------------------------------ fixture

export interface FakeItem {
  videoId: string;
  title: string;
  channel?: string; // absent = deleted / private
  privacy?: string;
  /** Written in the description the way YouTube Music art tracks do. */
  album?: string;
}

export interface FakePlaylist {
  id: string;
  title: string;
  items: FakeItem[];
}

const COLORS = ['#c0392b', '#2471a3', '#1e8449', '#b9770e', '#7d3c98', '#117a65', '#a04000', '#1f618d'];

/** The solid colour a fake thumbnail is painted in (also its sampled album colour). */
export function colorFor(videoId: string): string {
  let h = 0;
  for (const ch of videoId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export const FAIL_ID = 'vFAILembed1'; // the player refuses this one (error 150)

const track = (pl: string, n: number, title?: string): FakeItem => ({
  videoId: `v${pl}${String(n).padStart(3, '0')}`.padEnd(11, 'x').slice(0, 11),
  title: title ?? `${pl} Song ${n}`,
  channel: `Artist ${n % 7} - Topic`,
});

export function defaultShop(): FakePlaylist[] {
  return [
    {
      id: 'PLnight',
      title: 'Late Night',
      items: [
        track('NT', 0, 'Neon Static'),
        { videoId: 'vDELETED001', title: 'Deleted video', privacy: 'privacyStatusUnspecified' },
        { videoId: FAIL_ID, title: 'Blocked Song', channel: 'Label - Topic' },
        // Two editions of one album: one album in the crate view.
        { ...track('NT', 3, 'Slow Lanes'), album: 'Underpass' },
        { ...track('NT', 4, 'Tunnel Light'), channel: 'Artist 3 - Topic', album: 'Underpass (Deluxe Edition)' },
        track('NT', 5, 'Rearview'),
      ],
    },
    { id: 'PLempty', title: 'Empty One', items: [] },
    { id: 'PLlong', title: 'Long Haul', items: Array.from({ length: 260 }, (_, n) => track('LH', n, `Long Song ${n}`)) },
    { id: 'PLduo', title: 'Duo', items: [track('DU', 0, 'First of Two'), track('DU', 1, 'Second of Two')] },
  ];
}

// ------------------------------------------------------------------ fake scripts

/** Google Identity Services: requestAccessToken() answers like the real popup. */
const GIS_JS = `
window.__gis = window.__gis || { requests: 0, deny: false };
window.google = { accounts: { oauth2: { initTokenClient(cfg) {
  return { requestAccessToken() {
    window.__gis.requests++;
    setTimeout(() => {
      if (window.__gis.deny) cfg.error_callback && cfg.error_callback({ type: 'popup_closed' });
      else cfg.callback({ access_token: 'fake-token-' + window.__gis.requests, expires_in: 3600 });
    }, 40);
  } };
} } } };`;

/**
 * YouTube IFrame API: a player that logs every call to window.__yt.calls,
 * fails the ids in window.__ytFail with error 150, and ends on window.__yt.player.end().
 */
const YT_JS = `
(() => {
  window.__yt = window.__yt || { calls: [], player: null };
  class Player {
    constructor(el, o) {
      this.o = o; this.state = -1; this.id = null;
      const d = document.createElement('div');
      d.className = 'fake-yt'; d.style.cssText = 'width:100%;height:100%;background:#222';
      el.replaceWith(d); this.el = d; window.__yt.player = this;
      setTimeout(() => o.events && o.events.onReady && o.events.onReady({ target: this }), 20);
    }
    emit(s) { this.state = s; this.o.events && this.o.events.onStateChange && this.o.events.onStateChange({ target: this, data: s }); }
    fails(id) { return (window.__ytFail || []).includes(id); }
    cueVideoById(id) {
      window.__yt.calls.push(['cue', id]); this.id = id; this.el.dataset.video = id;
      if (this.fails(id)) { setTimeout(() => this.o.events.onError({ target: this, data: 150 }), 30); return; }
      this.emit(5);
    }
    loadVideoById(id) { this.cueVideoById(id); this.playVideo(); }
    playVideo() {
      window.__yt.calls.push(['play', this.id]);
      if (this.fails(this.id)) return;
      setTimeout(() => this.emit(1), 30);
      // Like YouTube enforcing a block (or failing) a few seconds into playback.
      const late = (window.__ytFailAfter || {})[this.id];
      if (late) setTimeout(() => this.o.events.onError({ target: this, data: late }), 400);
    }
    pauseVideo() { window.__yt.calls.push(['pause', this.id]); setTimeout(() => this.emit(2), 30); }
    getPlayerState() { return this.state; }
    destroy() {}
    end() { this.emit(0); }
  }
  window.YT = { Player, PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } };
  setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
})();`;

// ------------------------------------------------------------------ PNG thumbnails

function png(hex: string, w = 64, h = 36): Buffer {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const row = Buffer.alloc(1 + w * 3);
  for (let x = 0; x < w; x++) row.set([r, g, b], 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------ install

export interface Fake {
  shop: FakePlaylist[];
  /** Data API answers 401 while true. */
  expired: boolean;
  apiCalls: string[];
}

const thumbs = (id: string) => ({
  medium: { url: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, width: 320, height: 180 },
  high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, width: 480, height: 360 },
});

function page50<T>(all: T[], token: string | null): { items: T[]; nextPageToken?: string } {
  const start = token ? Number(token) : 0;
  const items = all.slice(start, start + 50);
  return start + 50 < all.length ? { items, nextPageToken: String(start + 50) } : { items };
}

async function api(route: Route, fake: Fake): Promise<void> {
  const url = new URL(route.request().url());
  fake.apiCalls.push(url.pathname.split('/').pop() + (url.searchParams.get('playlistId') ? `:${url.searchParams.get('playlistId')}` : ''));
  const auth = route.request().headers()['authorization'] ?? '';
  if (fake.expired || !auth.startsWith('Bearer fake-token')) {
    await route.fulfill({ status: 401, json: { error: { code: 401, message: 'Invalid Credentials' } } });
    return;
  }
  const token = url.searchParams.get('pageToken');
  if (url.pathname.endsWith('/playlists')) {
    const all = fake.shop.map((p) => ({ id: p.id, snippet: { title: p.title }, contentDetails: { itemCount: p.items.length } }));
    await route.fulfill({ json: page50(all, token) });
    return;
  }
  const pl = fake.shop.find((p) => p.id === url.searchParams.get('playlistId'));
  if (!pl) {
    await route.fulfill({ status: 404, json: { error: { code: 404, message: 'playlistNotFound' } } });
    return;
  }
  const all = pl.items.map((it, i) => ({
    id: `${pl.id}-item-${i}`,
    snippet: {
      title: it.title,
      position: i,
      videoOwnerChannelTitle: it.channel,
      description: it.album
        ? `Provided to YouTube by Fake Label\n\n${it.title} · ${(it.channel ?? '').replace(/ - Topic$/, '')}\n\n${it.album}\n\n℗ 2024 Fake Label\n\nAuto-generated by YouTube.`
        : '',
      thumbnails: it.channel ? thumbs(it.videoId) : {},
      resourceId: { videoId: it.videoId },
    },
    contentDetails: { videoId: it.videoId },
    status: { privacyStatus: it.privacy ?? 'public' },
  }));
  await route.fulfill({ json: page50(all, token) });
}

/** Fake every Google endpoint for this page. Returns the mutable fake state. */
export async function installFakes(
  page: Page,
  opts: { shop?: FakePlaylist[]; failIds?: string[]; failAfterPlaying?: Record<string, number> } = {},
): Promise<Fake> {
  const fake: Fake = { shop: opts.shop ?? defaultShop(), expired: false, apiCalls: [] };
  await page.addInitScript(
    ([ids, late]) => {
      const w = window as unknown as { __ytFail: string[]; __ytFailAfter: Record<string, number> };
      w.__ytFail = ids;
      w.__ytFailAfter = late;
    },
    [opts.failIds ?? [FAIL_ID], opts.failAfterPlaying ?? {}] as const,
  );
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: GIS_JS }));
  await page.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: YT_JS }));
  await page.route('https://www.googleapis.com/youtube/v3/**', (r) => api(r, fake));
  await page.route('https://i.ytimg.com/**', (r) => {
    const id = new URL(r.request().url()).pathname.split('/')[2];
    return r.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: png(colorFor(id)) });
  });
  // Fonts: not needed to test behaviour; keep the suite offline.
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  return fake;
}
