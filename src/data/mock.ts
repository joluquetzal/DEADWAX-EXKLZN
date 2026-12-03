// Sample playlists, ported from the prototype's mock data generator
// (PAL, ARTS, TITLES, ARTISTS, PLAYLISTS, LISTS). The same seeds give the
// same titles, colours and spine sizes as prototype "G".
import type { Playlist, Track } from './types';

/** [album colour, accent, text on album colour] */
const PAL: [string, string, string][] = [
  ['#1d2b64', '#f2c14e', '#ffffff'], ['#7b1e3a', '#f4a6b8', '#ffffff'], ['#145340', '#c8e6a0', '#ffffff'],
  ['#f2c14e', '#e63b2e', '#141210'], ['#f4a6b8', '#1d2b64', '#141210'], ['#a8d8ea', '#ff7a45', '#141210'],
  ['#ff7a45', '#141210', '#141210'], ['#3b2f6b', '#8ec5e8', '#ffffff'], ['#e8dcc4', '#b3261e', '#141210'],
  ['#0f3d56', '#ffd23f', '#ffffff'], ['#b3261e', '#fff8e6', '#ffffff'], ['#2b2b2b', '#ff8fb1', '#ffffff'],
  ['#c8e6a0', '#145340', '#141210'],
];

/** Generated cover patterns (CSS backgrounds) from two colours. */
const ARTS: ((a: string, b: string) => string)[] = [
  (a, b) => `radial-gradient(circle at 32% 66%,${b} 0 21%,transparent 22%),${a}`,
  (a, b) => `repeating-linear-gradient(135deg,${a} 0 18px,${b} 18px 36px)`,
  (a, b) => `linear-gradient(180deg,${a} 0 58%,${b} 58% 64%,${a} 64% 70%,${b} 70%)`,
  (a, b) => `conic-gradient(from 90deg at 58% 62%,${b} 0 25%,${a} 0)`,
  (a, b) => `repeating-radial-gradient(circle at 72% 78%,${a} 0 14px,${b} 14px 28px)`,
  (a, b) => `radial-gradient(circle,${b} 0 4px,transparent 5px) 0 0/22px 22px,${a}`,
];

const TITLES = [
  'Neon Static', 'Slow Lanes', 'Tunnel Light', 'Rearview', 'Exit 14', 'Amber Hours', 'Green Signals',
  'Lemon Table', 'Pan Fire', 'Bread Day', 'Open Window', 'Slow Simmer', 'Salt and Honey', 'Quiet Grid',
  'Paper Rain', 'Deep Work', 'Low Tide', 'Blank Page', 'Long Form', 'Summer 09', 'Dial-Up Love',
  'Mixtape No. 4', 'Locker Room', 'Last Bell', 'Burnt CD', 'Redline', 'Sprint Mode', 'Heavy Air',
  'Final Set', 'Go Again', 'Cooldown', 'Grey Glass', 'Umbrella Club', 'Window Seat', 'Puddles',
  'Tea and Static', 'Drizzle', 'Copper Moon', 'Velvet Exit', 'Parking Lot Prayer', 'Satellite Kids',
  'Orange Hour', 'Fold the Map', 'Night Bus', 'Sugar Wire', 'Kite Season', 'Basement Hum',
  'Old Polaroid', 'Static Bloom', 'Third Floor', 'Glass Harbor', 'Motel Pool', 'Cassette Ghost',
  'Hollow Drum', 'Northbound', 'Late Checkout', 'Soft Focus', 'Rooftop Radio', 'Postcard Weather',
  'Dust and Chrome', 'Phone Cord Blue', 'Marble Steps', 'Lantern Street', 'Sleepy Engines',
];

const ARTISTS = [
  'Parallel Ghosts', 'Mira Vale', 'The Halves', 'Okoye and Strand', 'Soft Machines Club', 'Lune',
  'Hollow Pines', 'Casa Brisa', 'Tito and the Salt', 'Marlo Sun', 'Pia Contreras', 'The Copper Trio',
  'Ines Valdo', 'Anselm Reed', 'Nomi', 'Field Notes', 'Kaito Arai', 'Elm Room', 'Yara Stone',
  'The Parkers', 'Blue Modem', 'Various Kids', 'Dani Fox', 'Highway Fives', 'Cassidy Wren',
  'Voltage Kid', 'Aya Ono', 'Iron Lotus', 'Dre Okafor', 'Pulse Union',
];

/** [id, name, track count] */
const PLAYLISTS: [string, string, number][] = [
  ['night', 'Late Night Drive', 28],
  ['kitchen', 'Sunday Kitchen', 22],
  ['focus', 'Focus', 26],
  ['throwback', 'Throwback', 30],
  ['workout', 'Workout', 24],
  ['rain', 'Rainy Day', 22],
];

/** First half of the playlist is side A, second half side B. */
export function sideLabel(i: number, n: number): string {
  const half = Math.ceil(n / 2);
  return i < half ? `A${i + 1}` : `B${i - half + 1}`;
}

function makeTrack(listId: string, k: number, j: number, count: number): Track {
  const p = (k * 5 + j * 3) % PAL.length;
  const [c1, c2, fg] = PAL[p];
  return {
    id: `${listId}-${j}`,
    index: j,
    title: TITLES[(k * 23 + j * 11) % TITLES.length],
    artist: ARTISTS[(k * 7 + j * 5 + (j >> 1)) % ARTISTS.length],
    c1,
    c2,
    fg,
    art: ARTS[(p + j) % ARTS.length](c1, c2),
    side: sideLabel(j, count),
    spineW: 42 + ((j * 7 + k * 3) % 5) * 5,
    spineH: 236 + ((j * 13 + k) % 4) * 12,
  };
}

export const SAMPLE_PLAYLISTS: Playlist[] = PLAYLISTS.map(([id, name, count], k) => ({
  id,
  name,
  index: k,
  tracks: Array.from({ length: count }, (_, j) => makeTrack(id, k, j, count)),
}));
