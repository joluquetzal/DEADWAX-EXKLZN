// The shape every data source (sample data, YouTube) produces.
// One playlist = one crate; one track = one spine / record.
// Tracks are mutable: colours arrive later (sampled from the cover) and a
// track can turn unplayable when the player refuses it.

export interface Track {
  /** Unique within the shop (a playlist item can repeat a video). */
  id: string;
  /** Position in the playlist, 0-based. */
  index: number;
  title: string;
  artist: string;
  /** Album colour: wall, spine and label. */
  c1: string;
  /** Accent colour: spine cap, sticker theme. */
  c2: string;
  /** Text colour on c1. */
  fg: string;
  /** CSS background for the cover (the thumbnail, or a pattern for sample data). */
  art: string;
  /** Side label: A1…An for the first half, B1…Bn for the second. */
  side: string;
  /** Spine size in px (width 42–62, height 236–272). */
  spineW: number;
  spineH: number;
  /** The album it is from (YouTube Music art tracks say so in their description); absent = a single. */
  album?: string;
  /** False for private, deleted or non-embeddable videos (SOLD OUT). */
  playable: boolean;
  /** YouTube video ID; absent for sample data. */
  videoId?: string;
  /** Cover image URL (YouTube Music art), used for colour sampling. */
  thumb?: string;
  /** True once c1 comes from the cover itself rather than the hash palette. */
  colored?: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  /** Position among the playlists; picks the crate and divider-card style. */
  index: number;
  tracks: Track[];
}
