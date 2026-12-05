# Crate Digger

A record shop on top of your own YouTube Music playlists. Every playlist is a
crate on the shop floor; open one and the songs stand as spines; pick one and
it flies onto the wall, the record slides out, the needle drops and the song
plays through the YouTube player.

Personal use, on your own computer (`http://localhost:5173`). No backend, no
other users. The design brief and prototype are in `crate-digger-handoff/`;
progress is in `docs/roadmap.md`.

## Run it

Needs Node 20 or newer.

```sh
npm install
npm run dev
```

Open http://localhost:5173 and keep the terminal open while you use it.
Without a Google client ID the shop shows sample crates (no sound) and a card
asking you to set one up.

## Google Cloud setup (once)

The app reads your playlists with the YouTube Data API and signs you in with
Google in the browser. You need your own OAuth client ID:

1. Go to https://console.cloud.google.com/ and create a project (any name, e.g. "Crate Digger").
2. **APIs & Services → Library**: search for **YouTube Data API v3** and click **Enable**.
3. **APIs & Services → OAuth consent screen** (also called "Google Auth Platform"):
   - User type: **External**.
   - App name and your email as support and developer contact; everything else can stay empty.
   - Scopes: you can skip this page (the app asks for `youtube.readonly` itself).
   - Leave the publishing status on **Testing**, and under **Test users / Audience** add
     the Google account whose YouTube Music playlists you want to see.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**: `http://localhost:5173`
   - No redirect URIs needed. Create it and copy the **Client ID** (it ends in `.apps.googleusercontent.com`).
5. In this folder, copy `.env.example` to `.env` and paste the ID:

   ```
   VITE_GOOGLE_CLIENT_ID=1234567890-abc123.apps.googleusercontent.com
   ```

6. Restart `npm run dev` (Vite reads `.env` at start), reload the page and press
   **Sign in with Google** on the card.

Google will warn that the app isn't verified: that's expected for an app in
Testing mode that only you use. Choose **Continue**.

`.env` is in `.gitignore`; the client ID never goes into git.

## Using the shop

- **Crates screen**: scroll with the wheel or drag; click a crate to open it.
  The **A–Z tabs** along the bottom show only the crates starting with that letter
  (faded letters have none; **ALL** shows everything).
- **Open crate**: click a spine to put that record on the wall. It plays once the needle drops.
  The letters on the crate's front lip filter its songs, **by title** or **by artist**
  (a leading "The" is ignored).
- **Shelf | Covers** (beside the crate's name, top left): **Covers** puts the crate up on the
  wall with one record per album, covers facing you. The album comes from each song's
  YouTube Music description; editions ("Deluxe", "Remastered"…) count as one album, and
  songs with no album are singles. Scroll (or hold ↑ / ↓) to move records to the back;
  click the front record to play its album: the songs of that album in this playlist, in
  playlist order, stopping after the last one. The liner notes at the bottom left list the
  front album's songs in this playlist (and what is playing); click one to play the album
  from that song. Typing digs here too (by album, artist or
  song), with the note under the crate. **Esc** goes back to the shelf.
- **Type to dig**: just start typing, anywhere. A note appears and the crates (or, inside a
  crate, the songs by title or artist) narrow down to those containing what you typed.
  **Enter** opens the first crate or plays the first song; **Esc** clears it.
- **Play / pause**: click the cover or the record (DROP / LIFT), or the yellow button.
- **Keys**: ← / → previous / next record in the crate, ↑ / ↓ flip the covers, Space play / pause,
  Esc back to the shelf, then to the crates.
- **Refresh crates** (top right) fetches your playlists again. Crates are cached in the
  browser, so the shop opens instantly and without signing in until you refresh.
- Playback keeps going while you browse other crates; when a song ends, the next one in its crate goes up.
- **SOLD OUT** spines are private, deleted, or not allowed to play outside YouTube. They are skipped.
- The last record is remembered and goes back up (paused) when you reload.

## How it fits YouTube's rules

- The YouTube player is shown as YouTube draws it, never covered or restyled, and
  never smaller than YouTube's minimum of 200×200 on screen (it is exactly that:
  a square). Our controls sit next to it.
- Read-only access (`youtube.readonly`); the sign-in token stays in this browser tab.
- Each API page costs 1 unit of the 10,000-unit daily quota. A refresh costs about
  one unit per playlist plus one per 50 songs.

## Notes

- **Covers** are the songs' YouTube thumbnails, cropped to a square. For YouTube Music
  songs ("Artist - Topic") that is the album art; for music videos it's a frame of the video.
- **Album colours** are sampled from the cover and remembered per song.
- **Liked Music** isn't available through the YouTube Data API, so it doesn't appear as a crate.
- Desktop only. The shop scales to fit the window; very short or narrow windows get a bit of floor below.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on http://localhost:5173 |
| `npm run build` | Type-check and build into `dist/` |
| `npm run preview` | Serve the build on http://localhost:5173 |
| `npm run typecheck` | Type-check only |
