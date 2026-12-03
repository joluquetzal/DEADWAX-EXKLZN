// Album colour sampled from the cover on a canvas, cached per video ID.
// i.ytimg.com sends Access-Control-Allow-Origin: *, so the canvas stays clean;
// if it ever doesn't, sampling fails and the hash palette colour stays.
import type { Track } from '../data/types';
import { coverArt, deriveColors } from './palette';
import { loadJson, saveJson } from './store';

const KEY = 'crate-digger.colors.v1';
const SIZE = 24;
const CONCURRENCY = 4;

const cache: Record<string, string> = loadJson(KEY, {});
let saveTimer = 0;

function remember(videoId: string, color: string): void {
  cache[videoId] = color;
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => saveJson(KEY, cache), 500);
}

export function cachedColor(videoId: string): string | undefined {
  return cache[videoId];
}

/** Set a track's colours from its album colour and rebuild its cover background. */
export function applyColor(t: Track, color: string): void {
  const d = deriveColors(color);
  t.c1 = d.c1;
  t.c2 = d.c2;
  t.fg = d.fg;
  t.colored = true;
  if (t.thumb) t.art = coverArt(t.thumb, t.c1);
}

function toHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

/**
 * Dominant colour of the center square (the album art inside a 16:9 thumbnail).
 * Pixels are bucketed by colour; saturated buckets weigh more so a cover's
 * colour wins over grey backgrounds. Near-black and near-white are skipped
 * unless that is all there is.
 */
function dominant(img: HTMLImageElement): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
  const data = ctx.getImageData(0, 0, SIZE, SIZE).data; // throws if the canvas is tainted

  const buckets = new Map<number, { w: number; r: number; g: number; b: number }>();
  const plain = { w: 0, r: 0, g: 0, b: 0 };
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    plain.w++; plain.r += r; plain.g += g; plain.b += b;
    if (max < 28 || min > 232) continue;
    const sat = max === 0 ? 0 : (max - min) / max;
    const w = 1 + sat * 3;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bk = buckets.get(key) ?? { w: 0, r: 0, g: 0, b: 0 };
    bk.w += w; bk.r += r * w; bk.g += g * w; bk.b += b * w;
    buckets.set(key, bk);
  }
  let best: { w: number; r: number; g: number; b: number } | null = null;
  for (const bk of buckets.values()) if (!best || bk.w > best.w) best = bk;
  if (best) return toHex(best.r / best.w, best.g / best.w, best.b / best.w);
  return plain.w ? toHex(plain.r / plain.w, plain.g / plain.w, plain.b / plain.w) : null;
}

function sample(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        resolve(dominant(img));
      } catch {
        resolve(null); // tainted canvas: keep the palette colour
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// A small queue so opening a 300-track crate doesn't fire 300 image loads at once.
const queue: { t: Track; done: (t: Track) => void }[] = [];
const queued = new Set<string>();
let running = 0;

function pump(): void {
  while (running < CONCURRENCY && queue.length) {
    const job = queue.shift()!;
    running++;
    void sample(job.t.thumb!).then((color) => {
      running--;
      queued.delete(job.t.id);
      if (color && job.t.videoId) {
        remember(job.t.videoId, color);
        applyColor(job.t, color);
        job.done(job.t);
      }
      pump();
    });
  }
}

/**
 * Sample a track's cover colour in the background and call done() if it
 * changed. `urgent` puts it at the front (the record going onto the wall).
 */
export function colorize(t: Track, done: (t: Track) => void, urgent = false): void {
  if (t.colored || !t.thumb || !t.videoId) return;
  const known = cache[t.videoId];
  if (known) {
    applyColor(t, known);
    done(t);
    return;
  }
  if (queued.has(t.id)) {
    if (urgent) {
      const i = queue.findIndex((j) => j.t.id === t.id);
      if (i > 0) queue.unshift(queue.splice(i, 1)[0]);
    }
    return;
  }
  queued.add(t.id);
  if (urgent) queue.unshift({ t, done });
  else queue.push({ t, done });
  pump();
}
