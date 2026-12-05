// YouTube Data API v3: my playlists and their items. YouTube Music playlists
// are YouTube playlists underneath. Every page costs 1 quota unit (10,000/day),
// which is why the result is cached and only refreshed on request.

const BASE = 'https://www.googleapis.com/youtube/v3';

export interface YtThumb {
  url: string;
  width?: number;
  height?: number;
}

export interface YtThumbs {
  default?: YtThumb;
  medium?: YtThumb;
  high?: YtThumb;
  standard?: YtThumb;
  maxres?: YtThumb;
}

export interface YtPlaylist {
  id: string;
  snippet: { title: string; thumbnails?: YtThumbs };
  contentDetails?: { itemCount?: number };
}

export interface YtPlaylistItem {
  id: string;
  snippet: {
    title: string;
    position: number;
    videoOwnerChannelTitle?: string;
    /** The video's description; art tracks name their album in it (see albumOf). */
    description?: string;
    thumbnails?: YtThumbs;
    resourceId: { videoId: string };
  };
  contentDetails?: { videoId?: string };
  status?: { privacyStatus?: string };
}

/** One playlist as the API returned it. Cached raw; mapped to a crate on load. */
export interface RawCrate {
  playlist: YtPlaylist;
  items: YtPlaylistItem[];
}

export interface RawShop {
  fetchedAt: number;
  crates: RawCrate[];
}

/** The token expired or was revoked: sign in again. */
export class AuthError extends Error {}

async function get<T>(path: string, params: Record<string, string>, token: string): Promise<T> {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new AuthError('Your Google sign-in expired.');
  if (!res.ok) {
    let reason = `${res.status}`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body.error?.message) reason += `: ${body.error.message}`;
    } catch {
      /* no JSON body */
    }
    throw new Error(`YouTube API error ${reason}`);
  }
  return (await res.json()) as T;
}

async function allPages<T>(path: string, params: Record<string, string>, token: string): Promise<T[]> {
  const out: T[] = [];
  let pageToken: string | undefined;
  do {
    const page = await get<{ items?: T[]; nextPageToken?: string }>(
      path,
      { ...params, maxResults: '50', ...(pageToken ? { pageToken } : {}) },
      token,
    );
    out.push(...(page.items ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return out;
}

export function listPlaylists(token: string): Promise<YtPlaylist[]> {
  return allPages<YtPlaylist>('/playlists', { mine: 'true', part: 'snippet,contentDetails' }, token);
}

export function listItems(token: string, playlistId: string): Promise<YtPlaylistItem[]> {
  return allPages<YtPlaylistItem>('/playlistItems', { playlistId, part: 'snippet,contentDetails,status' }, token);
}

/**
 * Fetch every playlist and its items, one playlist at a time, calling
 * onCrate as each arrives so crates can slide in while the rest load.
 * A playlist that fails to load is skipped; an expired token stops everything.
 */
export async function fetchShop(
  token: string,
  onCrate: (crate: RawCrate, done: number, total: number) => void,
): Promise<RawShop> {
  const playlists = await listPlaylists(token);
  const crates: RawCrate[] = [];
  for (const [i, playlist] of playlists.entries()) {
    let items: YtPlaylistItem[] = [];
    try {
      items = await listItems(token, playlist.id);
    } catch (e) {
      if (e instanceof AuthError) throw e;
      console.warn(`Skipping playlist "${playlist.snippet.title}":`, e);
    }
    const crate = { playlist, items };
    crates.push(crate);
    onCrate(crate, i + 1, playlists.length);
  }
  return { fetchedAt: Date.now(), crates };
}
