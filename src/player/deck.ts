// The deck plays the record on the wall. The shop drives it; the deck reports
// back what the player actually did (the visitor can also use YouTube's own
// controls inside the player).
import type { Track } from '../data/types';

export interface DeckEvents {
  playing(): void;
  paused(): void;
  ended(): void;
  /** The video can't be played here (private, deleted, embedding disabled…). */
  failed(code: number): void;
}

export interface Deck {
  /** False for the sample data: nothing to play. */
  readonly real: boolean;
  cue(track: Track): void;
  play(): void;
  pause(): void;
}

export class SilentDeck implements Deck {
  readonly real = false;
  cue(): void {}
  play(): void {}
  pause(): void {}
}

const API_SRC = 'https://www.youtube.com/iframe_api';
let apiReady: Promise<void> | null = null;

function loadApi(): Promise<void> {
  apiReady ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) {
      resolve();
      return;
    }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const s = document.createElement('script');
    s.src = API_SRC;
    s.async = true;
    s.onerror = () => reject(new Error('could not load the YouTube player'));
    document.head.append(s);
  });
  return apiReady;
}

// YT.PlayerState values.
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;

/**
 * YouTube IFrame player, shown as-is (its terms: visible, uncovered,
 * at least 200×200, not restyled). Our controls sit next to it.
 */
export class YouTubeDeck implements Deck {
  readonly real = true;
  private player: YT.Player | null = null;
  private ready = false;
  private waiting: ((p: YT.Player) => void)[] = [];
  private cued: string | null = null;

  constructor(host: HTMLElement, events: DeckEvents) {
    const mount = document.createElement('div');
    host.replaceChildren(mount);
    void loadApi().then(() => {
      this.player = new YT.Player(mount, {
        width: '100%',
        height: '100%',
        playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => {
            this.ready = true;
            const jobs = this.waiting;
            this.waiting = [];
            for (const job of jobs) job(this.player!);
          },
          onStateChange: (e) => {
            if (e.data === PLAYING) events.playing();
            else if (e.data === PAUSED) events.paused();
            else if (e.data === ENDED) events.ended();
          },
          onError: (e) => {
            this.cued = null; // picking it again must cue it again
            events.failed(e.data);
          },
        },
      });
    });
  }

  private run(job: (p: YT.Player) => void): void {
    if (this.ready && this.player) job(this.player);
    else this.waiting.push(job);
  }

  cue(track: Track): void {
    const id = track.videoId;
    if (!id || id === this.cued) return;
    this.cued = id;
    // Drop queued play/pause for the previous record.
    if (!this.ready) this.waiting = [];
    this.run((p) => p.cueVideoById(id));
  }

  play(): void {
    this.run((p) => p.playVideo());
  }

  pause(): void {
    this.run((p) => {
      if (p.getPlayerState() === PLAYING) p.pauseVideo();
    });
  }
}
