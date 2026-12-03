// The shape every data source (the sample data now, YouTube later) produces.
// One playlist = one crate; one track = one spine / record.

export interface Track {
  /** Stable id. The YouTube video ID once real data arrives. */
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
  /** CSS background for the cover. A thumbnail URL later. */
  art: string;
  /** Side label: A1…An for the first half, B1…Bn for the second. */
  side: string;
  /** Spine size in px (width 42–62, height 236–272). */
  spineW: number;
  spineH: number;
}

export interface Playlist {
  id: string;
  name: string;
  /** Position among the playlists; picks the crate and divider-card style. */
  index: number;
  tracks: Track[];
}
