# The Ship Goes Up the Hill

E02 · Romantic nocturnes · Three.js WebGL 2

A wooden ship lies stranded on a tidal flat below a headland. On the big tides around full and new moon, villagers strip it by lantern light, sledge the pieces over the sand and build them into houses. The ship shrinks to ribs. A village grows on the hill, with the ship's lit stern as its hall. Then a gale brings another ship.

Time runs at a fixed 24×, so one real hour is one day on the sands, and it is midnight there at the top of every UTC hour. The piece needs no input.

## Launch

Node 22.23.3, from the repository root:

```sh
npm ci
npm run preview -- e02
```

Open the address printed after `Live`. The three addresses above it are the fixed review instants in `manifest.json`.

## Test

```sh
npm test
npm run replay -- e02
node --test scenes/e02/trace.test.js
node scenes/e02/browser.check.mjs http://127.0.0.1:PORT/
```

The last one needs the preview running and desktop Chrome on macOS. Give it the live address.

`trace.test.js` checks the lasting trace:

1. Every load is in exactly one place (ship, sledge, sand, stack or hill), and the village is made only of what left the ships.
2. The stern is aboard before, on the sledge during, and a hall on the hill after. It is still there a month later, along with the bare keel.
3. A load dropped for the revenue cutter stays where it fell, and is built in later.
4. Sledge tracks last until the tide returns.
5. In the month after the freeze, the bay is never without people or boats for more than three real minutes.
6. A cold read takes under five seconds at the freeze and 30 days later.

Result: 6 pass, 0 fail. Shared replay: PASS. `npm test`: 3 pass, 0 fail.

## What to look for

| When | What happens | What it changes |
|---|---|---|
| Any time | Clouds drift and gusts cross the bay | Moonlit patches shift. Gusts break up every reflection and lean the chimney smoke. |
| Most hours with water in the bay | A skiff crosses, lit after dark | Its wake breaks the reflections and its lamp lays a line of light on the water |
| Other good low tides | Cocklers walk out from the shore with baskets, by lantern after dark | Their lights lie in the wet sand |
| Nights near full and new moon | The gang strips the ship and hauls each load to the hill | The ship loses that piece, tracks shine in the sand and the timber stack grows |
| Some of those nights | A revenue cutter rounds the headland | Lamps go out one by one and the load is left on the sand |
| Evenings between big tides | Lanterns climb the lane | The stack shrinks and houses rise |
| A fortnight or more after a ship is bare | A gale | A ship with a different outline arrives and the old ribs stay |

## Evidence

All stills use seed `tarry-sands-1` and are drawn by the submitted code. Times are world instants in UTC.

| File | Instant | Shows |
|---|---|---|
| `evidence/1-before.png` | 2027-01-08T22:46:00Z | Nearly whole ship, one house |
| `evidence/2-interruption.png` | 2027-02-04T20:12:00Z | The cutter in view, every light out |
| `evidence/3-during.png` | 2027-03-08T23:36:00Z | The stern crossing on the sledge |
| `evidence/4-after.png` | 2027-06-06T00:05:00Z | Bare ribs, lit hall and village |
| `evidence/still.png`, `evidence/still-phone.png` | 2027-07-05T22:46:00Z | The second ship among the ribs of the first |

Numbers 1, 3 and 4 are the three review instants. The director records the motion clip.

## Measured

On an Apple M1 Max in desktop Chrome, headless with the GPU on, 2026-12-28:

- **Frame pacing** at 1600×900 over 8 seconds: median 16.7 ms, worst 16.8 ms. This is the browser's frame interval. The host draws 24 of those frames each second.
- **Cold read** of the world: 23 ms at the freeze and 105 ms 30 days later in one run. The slowest seen was 700 ms, with the machine heavily loaded by other work.
- **Twenty openings and closings** in one page: no errors or warnings, and the picture matched a single opening. The JavaScript heap was 3.3 MB after 4 and 4.8 MB after 20.
- **Hidden tab:** nothing is drawn while hidden. On return the picture is identical to a fresh opening at the same moment.
- **Resize** to 390×844, then 1024×768 at 2×, and back: identical picture.
- **Lost graphics context:** after it is restored the picture is identical.
- **Reduced motion:** ripples, gusts, walking steps and lamp flicker stop. The clock, clouds, tide and people's positions still advance.

## Fallback

There is none. The approved renderer is WebGL 2. With WebGL blocked, the scene fails at once with `THREE.WebGLRenderer: Error creating WebGL context`, which the preview prints on the page.

## Known gaps

- Not tested on a real phone, in Safari or Firefox, or running for hours. The phone layout was checked at 390×844 in desktop Chrome.
- Hauling gathers around the big tides, about every 15 real hours. A visitor between them sees the tide, boats, cocklers and house lights, but may not see a sledge or the cutter.
- With nobody about, for at most two and a half real minutes at a time, only cloud, wind, smoke and lights move.
- The hill's 18 plots fill after roughly 25 real days. Later loads add storeys and then repairs, so the village changes more slowly.
- The moon and tides follow a simplified model that suits the story. They are not an almanac.

## Credits

- Concept, code and every image are original to this entry. Ship, hill, figures and shore are drawn in code on canvases. Sky, water, light and paint texture are a GLSL shader. There are no image, font, sound or model files.
- Studied, not copied: Johan Christian Dahl, *View of Dresden by Moonlight* (study 01).
- [Living Timeline](https://github.com/dills122/living-timeline) 0.3.0-alpha.1, MIT. World clock, events and replay.
- [Three.js](https://threejs.org) 0.185.1, MIT. WebGL 2 renderer.
- esbuild 0.28.2, MIT, bundles the shared preview.
