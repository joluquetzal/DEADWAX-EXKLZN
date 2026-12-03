# Roadmap · DEADWAX-EXKLZN

Crate Digger: a record-shop UI over my own YouTube Music playlists, on localhost.
The brief and the approved prototype are in `crate-digger-handoff/crate-digger/`
(`HANDOFF.md` keeps the reasoning and numbers); this file keeps the state. A commit
that finishes an item ticks it in the same commit, with a line `Roadmap: <id>`.
Done = the handoff's milestones 1–5. Out of scope: Liked Music (only playlists I
made), mobile, public deployment.

How it's written: see the top of cc-hub's `docs/roadmap.md`.

status: active

## Pivots

## UI · Stage and crates

- [x] UI.1 Vite + TypeScript scaffold, `npm run dev` on :5173, the prototype's mock data
- [x] UI.2 Wall stage: cover, record, tonearm, caption, nav pill, status line
- [~] UI.3 Player panel at least 356×200, bottom-right of the stage rebalanced (stage: rework)
- [x] UI.4 Crates floor: milk and wooden crates, divider cards, front record
- [x] UI.5 Open crate: wooden shelf, spines, front lip with stickers
- [x] UI.6 Stickers and tape: the prototype's recipes, die-cut look
- [ ] UI.7 Signed-out state: the "Open the shop" card on the wall
- [ ] UI.8 Unplayable spines: SOLD OUT sticker, dimmed
- [x] UI.9 Album-colour theming: wall fade, sticker re-theme, ink flips by luminance
- [ ] UI.10 Loading states: crates slide in as playlists arrive
- [ ] UI.11 Long playlists: render only the spines near the viewport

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

- [ ] YT.1 Google sign-in (token client, `youtube.readonly`), client ID from `.env`
- [ ] YT.2 `playlists.list` and `playlistItems.list` with paging
- [ ] YT.3 Cache in IndexedDB and a "refresh crates" action
- [ ] YT.4 Data mapping: artist without " - Topic", sides A/B, spine sizes from the video ID
- [ ] YT.5 Real covers, cropped square
- [ ] YT.6 Album colour from the thumbnail, hash fallback, cached per video

## PL · Playback

- [ ] PL.1 IFrame Player wired to drop / lift
- [ ] PL.2 Previous / next within the crate the song came from
- [ ] PL.3 Auto-advance at the end of a track, with the full pick animation
- [ ] PL.4 Errors 101/150, private and deleted videos: mark and skip
- [ ] PL.5 Playback keeps going while browsing
- [ ] PL.6 Last crate and track remembered, restored paused
- [ ] PL.7 Auto-play on pick behind one constant

## DOC · Setup and README

- [x] DOC.1 `.gitignore` (with `.env`) and `.env.example`
- [ ] DOC.2 README: Google Cloud setup steps, `.env`, how to run
- [ ] DOC.3 Google Cloud project, consent screen, OAuth client (wait: you)

## Open questions

- Picking a song: auto-play (current default) or the demo's click on DROP?
- Crate order: as YouTube returns them, alphabetical, or drag-to-arrange?
- The shop scales to fit the window, so below ~920 px of window height the player renders under YouTube's 200 px minimum (e.g. ~254×143 on a 1366×768 laptop). Keep the player at real pixels outside the scaling, or require a tall enough window?
