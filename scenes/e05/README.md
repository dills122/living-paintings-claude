# Everyone Moves Over (E05)

A limestone square seen from the belfry of its own clock tower. The tower is never shown, only its shadow, and in summer everyone sits in it. Lightning takes the spire in the second summer, and seven plane trees are planted where its shade used to fall.

## Launch

From the workspace root, with Node 22.23.3:

```sh
npm run preview -- e05
```

## Test

```sh
npm test
npm run replay -- e05
node --test scenes/e05/trace.test.js
```

Results on the final code: `npm test` 3 passed, 0 failed. Replay `PASS e05 largo-da-torre-e05` at all three review instants. Trace test 5 passed, 0 failed.

The trace test checks this painting's own claims:

1. The lost spire never comes back, and neither does its shade.
2. Each plane tree stands where the spire's shadow fell at that tree's own hour, and the shorter tower does not shade it at that hour.
3. Part of the crowd stops moving over once the trees have grown.
4. Comfort decides where people settle: shade in summer, sun in winter, lamps at night, anywhere under cloud.
5. A fresh read is quick and equals a long watch, at the freeze and 30 days later.

## What to look for

- **In 30 seconds:** the bell rings once, seen as a shadow swinging in the shadow's arch. By day, pigeons lift. In summer the crowd drifts along with the shade.
- **In a 12-minute world day:** the shadow sweeps the square. After dark, people gather under the lamps.
- **Across visits:** a world year lasts about three real days. The spire falls on 2028-08-19, the trees go in on 2028-11-24, and they take about 14 years to reach full size.

## Files

- `manifest.json`: identity, pitch, clock and review instants
- `world.js`: history of the square (cloud, lightning, planting) and the light that follows from it
- `geometry.js`: the fixed picture plane, stylized sun, tower silhouette, lamps and tree sites
- `crowd.js`: where every figure is, as a pure function of seed, time and world state
- `town.js`: sky, river, roofs and façades as a list of strokes
- `index.js`: Three.js WebGL 2 renderer. Instanced strokes, then one pass for paint relief and canvas weave
- `trace.test.js`: the checks listed above

## Evidence

All stills come from the final code and the manifest seed.

| File | World time (UTC) | Shows |
| --- | --- | --- |
| `1-before-2028-06-20T160042Z.png` | 2028-06-20 16:00:42 | The whole shadow, spire and cross included |
| `2-during-2028-08-20T160042Z.png` | 2028-08-20 16:00:42 | The day after the storm: blunt shadow, fallen spire roped off |
| `3-after-2036-06-20T160042Z.png` | 2036-06-20 16:00:42 | Seven grown trees in an arc, relaid paving |
| `still.png` (1600×900) | 2036-06-20 16:00:42 | Thumbnail, the same picture as "after" |
| `still-phone.png` (390×844 at 2x) | 2036-06-20 16:00:42 | Phone crop |

There is no motion clip here. The jam director records one live 30-second clip per entry.

## Provenance and credits

- Every stroke, figure, color and event is generated in code from the seed `largo-da-torre-e05`. No image, font, sound or model files are used.
- Style study: Camille Pissarro, *Boulevard Montmartre, Spring* (`brief/refs/10.jpg`), with the winter morning (11) and rain (12) versions for the crowds. They were only looked at. Nothing from them ships.
- Largo da Torre and Vale de Cal are invented.
- Three.js 0.185.1, MIT, © 2010-2026 three.js authors.
- Living Timeline 0.3.0-alpha.1, MIT, license in `engine/LICENSE`.

## Measured performance

Measured on the jam Mac in headless Chrome while the other entries were also working (load average about 280 to 430).

| Measure | Result |
| --- | --- |
| Frame gap over 8 s live, 1600×900 at 1x | median 16.7 ms, 95th percentile 16.7 ms |
| Frame gap over 8 s live, 390×844 at 2x | median 16.7 ms, 95th percentile 16.7 ms |
| Fresh world read at the freeze (2036-07-06 04:00) | 77 to 249 ms |
| Fresh world read 30 days later (2046-05-15 04:00) | 143 to 220 ms |
| First draw after opening | usually 0.3 to 1.9 s, slowest seen 3.2 s |

## Fallbacks and resilience

- **Reduced motion:** still pictures 10 world minutes apart, each held about 3.5 seconds, joined by slow dissolves. No lightning flash.
- **Hidden tab:** no frames are drawn while hidden. On return the picture is at the current world time.
- **Resize:** phone to desktop and back gives exactly the same pixels as a fresh load at that size.
- **Opening and closing:** 24 opens and closes in one page end on an identical picture, and leave nothing behind beyond what an empty Three.js renderer leaves.
- **Lost graphics context:** the picture comes back identical after a restore. Three.js logs a few harmless "object does not belong to this context" messages.
- **No WebGL 2:** there is no fallback renderer. `mount` throws `Error creating WebGL context.`

## Known gaps

- The sun is stylized. It crosses the sky more slowly than a real southern summer sun, so that the shadow sweeps the square.
- A person's stroll takes 4 to 20 world minutes, much slower than life, so that it can be followed at 120x.
- The pitch said the blunt shadow no longer reaches the trees. That holds at each tree's own hour. At other hours the wide tower shaft still sweeps over some of them.
- People step in and out at the far façades without an opening door.
- On a phone, the outermost tree is partly cut by the right edge.
- Tested only in headless Chrome on one Mac. Not tested on a real phone, in Safari or Firefox, or with a screen reader.
