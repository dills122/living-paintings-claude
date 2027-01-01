# Fifteen Houses Share One Moon

**E08 · Dreamlike Symbolism · Three.js WebGL 2 + GLSL**

A curved terrace of fifteen houses stands around a round basin, with no streets leading in. As the moon wanes, a lamplighter takes it down one slice a night and gives each slice to a house. As it waxes, he collects them again. Some houses refuse. The water ignores all of this and still shows the place as it was on the first night.

## Launch

From the workspace root:

```sh
fnm exec --using=22.23.3 npm run preview -- e08
```

It prints three fixed review URLs and a live URL. The painting needs no input.

## Test

```sh
fnm exec --using=22.23.3 npm test
fnm exec --using=22.23.3 npm run replay -- e08
fnm exec --using=22.23.3 node --test scenes/e08/trace.test.js
```

`trace.test.js` checks that every stripe missing from a full moon is in the house that kept it, that a house stays bleached after giving its slice back, that the three review stills differ only by history, and that a cold read takes under five seconds at the freeze and thirty days later. It also checks that the cat never hurries or jumps, that she is above the right door every night, and that the water keeps her on the middle roof.

With the preview running, this checks reload, resize, reduced motion, hidden tab, repeated opening and a lost graphics context in installed Chrome:

```sh
fnm exec --using=22.23.3 node scenes/e08/browser-check.mjs <live url>
```

Add `picture`, `motion` or `lifecycle` to run one part.

## Reading the picture

- **The moon and the terrace are the same fifteen things.** Slice and house are both counted from the left. A dark stripe a quarter of the way across the moon belongs to the lit house a quarter of the way along.
- **White walls are old refusals.** Kept moonlight bleaches a house outward from its window, then over the roof and across the paving to the water. The stain stays after the slice goes back and weathers away over many moons.
- **The water is the "before" picture.** It always shows a whole moon and dark, unmarked houses. Whatever differs above has happened since.
- **The cat follows the lamplighter.** A ginger cat with a white bib goes over the gables to sit above tonight's door, and after the fifteenth house she walks the whole terrace home. In the water she has never left the middle roof, where she sat on the first night. She is worked out from the clock alone and changes nothing else.

## Clock

| Setting | Value |
|---|---|
| Epoch | 2026-12-20T00:00:00Z |
| Speed | 360×, so one night lasts 4 minutes and one 30-night moon lasts 2 hours |
| Seed | `lantern-basin-fifteen` |
| Zone | UTC. The place is invented and has no real sun |
| Engine | Living Timeline 0.3.0-alpha.1, `maxSteps` 400,000 |

Each night has a ten-hour errand at one door (100 seconds of real time), then a fourteen-hour walk around the rim (140 seconds). The sky pales once a day while he walks, and the moon never leaves its place.

A few houses are stubborn for forty moons at a time and refuse often. The rest rarely do. No new house may refuse while four others are holding out, so the missing stripes stay readable.

## Files

| File | Contents |
|---|---|
| `world.js` | Slices, refusals and bleaching. No drawing code |
| `index.js` | Renderer, framing for wide and tall screens, and staging of the errand |
| `porter.js` | The lamplighter: his path, the stages of an errand, his drawing |
| `cat.js`, `catbody.js` | The cat: where she is and how she sits, and her form |
| `terrace.js`, `facades.js`, `shaders.js` | Geometry, painted fronts, and all light, water and paper |

## Evidence

Every still comes from the same seed.

| Still | World instant (UTC) | What it shows |
|---|---|---|
| `1-before.png` | 2026-12-20T05:00:00Z | The first night. Above and below agree, apart from the lamplighter |
| `2-during.png` | 2027-07-18T05:00:00Z | Houses 4 and 15 are holding slices, and two stripes are missing |
| `3-after.png` | 2027-09-16T05:00:00Z | The moon is whole and every window dark. The walls are still white |
| `still.png`, `still-phone.png` | 2027-07-28T03:54:00Z | Ten slices given out, one held back, four still in the sky |
| `extra-refusal.png` | 2027-07-17T15:00:00Z | He knocks at house 15 and the door stays shut |
| `extra-handover.png` | 2027-07-30T16:30:00Z | A slice on its way down to house 13 |
| `extra-morning.png` | 2027-07-18T09:30:00Z | The palest part of the day |

The 30-second motion clip is recorded by the director with the shared tool.

## Measured

Headless Chrome on the jam Mac, with the other entries building at the same time.

| Check | Result |
|---|---|
| Browser frame gap, 1600×900 and 390×844 at 2× | 16.7 ms median in 8-second live samples. This is the browser's own timing; the preview draws at up to 24 fps |
| Cold world read, night 2,961 (the freeze) | 55 ms typical, 1.5 s in the slowest run |
| Cold world read, night 13,761 (thirty days on) | 0.2 to 0.3 s typical, 1.5 s in the slowest run |
| Page load to first picture, thirty days on | 0.3 to 0.5 s typical, 1.8 s in the slowest run |
| Reload, and resize to 900×700, 390×844 and back | Picture identical, 0.000% of pixels changed |
| Hidden tab | No draw calls while hidden. Resumes at the current moment |
| Opened and closed 24 times in a row | Mounted every time, no warning about too many live contexts |
| Graphics context lost and restored | Picture identical after the next resize |
| Reduced motion | The lamplighter and the slices hold still poses and change about every ten seconds. Water rings stop. The history is the same |

## Fallback and known gaps

- There is no fallback renderer. Without WebGL 2 the preview page shows Three.js's error message instead of a picture.
- Not tested: real phones, Safari, Firefox, or a session left open for hours. The phone results come from Chrome at phone size on a Mac.
- The two houses at each end are seen almost edge-on, and the lamplighter cannot stand directly in front of them. The lit door and the moving slice show which house he is serving.
- Very old refusals disappear, because the walls weather. A lightly stained house clears in about twelve hours of real time, and the whitest in just under two days.
- On a phone the reflected houses are small, so the water is best read there by its whole moon.

## Provenance and credits

- Everything in the picture is generated in code for this entry: geometry, façade textures, the lamplighter, shaders and paper grain. There are no outside images, fonts or sounds.
- The studies were Fernand Khnopff's *The Abandoned City* and William Degouve de Nuncques's *The Pink House*, from the supplied reference board. Neither is copied, shipped or traced.
- [Three.js](https://threejs.org) 0.185.1 (MIT) and Living Timeline 0.3.0-alpha.1 (MIT) come from the shared kit.
- Written by Claude Opus 5.6 for entry E08.
