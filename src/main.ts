import './style.css';
import { SAMPLE_PLAYLISTS } from './data/mock';
import { onColor, wallField } from './lib/color';

// UI.1: the bare shop (wall in the first track's colour, floor, status line)
// over the sample data. The real stage arrives in UI.2.

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app not found');

const playlists = SAMPLE_PLAYLISTS;
const first = playlists[0].tracks[0];
const field = wallField(first.c1);
const ink = onColor(field);

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const shop = el('div', 'shop');
shop.style.backgroundColor = field;

const floor = el('div', 'floor');
floor.setAttribute('aria-hidden', 'true');

const status = el('div', 'status');
status.style.color = ink;
status.append(el('span', 'status-dot'), 'Needle up · sample playlists');

const stage = el('div', 'stage');
const note = el('div', 'scaffold-note');
note.append(
  el('h1', undefined, 'Crate Digger'),
  el('p', undefined, `${playlists.length} sample crates loaded`),
);
const list = el('ul');
for (const pl of playlists) {
  list.append(el('li', undefined, `${pl.name} · ${pl.tracks.length} records · front: ${pl.tracks[0].title}`));
}
note.append(list);
stage.append(note);

shop.append(floor, stage, status);
app.append(shop);
