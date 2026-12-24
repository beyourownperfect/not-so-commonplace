# Ambient Audio Assets (Optional CC0 Loops)

By default, **Not So Commonplace** generates all three ambient soundscapes
(*Morning Garden Birds*, *Rain on Glass*, *Quiet Fireplace*) seamlessly in-browser
using the Web Audio API — **100% offline, zero downloads, zero licensing concerns**.

If you'd like to use real recorded **CC0 / Public Domain** loops instead, simply drop
mono or stereo `.mp3` files into this folder with these exact filenames:

- `morning-birds.mp3` — Morning Garden Birds
- `rain-on-glass.mp3` — Rain on Glass
- `quiet-fireplace.mp3` — Quiet Fireplace

`src/audio/ambientPlayer.ts` automatically detects them, loops them with a seamless
**1.5-second equal-power crossfade** (no encoder-padding clicks), and caches them
offline via the PWA Service Worker on first play.
