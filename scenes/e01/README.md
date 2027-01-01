# Where the Water Tank Stood

American Precisionism, drawn with Canvas 2D. A painted wall fades in the sun everywhere except where a shadow falls. When the water tank casting that shadow is taken down, its shadow stays.

## Launch and test

Run these from the workspace root, with dependencies already installed.

```sh
fnm exec --using=22.23.3 npm run preview -- e01
```

Open the `Live` URL it prints. The other three URLs are the fixed review instants. The piece needs no input.

```sh
fnm exec --using=22.23.3 npm test
fnm exec --using=22.23.3 npm run replay -- e01
fnm exec --using=22.23.3 node --test scenes/e01/trace.test.js
```

## Evidence

All frames use seed `south-wall-cobalt`, epoch `2026-12-26T00:00:00Z`, speed 120 and engine 0.3.0-alpha.1.

| File in `evidence/` | World instant | What happened |
| --- | --- | --- |
| `1-before.png` | 2027-02-07T10:29:00Z | The tank stands and shades the wall |
| `2-during.png` | 2027-02-22T10:50:00Z | A crew takes the tank down, and the birds stay on the loft |
| `3-after.png` | 2027-02-28T10:29:00Z | Same hour as the first frame, no tank, and its shadow is still there |
| `still.png`, `still-phone.png` | 2027-02-28T10:29:00Z | Gallery still, and the same instant in a 390x844 window at 2x |

The director records the 30-second motion clip after the freeze.

## What to watch

- **Within 30 seconds.** By day a hard-edged sheet of sun slides across the wall and every shadow in it moves. At night a train headlamp does the same about every 24 seconds.
- **Across a day.** In dry weather the keeper flies the flock up to four times, then crosses the roof at dusk to light the lamp. Rain or a crew on the roof keeps the birds in.
- **Across months.** Crews take the tank down and put a new one up, roll the pigeon loft along the wall, and repaint after each new tank.
- **The cat.** A ginger cat with a white bib watches the pigeons from the loft roof by day, goes under the window shelf when it rains, and sleeps in the lamplight on dry nights. She is worked out from the clock and the weather alone, and changes nothing else.
- **On return.** The tank's shadow stays on the wall until the next coat of paint. Where the loft stood while the painters worked, the previous colour is still there.

## How it works

- `world.js` stores only dates: when the wall was painted, what stood where, and for how long.
- `memory.js` turns those dates into faded paint. Fresh paint bleaches fastest and then cures, so early shade is remembered longest.
- `space.js` holds the geometry. Live shadows, the edge of the light on every plane, and the faded shapes share one projection.
- `index.js` draws the picture. Each shaded span is five overlapping outlines of the object's shadow, one for each step of sun that reached it, and each adds an equal share of unfaded paint.
- `life.js` draws the people and pigeons.
- `cat.js` decides where the cat is and how she sits, and `catbody.js` builds her form.
- `trace.test.js` checks the lasting mark, the painting, the interruptions, replay, load time, and that the cat never hurries, jumps or sits out in the rain.

## Measured results

Measured on the jam Mac in headless Chrome. The first two rows were taken in the history round, before the other entrants' work overloaded the machine.

| Check | Result |
| --- | --- |
| Browser frame gap, live, 1600x900 and 390x844 at 3x | median 16.7 ms |
| Cold read of the world at the freeze and 30 days later | 26 ms and 306 ms |
| The same reads with the machine's load average above 400 | 264 ms and 3,073 ms |
| Fresh page 30 days after the freeze, under the same load | drawn in about 0.5 s |
| Fresh open repeated, and five window sizes and back | pixel-identical |
| Ten close and reopen cycles | pixel-identical, JS heap 1.2 MB to 1.4 MB |
| Hidden tab, by a real tab switch | no draw calls while hidden, drawing resumes on return |
| Nine hours hidden, with a simulated clock | matches a fresh page at the same moment |
| Back/forward cache return, simulated | pixel-identical |
| Reduced motion | 0.06% of pixels change in 4 s, against 1.56% normally |

Reduced motion turns off the train headlamp, holds the rain still and slows the birds.

**Fallback.** The scene uses Canvas 2D only, so there is no second renderer. It also draws without errors in Chrome with the GPU disabled.

## Assets and credits

All imagery is generated in code. There are no outside assets, fonts or sounds, and the reference paintings are not used in the scene. The world clock is Living Timeline 0.3.0-alpha.1, MIT licensed.

## Differences from the pitch

- The chimney is never cut down.
- The faded edges step about every half hour of sun, not every hour.
- The wall is repainted every 200 to 290 world days, a few days after each new tank, not once a year.

## Known gaps

- Not tested on a physical phone, or in Safari or Firefox.
- The sun follows the same path all year, which keeps each shadow at a constant height.
- World time runs at 120x, but birds, crews and trains are drawn slower than that so they can be followed.
- While a tank stands, it hides part of its own mark.
- On a phone the loft, the keeper and by day the cat leave the frame when the loft is at either end of the wall's rolling track.
