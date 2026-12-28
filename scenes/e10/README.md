# The Low Rows

E10 · Tonalism · Three.js with WebGL 2 · Living Timeline 0.3.0-alpha.1

An apple orchard in a frost hollow. On frost nights an orchardist lights smoke
pots under the trees, and the smoke lies over the blossom like a blanket. There
is never enough for every row. The rows at the bottom of the hollow keep being
lost, and keep being planted again.

## Launch

From the repository root, with Node 22.23.3:

```sh
npm ci
npm run preview -- e10
```

Open the printed `Live` URL. The three other URLs open the review instants.

## Test

```sh
npm test
npm run replay -- e10
node --test scenes/e10/trace.test.js
```

The trace test checks that:

- blossom browns by exactly the amount the smoke left uncovered
- the same nights without smoke would lose much more
- only trees with surviving blossom are given a ladder in autumn
- every young tree stands where a recorded tree was felled, mostly in the low corner

## What to look for

- **Within 30 seconds.** On a frost night, pots catch behind the lantern and
  smoke slides downwind over the crowns. At other times the orchardist walks,
  mows, picks or burns brush, and mist, cloud and chimney smoke move.
- **Across a year.** About half of the nights from late April to early June
  bring frost. Uncovered blossom browns. Those trees set less fruit or none.
  Sometimes the wind turns and carries the smoke off the rows it was meant for.
- **On return.** A tree that fails two to five springs running is felled, its
  brush is burned, and a staked sapling takes its place. Hard and mild springs
  come in runs, so the line between old and young rows moves.

## Evidence

All stills use seed `low-rows/e10`.

| File in `evidence/` | World instant (UTC) | Size |
| --- | --- | --- |
| `1-before-2027-05-07T0443Z.png` | 2027-05-07T04:43:00Z | 1600×900 |
| `2-during-2047-05-07T0435Z.png` | 2047-05-07T04:35:00Z | 1600×900 |
| `3-after-2047-05-30T1500Z.png` | 2047-05-30T15:00:00Z | 1600×900 |
| `still.png` | 2047-05-07T04:35:00Z | 1600×900 |
| `still-phone.png` | 2047-05-07T04:35:00Z | 390×844 at 2×, 780×1688 pixels |

The first two show the same date twenty years apart. The third is after the
frosts, with petals lying only under trees that kept their blossom. The director
records the 30-second clip after the freeze, so none is included here.

## Files

- `world.js`: rules, daily plan and signals. No drawing.
- `orchard.js`: positions, paths and smoke, shared by the rules and the picture.
- `index.js`: the renderer. `shaders.js`: GLSL. `atlas.js`: tree, figure and prop masks.
- `trace.test.js`: the trace test.

## Assets and credits

- Everything visible is generated in code. There are no image, font, sound or
  model files.
- Studied from the supplied board, not copied or loaded: George Inness, *The
  Home of the Heron*, and James McNeill Whistler, *Nocturne in Black and Gold:
  The Falling Rocket*.
- Living Timeline 0.3.0-alpha.1 (MIT) and Three.js 0.185.1 (MIT).

## Measured

On an Apple M1 Max in headless Chrome, while other builds were loading the machine:

| Measure | Result |
| --- | --- |
| Frame cost, 1600×900 | 14.5 ms median, 22.2 ms at the 95th percentile |
| Frame cost, 780×1688 | 10.4 ms median, 19.7 ms at the 95th percentile |
| Fresh read of the world at the freeze, in Node | about 0.2 to 0.4 s |
| Fresh read 30 days later, in Node | about 0.5 s |
| First draw after navigation | about 1.0 to 3.5 s |

Frame cost includes waiting for the GPU. The shared host paints at up to 24 fps,
which allows 41.7 ms per frame. The internal picture is capped at 2.6 megapixels.

## Checked behaviour

- **Hidden tab:** no draw calls while hidden. On return the picture was
  pixel-identical to a fresh page opened at that time. The hidden state was
  simulated through the Page Visibility API.
- **Open and close:** 24 cycles, alternating `dispose()` and abort, gave
  identical first pictures and no lost context.
- **Resize:** desktop, phone portrait, phone landscape and back.
- **Reduced motion:** the picture holds still and is repainted every 7.5 seconds,
  once per orchard hour, in a step with no fade.
- **Lost graphics context:** the same picture returns after a restore.

## Fallback and known gaps

- There is no fallback renderer. This entry does not use WebGPU, and a browser
  without WebGL 2 shows the host's error message instead of the painting.
- Not tested on real phones, or in Safari or Firefox.
- The quietest moments are the small hours outside frost season. Only mist
  moves, and the farmhouse window is the one warm note.
- Drifting cloud and chimney noise restart once every 30 minutes, timed for 3 a.m.
  in the orchard when neither can be seen.
