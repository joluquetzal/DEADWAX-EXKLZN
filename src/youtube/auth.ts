// Google sign-in in the browser (Google Identity Services token client),
// read-only YouTube scope. The access token lasts about an hour; it is kept
// in sessionStorage so a reload doesn't ask again.

const GIS_SRC = 'https://accounts.google.com/gsi/client';
const SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';
const TOKEN_KEY = 'crate-digger.token';

export const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();

let client: google.accounts.oauth2.TokenClient | null = null;
let pending: { resolve: (token: string) => void; reject: (e: Error) => void } | null = null;
let preparing: Promise<void> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`could not load ${src}`));
    document.head.append(s);
  });
}

/**
 * Load Google's script ahead of time. The sign-in popup must open inside the
 * click that asks for it, so signIn() can't wait for a script download.
 */
export function prepareAuth(): Promise<void> {
  if (!CLIENT_ID) return Promise.resolve();
  preparing ??= loadScript(GIS_SRC).then(() => {
    client = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        const p = pending;
        pending = null;
        if (!p) return;
        if (r.error || !r.access_token) {
          p.reject(new Error(r.error_description ?? r.error ?? 'sign-in failed'));
          return;
        }
        try {
          sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: r.access_token, exp: Date.now() + r.expires_in * 1000 }));
        } catch {
          /* fine: we just ask again next time */
        }
        p.resolve(r.access_token);
      },
      error_callback: (e) => {
        const p = pending;
        pending = null;
        p?.reject(new Error(e.type === 'popup_closed' ? 'The sign-in window was closed.' : (e.message ?? e.type)));
      },
    });
  });
  return preparing;
}

/** A still-valid token from this browser session, if any. */
export function storedToken(): string | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const { token, exp } = JSON.parse(raw) as { token: string; exp: number };
    return exp - 60_000 > Date.now() ? token : null;
  } catch {
    return null;
  }
}

export function forgetToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* nothing to forget */
  }
}

/** Open Google's sign-in popup. Call from a click handler. */
export function signIn(): Promise<string> {
  if (!CLIENT_ID) return Promise.reject(new Error('VITE_GOOGLE_CLIENT_ID is not set in .env (see the README).'));
  if (!client) return Promise.reject(new Error('Google sign-in is still loading. Try again in a second.'));
  pending?.reject(new Error('superseded'));
  return new Promise((resolve, reject) => {
    pending = { resolve, reject };
    client!.requestAccessToken({ prompt: '' });
  });
}
