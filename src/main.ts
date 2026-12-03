import './style.css';
import { SAMPLE_PLAYLISTS } from './data/mock';
import { Shop } from './ui/shop';

/**
 * Narrowest shop width in frame pixels. The stage is a centered 1280 frame;
 * below 1560 the enlarged player panel would reach the record and tonearm.
 */
const FRAME_W = 1560;
const FRAME_H = 920;

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app not found');

const shop = new Shop(SAMPLE_PLAYLISTS);
app.append(shop.root);

/**
 * Scale the 920-tall reference frame to fit the window. The shop is as wide as
 * the window (in frame pixels), so crates and the wall reach both edges.
 */
function fit(): void {
  const scale = Math.min(window.innerHeight / FRAME_H, window.innerWidth / FRAME_W);
  shop.root.style.width = `${window.innerWidth / scale}px`;
  shop.root.style.transform = `scale(${scale})`;
}

fit();
shop.start();
window.addEventListener('resize', () => {
  fit();
  shop.resized();
});
