// Sample playlists, ported from the prototype's mock data generator
// (PAL, ARTS, TITLES, ARTISTS, PLAYLISTS, LISTS). The same seeds give the
// same titles, colours and spine sizes as prototype "G".
import { ARTS, PAL } from '../lib/palette';
import type { Playlist, Track } from './types';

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

const ALBUMS = ['Night Shift', 'Kitchen Radio', 'Quiet Rooms', 'Tape Deck Summer', 'Second Wind', 'Grey Weather'];

function makeTrack(listId: string, k: number, j: number, count: number): Track {
  const p = (k * 5 + j * 3) % PAL.length;
  const [c1, c2, fg] = PAL[p];
  // Runs of three songs share an artist and album; every fourth song is a single.
  const run = Math.floor(j / 3);
  return {
    id: `${listId}-${j}`,
    index: j,
    title: TITLES[(k * 23 + j * 11) % TITLES.length],
    artist: ARTISTS[(k * 7 + run * 5) % ARTISTS.length],
    album: run % 4 === 3 ? undefined : `${ALBUMS[(k + run) % ALBUMS.length]}${run % 3 === 1 && j % 3 === 2 ? ' (Deluxe Edition)' : ''}`,
    c1,
    c2,
    fg,
    art: ARTS[(p + j) % ARTS.length](c1, c2),
    side: sideLabel(j, count),
    spineW: 42 + ((j * 7 + k * 3) % 5) * 5,
    spineH: 236 + ((j * 13 + k) % 4) * 12,
    playable: true,
  };
}

export const SAMPLE_PLAYLISTS: Playlist[] = PLAYLISTS.map(([id, name, count], k) => ({
  id,
  name,
  index: k,
  tracks: Array.from({ length: count }, (_, j) => makeTrack(id, k, j, count)),
}));
