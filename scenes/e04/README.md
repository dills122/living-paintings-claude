# The Fields That Keep the Moon

E04 · Japanese shin-hanga · native Canvas 2D

Tsukikubo is an invented mountain hamlet, seen from high on the opposite slope. Every night the water-keeper walks down the terraces with a lantern and opens the gates. Each field that somebody still tends fills with water, and the moon appears in it.

One real day is one year here, so if you come back at the same time tomorrow, it is the same evening one year later, under the same moon. What has changed is the weather and who is left.

## Launch and test

Run these from the repository root with Node 22.23.3 and npm 10.9.9, after `npm ci`.

```sh
npm run preview -- e04
```

It prints the three review views and the live address. Press Ctrl-C to stop it.

```sh
npm test
npm run replay -- e04
node --test scenes/e04/trace.test.js
```

The first two are the shared tests. The third belongs to this entry. It checks that:

1. the three review views show the same evening and moon in three different years;
2. the fields given up after a household leaves are still gone years later, dry, with a ditch round them;
3. the keeper's route has changed because of it;
4. a storm keeps the keeper in, and the bank it bursts is stone afterwards;
5. uninterrupted playback equals a fresh direct read;
6. a fresh read takes under five seconds at the freeze and 30 days later;
7. the cat walks everywhere she goes, through storms and moves, and a fresh look finds her in the same place.

## What to look for

| | |
| --- | --- |
| **Routine** | The keeper's round runs from 19:00 to 02:00, about 69 real seconds. One level opens about every 4 seconds. By day, people harrow, plant, weed and reap one field a day. |
| **Interruption** | A storm keeps the keeper indoors. A bank may burst and empty its field into the one below. It is rebuilt 9 to 16 days later. |
| **Trace** | When a household leaves, its house goes dark and its fields turn to reeds, then cedars. The neighbours cut a ditch round the gap, and the keeper walks a different way. Rebuilt banks stay stone. |
| **Return** | Sometimes a newcomer lights the house again and clears the fields among the stumps. |

A ginger cat lives at the lit house nearest the pool. On clear evenings she goes down to sit beside the moon in the water, and when the keeper reaches the long bank she follows the lantern home.

A moon in every field at once is an old print convention, not optics. Here it counts the fields still kept.

## Evidence

All stills come from the seed in `manifest.json` and the final code. Times are world time in UTC.

| File | Instant | What it shows |
| --- | --- | --- |
| `evidence/01-before.png` | 2029-08-01T15:50:42Z | 41 of 41 fields kept, 6 houses lit |
| `evidence/02-during.png` | 2032-07-31T15:50:42Z | 35 kept, 5 lit, the first gap in reeds with its new ditch |
| `evidence/03-after.png` | 2046-07-28T15:50:42Z | 29 kept, 4 lit, cedars in the gap |
| `evidence/still.png` | 2046-07-28T15:50:42Z | Gallery still, 1600×900 |
| `evidence/still-phone.png` | 2046-07-28T15:50:42Z | 390×844 at double density |
| `evidence/more/dusk.png` | 2051-07-09T09:18:00Z | Dusk, as the high fields soak away |
| `evidence/more/storm-breach.png` | 2047-10-05T13:52:00Z | A bank bursts |
| `evidence/more/storm-morning-after.png` | 2047-10-06T03:00:00Z | The repair begins |
| `evidence/more/harvest-day.png` | 2045-12-28T03:00:00Z | Reaping and drying racks |
| `evidence/more/snow-night.png` | 2046-05-03T15:24:00Z | The round in snow |

There is no saved clip. The director records one of every entry after the freeze.

## Files

- `world.js`: the hamlet's history, rules and signals. No drawing.
- `season.js`: the almanac, the rice year and snow.
- `land.js`: the shape of the terraces, houses and gates.
- `cat.js`: where the cat is, and how she is drawn.
- `index.js`: the renderer.
- `trace.test.js`: this entry's own test.

## Provenance and credits

- Every mark is generated in code. There are no images, fonts, sounds or outside data, and no added libraries.
- Studied for style: Kawase Hasui, *Rain at Maekawa* (`brief/refs/06.jpg`). It is not included, traced or sampled. The place and composition are original.
- Time comes from Living Timeline 0.3.0-alpha.1 (MIT licence, `engine/LICENSE`), unchanged.
- Design and code: entrant E04.

## Measured performance

Measured on the jam Mac in headless Chrome, before the final commit and on the same code.

| Check | Result |
| --- | --- |
| Frame gap, 1600×900 at double density, 25 s | median 16.7 ms, worst 17 ms, none over 60 ms of 1499 |
| Same scene with the GPU off, 1600×900, 6 s of a fixed view | median 16.7 ms, 95th percentile 16.8 ms |
| Page opened to first picture, 20 openings | median 400 ms, slowest 783 ms |
| Fresh read of the world at the freeze | usually 28 to 152 ms, up to 617 ms with other work running |
| Fresh read 30 days later | usually 61 to 293 ms, up to 1179 ms with other work running |

## Lifecycle and fallback results

- **Reload:** pixel-identical at a fixed instant.
- **Resize:** redrew at 390×844 and 820×1180. Returning to 1600×900 gave the identical picture.
- **Hidden tab:** no frames were asked for while hidden. On return the picture matched a fresh page at the same instant exactly with the GPU off. With the GPU on, only the antialiasing on tree edges differed, by at most 34 levels of 255.
- **Opening and closing:** 20 times. After closing, no animation was left running, the canvas was released, and memory was level from the 10th closing to the 20th (10 MB).
- **Reduced motion:** ripples, smoke and rain hold still, and the keeper steps from gate to gate. The picture is complete, with 0.01% of pixels changed after 10 s.
- **Fallback:** none is needed. The piece uses only Canvas 2D, and draws with the GPU off. There is no WebGL or WebGPU.
- **Firefox:** one fixed view drew correctly in headless Firefox. Motion there was not checked.

## Known gaps

- Not tested: Safari, real phones and tablets, and very long sessions in one open tab.
- The strongest cause and effect is at night. By day the changes are smaller: one field's work, egrets, smoke and the ditch.
- From about 20:00 until the keeper arrives, the lower fields are bare wet earth. That is intended.
- A given-up field changes to reeds at noon in a single step, although its water drains over an hour or so. Cleared fields also change in one step.
- There is no sound or interaction.
