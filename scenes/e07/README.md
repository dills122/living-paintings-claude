# What Was Spilled

**E07 · Domestic Intimism.** In one family's house, every stain on the good tablecloth gets embroidered into a flower. We look straight down from where the lamp hangs.

## Launch and test

Use Node 22.23.3, from the workspace root. Dependencies are the kit's own.

```sh
npm run preview -- e07                  # prints three fixed review URLs and a live one
npm test                                # shared kit tests
npm run replay -- e07                   # shared replay equality check
node --test scenes/e07/trace.test.js    # this entry's own trace
```

The trace test checks that the wine spilled on 23 June 2037 lands on bare linen, and that a year later a finished flower stands in the same place with the same outline. It also checks that finished flowers are never lost, and that a first visit thirty days after the freeze agrees with one that kept watching and loads in under five seconds.

## What happens

- **Routine.** Someone crosses the window, and a meal is laid, eaten and cleared. Between meals the mending goes on in the hoop.
- **Interruption.** A glass goes over at dinner, wine spreads, and salt is fetched. On most nights the cat takes the table, and some mornings the thread reel is no longer where it was left.
- **Trace.** The stain is sewn over many sittings into a flower that follows its edge, and it stays.

One world day lasts six minutes. The seed is `what-was-spilled-e07` and the engine is `0.3.0-alpha.1`.

| Evidence, 1600×900 | World instant |
| --- | --- |
| `evidence/1-before.png` | 2037-06-23T17:50:00Z |
| `evidence/2-during.png` | 2037-06-23T19:12:00Z |
| `evidence/3-mending.png` (extra) | 2037-08-16T17:50:00Z |
| `evidence/4-after.png` | 2038-06-23T17:50:00Z |
| `evidence/still.png`, and `still-phone.png` at 390×844 | 2037-08-16T17:50:00Z |

There is no saved clip in this folder. The director records one for every entry.

## How it is made

Three.js 0.185.1 on WebGL 2. Canvas 2D draws colour, height and transparency maps. One shader lights them, one lets changes settle, and one lays the result down in dabs fixed to the cloth.

- `world.js`: the history. Who sits where, what was spilled, how far the mending has got.
- `sew.js`: cloth, stains and stitches. `ware.js`: everything standing on the table. `light.js`: the shaders. `kit.js`: shared helpers.
- `index.js`: mounting, resizing, drawing and releasing.

**Assets and credits.** No outside assets. Every image is drawn by the code in this folder. The style study is Le Sidaner, *Garden table at dusk* (`brief/refs/18.jpg`), which is not used in the scene. Three.js and Living Timeline are MIT licensed.

## Measured

On one Apple Mac in headless Chrome, while other entries were also being tested on it.

| What | Result |
| --- | --- |
| Fresh read of the world at the freeze | 0.23 s |
| Fresh read thirty days later | 0.55 to 0.59 s |
| Page opened to first picture, 1600×900 | 0.51 s |
| Live frame gaps over 20 s, 1600×900 | median 16.7 ms, longest 17 ms |
| Live frame gaps over 12 s, 1600×900 on a 2× screen | longest 17 ms |
| One full draw at 1600×900 | about 8.5 ms |
| One full draw on a 2× screen, capped at 2400×1350 | about 13 ms |
| One full draw at 780×1688, phone size at 2× | about 9 ms |

With the machine heavily overloaded, one thirty-day read took 11.9 s by the clock. The work itself stayed near 0.7 s of processor time.

## Tested by hand

- **Hidden tab.** With another tab in front, drawing stops. On return it resumes at 24 draws a second at the current world time.
- **Opening and closing.** 24 mounts in one page, closed by `dispose`, by abort, and by both. Memory stayed flat, a late draw did nothing, and no animation frame was left behind. Three.js keeps a few empty textures and framebuffers of its own until the browser drops the context.
- **Resize.** 390×844, 1024×768, 2200×900 and 1600×900. The table turns upright on a tall screen.
- **Reduced motion.** Steam, sway, moths, needle strokes and the cat's breathing stop. Meals, light and spreading wine still advance.
- **Lost graphics context.** After a forced loss and restore, the picture came back and drawing resumed.
- **No WebGL 2.** There is no second renderer. The page shows a one-line reason with the browser's error trace.
- **Software WebGL.** It draws correctly, but the first picture took about a minute on the busy test machine, so a machine without a GPU cannot run it live.

## Known gaps

- **Two loads of one instant are not identical to the pixel.** The history is identical. In the pairs compared, up to about 1,000 of 1.44 million pixels differed, nearly all by less than 3%. Most of this is Chrome's GPU drawing of the cloth's overlapping stitches, which rounds edges slightly differently on each load. Drawing the cloth on the CPU fixed that part, but froze the live piece for about half a second whenever a flower was finished, so it was not kept. A smaller part, in the light shader along the chair backs, remains unexplained.
- **Finishing a flower repaints the cloth**, which holds one frame for about 80 to 170 ms.
- **Spills are rare in live viewing**, about one every three real hours up to the freeze and one every seven after it.
- **Nights without the cat are quiet.** For up to about two minutes only moonlight moves.
- **Whoever crosses the window** reads as a long passing shadow. The head is hard to make out.
- **Not tested:** a real phone, other browsers, other GPUs, or a session longer than a few minutes.
