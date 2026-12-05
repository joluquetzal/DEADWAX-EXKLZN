// Albums inside a crate: the crate's songs grouped by the album they come from.
// Only the songs in the playlist are in an album here (not the whole release).
import type { Track } from './types';

export interface Album {
  key: string;
  /** The album's name without edition tags ("Deluxe", "Remastered"…); a single's song title. */
  title: string;
  artist: string;
  /** In playlist order. */
  tracks: Track[];
  /** A song with no album: an album of one. */
  single: boolean;
}

/**
 * The album named in a YouTube Music art track's description:
 *
 *   Provided to YouTube by Label
 *
 *   Song · Artist
 *
 *   Album
 *
 *   ℗ 2019 Label
 */
export function albumOf(description?: string): string | undefined {
  if (!description?.startsWith('Provided to YouTube by')) return undefined;
  const paras = description.split(/\r?\n\s*\r?\n/).map((p) => p.trim());
  const at = paras.findIndex((p) => p.includes(' · '));
  const album = at >= 0 ? paras[at + 1] : undefined;
  if (!album || album.includes('\n') || /^(℗|©|Released on|Auto-generated)/.test(album)) return undefined;
  return album;
}

/** Words that name an edition, not a different album. */
const EDITION =
  /\b(deluxe|edition|remaster(ed)?|expanded|anniversary|bonus|special|collector'?s|reissue|version|explicit|clean|mono|stereo|platinum|complete|extended|legacy|tour|bonus tracks?)\b/i;

/**
 * The album without its edition: "Abbey Road (Remastered 2019)", "Abbey Road
 * [Super Deluxe Edition]", "Abbey Road - 50th Anniversary" and "Abbey Road
 * Deluxe" are all "Abbey Road".
 */
export function albumBase(name: string): string {
  let s = name.trim();
  for (;;) {
    const m = s.match(/\s*(?:\(([^()]*)\)|\[([^[\]]*)\]|\s[-–—]\s([^-–—]*))\s*$/);
    if (!m || m.index === undefined || m.index === 0) break;
    const inner = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (!EDITION.test(inner) && !/^\d{4}$/.test(inner)) break;
    s = s.slice(0, m.index).trim();
  }
  const bare = s.replace(/\s+(super\s+)?deluxe(\s+(edition|version))?$/i, '').trim();
  return bare || s || name;
}

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Group songs into albums by album (any edition) and artist, in order of first appearance. */
export function groupAlbums(tracks: Track[]): Album[] {
  const byKey = new Map<string, Album>();
  const out: Album[] = [];
  for (const t of tracks) {
    const base = t.album ? albumBase(t.album) : '';
    const key = base ? `${fold(t.artist)}|${fold(base)}` : `single|${t.id}`;
    let a = byKey.get(key);
    if (!a) {
      a = { key, title: base || t.title, artist: t.artist, tracks: [], single: !base };
      byKey.set(key, a);
      out.push(a);
    }
    a.tracks.push(t);
  }
  return out;
}
