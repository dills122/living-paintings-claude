# The Whitsters' Meadow

E09 · Northern Renaissance · Canvas 2D

Long strips of linen lie bleaching in a meadow outside a small town, about 1565. A "whitster" is the old word for someone who bleaches linen. Three times a day pairs of whitsters fling ditch water over the cloth, and after 27 wettings a brown web has turned white. Then it is rolled up and carried into town.

Now and then the sow in the lane breaks the oldest hurdle in the fence and bolts across the wet cloth. The crews drop their scoops and run. She is driven home, the hurdle is woven anew, and her muddy line stays. The wash-house takes two fouled webs an evening, so the line disappears piece by piece over several meadow days.

A ginger cat with a white bib and white paws sleeps on the whitest dry web she can find. She moves over a few minutes before the whitsters come to wet it, and while nothing near is dry she watches them from the top of the fence.

**What a stranger can read afterwards**

- A crooked brown line through a white field, pointing at one pale new hurdle in a grey fence.
- Bare straw-yellow strips where cloth has been lifted, and brown webs starting again beside white ones.
- A fence of many greys. Each paler hurdle is an earlier escape.

## Launch

Node 22.23.3, from the repository root, with the locked dependencies installed.

```bash
npm run preview -- e09
```

The command prints a live URL and one fixed URL for each review instant. The piece runs by itself and needs no input.

## Test

```bash
npm test
```

```bash
npm run replay -- e09
```

```bash
node --test scenes/e09/trace.test.js
```

The trace test checks five things:

1. The escape can be read from what is left: mud only on webs she crossed, and one new hurdle.
2. The mud shrinks by two webs an evening, and those webs start again from brown.
3. A crew that ran after her falls one wetting behind.
4. History stays within bounds, and a fresh read is fast at the freeze and 30 days later.
5. The cat sleeps only on clean, dry cloth, never jumps from place to place, and is the same to a page opened a moment ago.

Results on the final code, 2026-12-28:

```
npm test                              # pass 3   # fail 0
npm run replay -- e09                 PASS e09 datchet 2027-05-30T14:20:00Z 2027-05-30T14:35:57Z 2027-05-31T13:20:00Z
node --test scenes/e09/trace.test.js  # pass 5   # fail 0
```

## Clock

| Setting | Value |
|---|---|
| Engine | Living Timeline 0.3.0-alpha.1 |
| Seed | `datchet` |
| Epoch | 2026-12-14T05:20:00Z |
| Speed | Constant 12×, so one meadow day lasts two real hours |
| Meadow time | The UTC time of a world instant, less 5 h 20 min |

## Evidence

All stills come from the one seed and carry no text.

| File | World instant (UTC) | Picture |
|---|---|---|
| `evidence/01-before.png` | 2027-05-30T14:20:00Z | Crews at work, clean cloth, the sow asleep |
| `evidence/02-during.png` | 2027-05-30T14:35:57Z | The sow loose on the linen |
| `evidence/03-night.png` | 2027-05-31T04:00:00Z | An extra: the watchman's lantern, the line still there |
| `evidence/04-after.png` | 2027-05-31T13:20:00Z | The next morning: mud, bare strips, a new hurdle |
| `evidence/still.png` | 2027-05-30T14:35:57Z | Gallery still, 1600×900 |
| `evidence/still-phone.png` | 2027-05-30T14:35:57Z | 390×844 at 2× |

The three review instants in `manifest.json` are 01, 02 and 04. The director records the 30-second clip after the freeze.

## How it is made

| File | Job |
|---|---|
| `world.js` | The timeline: wetting, lifting, laying, escapes, washing, mending. No drawing. |
| `layout.js` | Beds, ditches, fence and the sow's path, shared by the world and the picture |
| `index.js` | Mounting, cached layers, frame order, reduced motion, release |
| `plates.js` | Perspective, sky, town, trees, houses, willow, lane |
| `linen.js` | Cloth, wet bands, ripples, mud, fence |
| `people.js` | Figures, animals, smoke, water, cloud shadows |
| `night.js` | Dusk, moonlight, lamps, dawn |
| `cat.js` | The cat: where she sleeps and when she moves, settled each dawn, and how she is drawn |
| `paint.js` | Seeded random numbers, jointed figures, pose blending |

**Study.** Pieter Bruegel the Elder, *The Harvesters* (board 22). Two qualities are taken from it: a high viewpoint over one big worked shape with many small jobs, and flat clear colour inside a thin dark contour, with distance turning brown, then green, then blue. The subject, composition and figures are original.

**Assets and credits.** Everything is drawn by the code in this folder. There are no images, fonts, sounds or extra libraries. The scene uses only the shared engine and the browser's own canvas.

## Measured

Apple M1 Max, macOS 26.6.2, headless Chrome 159. All ten entries were being built on this Mac at the same time, so the timings are on the slow side.

| What | Result |
|---|---|
| Main-thread cost of a drawn frame | Escape at 1600×900: 2.1 ms. Night at 1600×900: 1.5 ms. Phone view at 2×: 1.8 ms. GPU time is not included. |
| Browser frame gap over 8 s | Median 16.7 ms and 95th percentile 16.7 ms in all three. The worst was 17 ms on desktop and 217 ms, once, in the phone view. |
| Page open to first picture | 0.26 to 0.63 s |
| Fresh read of the world | 73 ms at the freeze (05:26 UTC today) and 185 ms 30 days later. The slowest of all runs, on the busy Mac, was 590 ms. |
| Open and close | 24 rounds of mount, draw and dispose. Memory was flat at 10 MB, every layer was released, and no frame request, timer or listener was left. Two small brush tiles (12,288 pixels in all) stay for reuse. |
| Fresh reload | Four loads gave the same picture. Three were identical to the pixel; the fourth differed in 48 edge pixels out of 1.44 million, by at most 4 of 255 colour steps. |
| Resize | Desktop to phone and back returns the same picture, within 48 edge pixels. A phone view reached by resizing matches one loaded fresh, within 91 pixels. |
| Reduced motion | Still pictures, each held about 2.5 s. Turning the setting off restarts motion at once. |
| Hidden tab | Drawing stops while hidden and resumes at the current moment when shown. Tested by sending the page the browser's hide and show events. |

## Fallback

There is no renderer fallback, and none is needed: the piece uses only Canvas 2D, with no WebGL or WebGPU.

## Known gaps

- Motion was checked in closely spaced frames, not by watching continuous video.
- Not tested: a physical phone, Safari, Firefox, a screen reader, or a run of many hours.
- An escape happens about twice in a real day, so most visitors see its marks and not the chase. On days without an escape, the sow tries the fence four times and gives up.
- The meadow day has no seasons and the weather is always dry.
- From about 20:30 to 05:30 meadow time the only person outdoors is the watchman.
- On a phone the wash-house is outside the frame.
