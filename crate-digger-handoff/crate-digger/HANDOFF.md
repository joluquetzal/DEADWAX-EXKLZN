# Crate Digger — handoff

A personal web app that puts a playful record-shop UI on top of **my own YouTube Music playlists**. Each playlist is a crate on the shop floor; open a crate and the songs stand as spines (like the Deadwax demo); pick one and it flies onto the wall, the record slides out, the needle drops and the song plays from my YouTube account.

Personal use only, runs on my own computer (localhost). No public deployment, no other users.

## What's in this folder

| Path | What it is |
|---|---|
| `HANDOFF.md` | This brief. Read fully before writing code. |
| `prototype/crate-digger-prototype.dc.html` | The approved interactive prototype (version "G"). **Source of truth for look, layout and motion.** It is in a design-tool format, not a runnable page: see "Reading the prototype" below. |
| `references/*.png` | Photos of real record shops the look is based on: sticker-bombed walls, crates with divider cards, plastic milk crates, records facing out on a wall ledge. |

Design canvas with all explored directions (A–G, G is the chosen one): https://claude.ai/artifact/TbGVuYx1ccUkU486MdXiqd
Motion reference: https://demo.filatov.design/deadwax/ (Shelf view). Match its feel: easing, glide, cursor, spine-to-cover flip.

---

## 1. Product decisions (already made)

- **One playlist = one crate.** The crate shows the playlist's **first track** standing at the front, facing you. No track counts on crates.
- **Two screens, one app.** The top half (the "wall" stage: cover, record, tonearm, caption, player) is identical on both screens; only the bottom half changes:
  - **Crates screen:** crates on a red painted-concrete floor, horizontally scrollable, looping.
  - **Open crate:** songs as spines in a long open wooden crate (Deadwax shelf), led by the playlist's divider card, scrollable, looping.
- **The wall takes the album's colour.** The background fades to the current track's colour; wall stickers re-theme to that palette (they "pop" off and back on, staggered). Ink colour (text, tonearm, cursor) flips light/dark by luminance.
- **Picking a song auto-plays it** after the record animation. (The Deadwax demo waits for a click on "DROP". Keep auto-play unless I say otherwise; make it one constant to flip.)
- **Playback keeps going** while browsing other crates.
- **No header/logo bar.** Only a small pill switch top-left (`Crates | <playlist name>`) with a sliding ink indicator, and a status line top-right.
- Desktop only for now. Mobile is not a goal.

## 2. Tech plan

- **Stack:** Vite + TypeScript. Plain DOM + a small `requestAnimationFrame` loop for the physics-y motion (glide, spin inertia). A framework is fine if you want one, but the motion is imperative, as in the demo. No backend.
- **Auth:** Google Identity Services (token client) in the browser, scope `https://www.googleapis.com/auth/youtube.readonly`. Client ID from `.env` as `VITE_GOOGLE_CLIENT_ID`.
- **Data:** YouTube Data API v3. YouTube Music playlists are YouTube playlists underneath.
  - `playlists.list` `mine=true`, `part=snippet,contentDetails`, `maxResults=50`, paginate.
  - `playlistItems.list` `playlistId=…`, `part=snippet,contentDetails,status`, `maxResults=50`, paginate.
  - Each call costs 1 quota unit (10,000/day default), so cache results (IndexedDB or localStorage) and add a manual "refresh crates" action.
- **Playback:** YouTube IFrame Player API (`YT.Player`). Load by `videoId`, drive it from our own controls, listen to `onStateChange` / `onError`.
- **Run:** `npm run dev` → `http://localhost:5173`.

### Google Cloud setup (I do this; give me the exact steps in the README you write)
1. Create a project in Google Cloud Console and enable **YouTube Data API v3**.
2. OAuth consent screen: External, Testing mode, add my Google account as a test user.
3. Create an OAuth client ID of type **Web application**, with authorized JavaScript origin `http://localhost:5173`.
4. Put the client ID in `.env`.

### Hard constraints from YouTube's terms (do not design around these)
- **The YouTube player must stay visible and not be covered**, and its viewport must be **at least 200×200 px**. ⚠️ The prototype's player pill is too small (≈276×155). Enlarge it, e.g. a 16:9 player at ≥356×200, and rebalance the bottom-right of the stage.
- No hiding, overlaying or restyling the player itself. Our controls sit next to it, not on it.
- Some videos can't be embedded (`onError` 101/150) or are private/deleted. Mark those spines as unplayable (e.g. a "SOLD OUT" sticker, dimmed) and skip to the next track automatically.

## 3. Data mapping

| UI | Source |
|---|---|
| Crate name (divider card) | `playlist.snippet.title` |
| Crate front record | the playlist's first playable item |
| Spine / record title, artist | `snippet.title`; artist from `snippet.videoOwnerChannelTitle` with a trailing " - Topic" removed |
| Cover art | `snippet.thumbnails` (best available), **center-cropped to a square** (`object-fit: cover`) |
| Album colour (wall, spine, label) | dominant colour sampled from the thumbnail on a canvas (load with `crossOrigin="anonymous"`). If the canvas is tainted by CORS, fall back to a palette colour chosen by hashing the video ID. Cache per video ID. |
| Side label (A1…B3) | first half of the playlist is side A, second half side B |
| Spine width/height variation | deterministic from the video ID hash (width 42–62 px, height 236–272 px) |

Liked Music (`LM`) is not reachable through the Data API. Skip it for now (see open questions).

## 4. Visual language

- **Fonts (Google Fonts):** Permanent Marker (titles and handwritten labels), Caveat 600 (blue-pen notes, `#14307a`), Archivo Black (block capitals, spine titles, buttons), DM Mono (meta and labels).
- **Ink** `#141210`, **paper/cream** `#fff8e6`, **wall base** `#ece6da`, **floor** `#a3412f` with soft mottled patches and a 6 px skirting line `#3a2a20`.
- **Stickers:** die-cut look (white border, then the coloured face) with `drop-shadow(0 2px 2px rgba(0,0,0,.3))`, randomly rotated ±25°. Around 20 recipes are in the prototype (`REC` array: STAFF PICK starburst, 33 RPM, VG+, NO SKIPS pill, vinyl disc, checkerboard, lightning bolt, star, CRATE DIGGERS CLUB, …). All text is invented, with no real brands.
- **Tape:** labels and strips with a jagged `clip-path` edge (`.tape` class), masking-tape pieces on card corners.
- **Crates:** about 250×310, the record nearly as wide as the crate, the front record sticking out of the crate by ~40%, about 10 tightly packed sleeve edges behind it (some plain white/black sleeves), a divider card sticking up with the playlist name. The types alternate: plastic milk crates (red/grey/blue, rim plus 2×5 holes) and wooden slat crates with stickers.
- **Covers:** a cream paper title label top-left, a yellow side sticker (A1) top-right, a VG+ sticker, and a plastic-sleeve sheen line at the top edge.
- No emoji; icons are inline stroke SVG.

## 5. Layout (reference frame 1280×920; the stage is a centered 1280-wide frame)

- Wall 0–690 px; floor below.
- Cover 300×300 at (440, 130). Record 290 Ø: center x 590 when tucked in, 770 when out (slides 180 px right).
- Tonearm pivot (918, 161), length ~186. Angle −4° at rest, 24.8° playing.
- Caption at left 48, top 400: artist (mono, uppercase) → title (marker 48 px) → side sticker + "from the X crate".
- Player panel at the right (see the size constraint above), with the panel colour = album colour darkened 55%.
- Crates: bottom 30 px, gap 28. Open crate: dark wood back panel 262 px tall, spines bottom 20 px, gap 4, 80 px wood front lip with stickers and a "dig gently please" note.

## 6. Motion spec (match these; they come from the Deadwax demo)

- **Easing:** `cubic-bezier(.2,.8,.2,1)` everywhere.
- **Wall colour:** `background-color` transition 1.1 s; ink colour 0.8 s. Field = mix(`#ece6da`, albumColour, 0.72).
- **Shelf/crate glide:** wheel (factor 0.9) and drag (6 px threshold before it counts as a drag, so clicks still work) set a target offset. The offset eases toward the target with `1 - exp(-k·dt)`, k = 6 (18 while dragging). The list loops infinitely (render enough copies and wrap the offset modulo the list width). With very short lists, don't loop.
- **Hover:** a spine lifts 12 px (0.35 s); a crate's front record lifts 24 px (0.45 s).
- **Entrance:** items rise from +140 px with a fade, 0.9 s, staggered 28–70 ms per item (cap 900 ms).
- **Pick sequence** (from a spine, a crate, or next/prev):
  1. The picked spine rises 42% while the record tucks behind the cover (0.85 s). After 480 ms:
  2. The new cover flies from the picked spine's position, starting edge-on (`rotateY(-90deg)` with `perspective(900px)`, scale .85), and turns to face-on at the cover slot over 1.0 s. The cover is a 3D box with spine faces, so the spine *becomes* the cover. The wall recolours and the stickers re-theme in the same moment. The artist/title roll in from `translateY(110%)` over 0.65 s, staggered 40 ms. In the crate, the picked spine's slot stays empty while it's on the wall, and the previous record's spine slides back in.
  3. +950 ms: the record slides out to the right.
  4. +520 ms: playback starts and the tonearm swings on (0.9 s).
  Block other picks while this runs.
- **Record spin:** speed eases toward 33⅓ rpm when playing and toward 0 when lifted (`1 - exp(-2.4·dt)`), so it spins up and slows down.
- **Custom cursor** (mouse only; hide the native cursor): a 40 px ring (1.5 px border) with a 6 px dot.
  - Over spines and buttons the ring scales to .55.
  - Over the cover or record the ring fills and scales to 1.6, showing **DROP**/**LIFT**. Over crates it shows **OPEN**.
  - Ring colour = the current ink colour on the wall, cream on the floor.
- **Sticker re-theme:** a pop keyframe (scale .55 and rotate ±14° → 1.1 → 1) over 0.7 s, staggered 35 ms per sticker.
- **Nav pill:** the ink indicator slides and resizes over 0.6 s.
- Respect `prefers-reduced-motion` (no flips or pops; crossfade instead).
- Keyboard (allowed in the real app): ←/→ previous/next, Space drop/lift, Esc back to crates.

## 7. Playback behaviour

- Drop/lift = play/pause. When a track ends, auto-advance to the next one in that crate, running the full pick animation.
- Previous/next walk the crate the current song came from.
- Unplayable tracks: sticker + skip.
- Remember the last crate and track in localStorage. Restore them paused on reload.

## 8. Suggested milestones

1. **Port the prototype** to Vite + TS with the prototype's mock data. Aim for visual and motion parity with G before touching any API. Fix the player size here.
2. **Auth + data:** sign in, load playlists and items, cache them, add a refresh action and a signed-out state (a single "Open the shop" sign-in card on the wall).
3. **Player:** IFrame API wired to drop/lift/next/prev, auto-advance, error skipping.
4. **Real covers + colour extraction + theming.**
5. **Polish:** keyboard, reduced motion, performance with long playlists (only render spines near the viewport), loading states that feel like the shop (e.g. crates sliding in as playlists arrive).
6. *(Optional, later)* a small local backend with `ytmusicapi` for Liked Music and square album art.

## 9. Reading the prototype file

`prototype/crate-digger-prototype.dc.html` is a "Design Component": HTML markup inside `<x-dc>` plus one logic class at the bottom.
- `{{ name }}` = value from `renderVals()`; `<sc-for list="{{ xs }}" as="x">` = loop; `<sc-if value="{{ cond }}">` = conditional; `onClick="{{ fn }}"` = handler.
- All styles are inline or in the `<helmet><style>` block (keyframes, cursor, hover rules).
- The `<script type="text/x-dc">` holds the mock data generator (`PLAYLISTS`, `TITLES`, `ARTISTS`), sticker recipes (`REC`, `SHAPE`, `stk()`), colour helpers (`mix`, `lum`, `onC`) and the interaction logic (`tick` rAF loop, `move`/`down`/`up`/`wheel`, `load` pick sequence, `openCrate`, `pickSpine`).
- Port the behaviour and numbers, not the templating syntax.

## 10. Open questions for me

- Should Liked Music be a crate? (It needs the unofficial `ytmusicapi` route.)
- Auto-play on pick (current) or the demo's click-to-DROP?
- Crate order: as YouTube returns them, alphabetical, or custom drag-to-arrange?

---

### Suggested first prompt for Claude Code

> Read HANDOFF.md and the prototype in /prototype. Start milestone 1: scaffold Vite + TypeScript and port the prototype with its mock data, matching layout and motion as closely as you can. Enlarge the player area to meet the 200×200 minimum. Tell me how to run it when it's done.
