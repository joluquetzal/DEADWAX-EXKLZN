import './style.css';
import { SAMPLE_PLAYLISTS } from './data/mock';
import { Shop, loadUnplayable, type Action } from './ui/shop';
import { AuthError, fetchShop, type RawCrate } from './youtube/api';
import { CLIENT_ID, forgetToken, prepareAuth, signIn, storedToken } from './youtube/auth';
import { loadShop, saveShop } from './youtube/cache';
import { mapShop } from './youtube/map';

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
 * The player panel is scaled back up so the YouTube player is never shown
 * smaller than its real size (YouTube's minimum is 200×200).
 */
function fit(): void {
  const scale = Math.min(window.innerHeight / FRAME_H, window.innerWidth / FRAME_W);
  shop.root.style.width = `${window.innerWidth / scale}px`;
  shop.root.style.transform = `scale(${scale})`;
  shop.root.style.setProperty('--panel-k', String(scale < 1 ? 1 / scale : 1));
}

fit();
shop.start();
window.addEventListener('resize', () => {
  fit();
  shop.resized();
});

// ---------------------------------------------------------------- crates from YouTube

let fetching = false;

function crateCount(n: number): string {
  return `${n} crate${n === 1 ? '' : 's'}`;
}

const refreshAction: Action = { label: 'Refresh crates', run: () => void openShop(false) };

function signedOutCard(error?: string): void {
  shop.showCard({
    title: 'Open the shop',
    note: CLIENT_ID
      ? 'Sign in with Google and your YouTube Music playlists come in as crates.'
      : 'Add your Google client ID to .env first (VITE_GOOGLE_CLIENT_ID; see the README), then restart npm run dev.',
    error,
    action: CLIENT_ID ? { label: 'Sign in with Google', run: () => void openShop(true) } : undefined,
  });
  shop.setNote('sample playlists', CLIENT_ID ? { label: 'Open the shop', run: () => void openShop(true) } : null);
}

/**
 * Sign in if needed, fetch every playlist and cache it. The first time (the
 * shop still shows the sample crates) crates slide in one by one as they
 * arrive; a refresh swaps them in once everything is loaded.
 */
async function openShop(firstTime: boolean): Promise<void> {
  if (fetching) return;
  let token = storedToken();
  if (!token) {
    try {
      token = await signIn();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (firstTime || shop.sourceKind === 'sample') signedOutCard(msg);
      else shop.setNote(`sign-in failed: ${msg}`, refreshAction);
      return;
    }
  }

  fetching = true;
  shop.showCard(null);
  shop.setNote('fetching crates…', null);
  const unplayable = loadUnplayable();
  const live = shop.sourceKind === 'sample';
  const arrived: RawCrate[] = [];
  try {
    const raw = await fetchShop(token, (crate, done, total) => {
      arrived.push(crate);
      shop.setNote(`fetching crates ${done}/${total}…`, null);
      if (live) {
        const lists = mapShop({ crates: arrived }, unplayable);
        if (lists.length) shop.setPlaylists(lists, 'youtube');
      }
    });
    await saveShop(raw);
    const lists = mapShop(raw, unplayable);
    if (lists.length === 0) {
      shop.showCard({
        title: 'The shop is empty',
        note: 'No playlists with songs were found on this Google account. Make one in YouTube Music, then refresh.',
        action: refreshAction,
      });
      shop.setNote('no playlists yet', refreshAction);
      return;
    }
    shop.setPlaylists(lists, 'youtube');
    shop.setNote(crateCount(lists.length), refreshAction);
  } catch (e) {
    if (e instanceof AuthError) forgetToken();
    const msg = e instanceof Error ? e.message : String(e);
    console.error(e);
    if (shop.sourceKind === 'sample') signedOutCard(msg);
    else shop.setNote(`refresh failed: ${msg}`, { label: e instanceof AuthError ? 'Sign in again' : 'Try again', run: () => void openShop(false) });
  } finally {
    fetching = false;
  }
}

async function boot(): Promise<void> {
  void prepareAuth().catch((e) => console.warn('Google sign-in unavailable:', e));
  const cached = await loadShop();
  const lists = cached ? mapShop(cached, loadUnplayable()) : [];
  if (lists.length) {
    shop.setPlaylists(lists, 'youtube');
    shop.setNote(crateCount(lists.length), refreshAction);
  } else {
    signedOutCard();
  }
}

void boot();
