# Twelve Doors · E03

Industrial Romanticism, after Loutherbourg's *Coalbrookdale by Night*. Hob's Ring is an invented brickworks on
a fen, seen from the lip of its clay pit.

The fire in a ring kiln never goes out. It travels from chamber to chamber while people empty and refill the
ones on the far side. Here it moves one chamber per real hour, so **the fire is an hour hand** (UTC, twelve at
the back). Each chamber's bricks become one band of the viaduct: **one band is one real hour and one arch is
one real day**. In a gale the fire burns too hot and the bricks come out black. They are laid all the same,
seven hours later, and the viaduct keeps the black patch.

## Launch

    npm ci
    npm run preview -- e03

The command prints three fixed review views and a live view. Ctrl-C stops it. Nothing needs clicking.

## Test

    npm test
    npm run replay -- e03
    node --test scenes/e03/trace.test.js

Use Node 22.23.3 (here: `fnm exec --using=22.23.3 ...`). Result on the final code: `npm test` 3 passed, replay
PASS, trace test 5 passed, none failed.

The trace test works out from the gales alone which bands should be black, and checks that exactly those bands
are, over 900 world days. It also checks the three review frames, that the review gale's patch is still there 30
real days later, that one band is laid a day, that the smoke never jumps when the wind changes, and the time
taken by a fresh read.

## Review frames

All from seed `Sallow ring 956`, epoch 2026-12-14T00:00:00Z, speed 24.

| File | World time (UTC) | What it shows |
| --- | --- | --- |
| `evidence/1-before.png` | 2027-02-17T08:40:50Z | Calm. Two finished arches, no black brick |
| `evidence/2-during.png` | 2027-03-02T15:20:50Z | The first gale: flat smoke, hotter doors |
| `evidence/3-after.png` | 2027-04-30T08:40:50Z | Calm, same place on the dial. Five finished arches, and seven black bands in the fourth |
| `evidence/still.png`, `evidence/still-phone.png` | 2027-11-20T09:12:50Z | What the live view shows at about 05:23 UTC on 28 December 2026 |

The seed was chosen, by searching about 17,000 names, so that the first gale stands alone between two calm views
at the same hour on the dial. Its events are otherwise as the rules produce them.

## How it is made

`world.js` holds the history (burning, gales, wet settings, bands laid) and has no graphics. `geometry.js` builds
every form, `shaders.js` holds the GLSL and `index.js` mounts and places them. Each frame draws the scene, a
half-size smoke volume lit from the fire's position, the pond's reflections, a paint pass that follows the edges
of the picture, and a still canvas grain.

## Provenance and credits

- All forms, textures, noise and marks are generated in code from fixed seeds. No images, models, fonts, sound
  or other outside assets are used, and no text is drawn.
- Style study: Loutherbourg, *Coalbrookdale by Night* (`brief/refs/25.jpg`). It is not loaded by the scene.
- Living Timeline engine 0.3.0-alpha.1 (MIT) and Three.js 0.185.1 (MIT), both as pinned in the kit.

## Measured

On one Mac, in headless Chrome at 1600×900.

| Check | Result |
| --- | --- |
| Fresh read of the world | 3 ms at the freeze. Up to 345 ms while other jobs were running |
| First draw | About 0.6 s, and 2.4 s in a brand-new browser profile. Two phone-size captures and a test started together took 5.2 s |
| Frame gaps over 8 s | Median 16.7 ms, 95th percentile 17.6 ms, longest 18.1 ms. The host draws 24 frames a second |
| Reload, fixed view | Pixel for pixel the same |
| Resize to 700×900, 2560×1080 and back | Redrew each time, and came back pixel for pixel the same. Large windows render at 1600×900 pixels' worth and are scaled up |
| Hidden tab, 12 s | No drawing while hidden. On return it matched a newly opened tab as closely as that tab matched itself 1.5 s later |
| Opened and closed 20 times in one page | One live graphics context at a time, none after the last close, and the same final picture |
| Graphics context lost and restored | Pixel for pixel the same after the next redraw |
| Reduced motion | Smoke, water and barrows run at about an eighth of their speed. No flicker, puffs or sparks, and the stoker stands still. One second changes the picture by 0.24 levels in 255 on average, against 1.5 to 5.5 at full motion |

## Known gaps

- **No fallback renderer.** Without WebGL 2 the page shows Three.js's error text and no picture.
- Not tested on a real phone, in Safari or Firefox, on another graphics card, or through a whole live gale. The
  phone view was checked only as a 390×844 window in desktop Chrome.
- On a phone the viaduct is out of frame until about nine arches stand, so the review patch in the fourth arch
  shows only in the wide view. The live piece has fourteen arches at the freeze.
- After a lost graphics context the fixed view waits for a resize or a tab change to redraw. The live view draws
  continuously.
- A context lost and then closed leaves harmless WebGL warnings in the console.
- The viaduct is complete after 48 real days, on 31 January 2027. The fire, gales and trains go on, but new black
  bricks have nowhere to go.
