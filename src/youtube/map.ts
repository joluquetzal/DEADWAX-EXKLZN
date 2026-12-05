// API results → crates and records.
import { albumOf } from '../data/albums';
import { sideLabel } from '../data/mock';
import type { Playlist, Track } from '../data/types';
import { applyColor, cachedColor } from '../lib/extract';
import { hash } from '../lib/hash';
import { ARTS, coverArt, paletteFor } from '../lib/palette';
import type { RawCrate, RawShop, YtPlaylistItem, YtThumbs } from './api';

const GONE_TITLES = new Set(['Private video', 'Deleted video']);

/**
 * The cover image. YouTube Music art tracks ("Artist - Topic") have the square
 * album art inside a 16:9 thumbnail, so a center crop is the cover. maxres and
 * medium are 16:9; high and standard are 4:3 with letterbox bars, last resort.
 */
export function bestThumb(t?: YtThumbs): string | undefined {
  return (t?.maxres ?? t?.medium ?? t?.standard ?? t?.high ?? t?.default)?.url;
}

/** "Artist - Topic" → "Artist". */
export function cleanArtist(channel?: string): string {
  return (channel ?? '').replace(/\s+-\s+Topic$/i, '').trim();
}

function mapTrack(it: YtPlaylistItem, j: number, n: number, unplayable: ReadonlySet<string>): Track {
  const videoId = it.contentDetails?.videoId ?? it.snippet.resourceId.videoId;
  const h = hash(videoId);
  const privacy = it.status?.privacyStatus;
  const gone =
    GONE_TITLES.has(it.snippet.title) || privacy === 'private' || privacy === 'privacyStatusUnspecified' || !it.snippet.videoOwnerChannelTitle;
  const thumb = gone ? undefined : bestThumb(it.snippet.thumbnails);
  const [c1, c2, fg] = paletteFor(h);
  const t: Track = {
    id: it.id,
    index: j,
    title: it.snippet.title,
    artist: cleanArtist(it.snippet.videoOwnerChannelTitle) || 'Unknown artist',
    c1,
    c2,
    fg,
    art: thumb ? coverArt(thumb, c1) : ARTS[h % ARTS.length](c1, c2),
    side: sideLabel(j, n),
    spineW: 42 + (h % 5) * 5,
    spineH: 236 + ((h >>> 3) % 4) * 12,
    album: gone ? undefined : albumOf(it.snippet.description),
    playable: !gone && !unplayable.has(videoId),
    videoId,
    thumb,
  };
  const known = cachedColor(videoId);
  if (known && thumb) applyColor(t, known);
  return t;
}

export function mapCrate(raw: RawCrate, index: number, unplayable: ReadonlySet<string>): Playlist | null {
  const items = [...raw.items].sort((a, b) => a.snippet.position - b.snippet.position);
  if (items.length === 0) return null; // nothing to put in the crate
  return {
    id: raw.playlist.id,
    name: raw.playlist.snippet.title,
    index,
    tracks: items.map((it, j) => mapTrack(it, j, items.length, unplayable)),
  };
}

/** Playlists in YouTube's order; empty ones are left out. */
export function mapShop(raw: Pick<RawShop, 'crates'>, unplayable: ReadonlySet<string>): Playlist[] {
  const out: Playlist[] = [];
  for (const c of raw.crates) {
    const pl = mapCrate(c, out.length, unplayable);
    if (pl) out.push(pl);
  }
  return out;
}
