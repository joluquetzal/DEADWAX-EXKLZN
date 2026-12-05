# Roadmap · DEADWAX-EXKLZN

Crate Digger: a record-shop UI over my own YouTube Music playlists, on localhost.
The brief and the approved prototype are in `crate-digger-handoff/crate-digger/`
(`HANDOFF.md` keeps the reasoning and numbers); this file keeps the state. A commit
that finishes an item ticks it in the same commit, with a line `Roadmap: <id>`.
Done = the handoff's milestones 1–5. Out of scope: Liked Music (only playlists I
made), mobile, public deployment.

How it's written: see the top of cc-hub's `docs/roadmap.md`.

status: done

## Pivots

- 2026-12-03 · Player at real size · the panel scales back up when the shop is scaled down, so the YouTube player never shows smaller than 360×202.
- 2026-12-03 · Small player · the player is a 200×200 square (YouTube's minimum) instead of 360×202, the panel shrinks to 290 wide and the shop's minimum width is back to 1280.
- 2026-12-03 · Finding · with many playlists: A–Z crate tabs, type to dig, song letters (mockup ideas A, D and E chosen).
- 2026-12-03 · Finished · the shop is done for now; the open questions stay at their defaults.
- 2026-12-03 · Lag fix · after loading, the page stayed busy ~15 s with many playlists (~120 crates, 1,300+ images). The floor now keeps only nearby crates in the page, sleeve edges use the album colour, colour updates are batched per frame.
- 2026-12-04 · Contrasting stickers · wall stickers take hues around the opposite of the album colour, with the opposite brightness (deep on light walls, neon on dark ones) instead of shades of the album colour (mockup option D).
- 2026-12-05 · Crate view · a second way through an open crate, besides the shelf of spines (inspired by the Deadwax demo's shelf / pile switch): the crate seen straight on, covers facing you (mockup option A, chosen over "looking into the crate"). Scrolling moves the front record to the back instead of a flip-clock fall.
- 2026-12-05 · Albums in the crate view · the crate view shows one record per album, not per song: the playlist's songs grouped by the album named in their YouTube Music description, editions merged ("Deluxe", "Remastered"…). An album plays only its songs that are in the playlist (the API has no album lookup; searching costs 100 quota units each), in playlist order, and stops at its end. Scrolling glides continuously so fast scrolling runs through many records.

## UI · Stage and crates

- [x] UI.1 Vite + TypeScript scaffold, `npm run dev` on :5173, the prototype's mock data
- [x] UI.2 Wall stage: cover, record, tonearm, caption, nav pill, status line
- [x] UI.3 Player panel at least 356×200, bottom-right of the stage rebalanced
- [x] UI.4 Crates floor: milk and wooden crates, divider cards, front record
- [x] UI.5 Open crate: wooden shelf, spines, front lip with stickers
- [x] UI.6 Stickers and tape: the prototype's recipes, die-cut look
- [x] UI.7 Signed-out state: the "Open the shop" card on the wall
- [x] UI.8 Unplayable spines: SOLD OUT sticker, dimmed
- [x] UI.9 Album-colour theming: wall fade, sticker re-theme, ink flips by luminance
- [x] UI.10 Loading states: crates slide in as playlists arrive
- [x] UI.11 Long playlists: render only the spines near the viewport

## MO · Motion

- [x] MO.1 rAF loop: glide with wheel and drag, infinite loop (none for short lists)
- [x] MO.2 Hover lifts and staggered entrance
- [x] MO.3 Pick sequence: spine turns into the cover, record slides out, tonearm swings on
- [x] MO.4 Record spin that spins up and slows down
- [x] MO.5 Custom cursor: ring, DROP / LIFT / OPEN
- [x] MO.6 Sticker pop and nav pill slide
- [x] MO.7 `prefers-reduced-motion`: crossfades instead of flips and pops
- [x] MO.8 Keyboard: ←/→, Space, Esc

## YT · YouTube data

- [x] YT.1 Google sign-in (token client, `youtube.readonly`), client ID from `.env`
- [x] YT.2 `playlists.list` and `playlistItems.list` with paging
- [x] YT.3 Cache in IndexedDB and a "refresh crates" action
- [x] YT.4 Data mapping: artist without " - Topic", sides A/B, spine sizes from the video ID
- [x] YT.5 Real covers, cropped square
- [x] YT.6 Album colour from the thumbnail, hash fallback, cached per video

## PL · Playback

- [x] PL.1 IFrame Player wired to drop / lift
- [x] PL.2 Previous / next within the crate the song came from
- [x] PL.3 Auto-advance at the end of a track, with the full pick animation
- [x] PL.4 Errors 101/150, private and deleted videos: mark and skip
- [x] PL.5 Playback keeps going while browsing
- [x] PL.6 Last crate and track remembered, restored paused
- [x] PL.7 Auto-play on pick behind one constant

## DOC · Setup and README

- [x] DOC.1 `.gitignore` (with `.env`) and `.env.example`
- [x] DOC.2 README: Google Cloud setup steps, `.env`, how to run
- [x] DOC.3 Google Cloud project, consent screen, OAuth client

## FD · Finding crates and songs

- [x] FD.1 Crate tabs: ALL / A–Z / # on a wooden rail, counts, empty letters disabled
- [x] FD.2 Type to dig: typing anywhere filters crates or songs, Enter picks the first, Esc clears
- [x] FD.3 Song letters on the open crate's lip, by title or by artist

## CV · Crate view

- [x] CV.1 Shelf | Covers switch beside the nav pill while a crate is open
- [x] CV.2 Switch animation: spines drop in a wave, shelf slides down, caption and player move down, record moves down-left and grows, stickers pop off where the crate goes and new ones pop onto the free wall, the crate rolls in from the right; backwards for Shelf
- [x] CV.3 The crate straight on: the same crate as on the floor (milk or wood, its stickers), its name on duct tape, a "1 of N" tag; the front record stands high and sways, four close behind it
- [x] CV.4 Scroll, ↑/↓: the front record goes to the back and the rest move up one (or back); click the front record to play it
- [x] CV.5 Type to dig in the crate view: the note sits under the crate, the crate keeps only the matches, Enter plays the front one; Esc goes back to the shelf
- [x] CV.6 Albums: the album read from each song's description, songs grouped by album and artist with editions merged, songs without an album as singles; one record per album with "N songs"
- [x] CV.7 Playing an album: from its first song, previous / next stay in it, the caption says "2 of 5 on <album>", it stops after its last song
- [x] CV.8 Fluent scrolling: records glide continuously and catch up faster the further behind they are; holding ↑ / ↓ keeps going
- [x] CV.9 Liner notes in place of the caption (mockup option C): "now playing" tag, artist, album, how many of its songs are in the crate, and those songs in two columns; they follow the front record and dim while it moves; click a song to play the album from it

## Open questions

- Picking a song: auto-play (current default) or the demo's click on DROP? Kept at auto-play for now.
- Crate order: as YouTube returns them, alphabetical, or drag-to-arrange? Kept in YouTube's order for now.