<p align="center"><a href="https://dills122.github.io/living-paintings-claude/"><img src="gallery/stills/e02.jpg" width="860" alt="A stranded wooden ship on a moonlit tidal flat, below a hill of lit houses."></a></p>

# Living Paintings

**Ten paintings that keep going when you leave.** [Visit the gallery](https://dills122.github.io/living-paintings-claude/)

Each painting is a place with its own weather, work and accidents. Things happen there whether or not anyone is watching, and they leave marks. A tank comes down and its shadow stays on the wall. A stranded ship is carried up a hill and becomes a village.

## Visiting

The gallery opens on one painting and changes to another every hour. Each painting opens live, at its own speed. Move the **Speed** slider all the way left for real time. The picture carries on from the same moment, and **Back to live** returns to the shared clock. The arrow keys move between paintings.

Six of the ten need WebGL 2: E02, E03, E05, E07, E08 and E10. The gallery has been tested in desktop Chrome, including at phone size, but not on a real phone or in Safari or Firefox.

## The paintings

| Painting | Style | Speed | Source |
| --- | --- | --- | --- |
| [Where the Water Tank Stood](https://dills122.github.io/living-paintings-claude/#water-tank) | American Precisionism | 120× | [E01](scenes/e01/) |
| [The Ship Goes Up the Hill](https://dills122.github.io/living-paintings-claude/#ship-up-the-hill) | Romantic nocturnes | 24× | [E02](scenes/e02/) |
| [Twelve Doors](https://dills122.github.io/living-paintings-claude/#twelve-doors) | Industrial Romanticism | 24× | [E03](scenes/e03/) |
| [The Fields That Keep the Moon](https://dills122.github.io/living-paintings-claude/#moon-fields) | Japanese shin-hanga | 365× | [E04](scenes/e04/) |
| [Everyone Moves Over](https://dills122.github.io/living-paintings-claude/#everyone-moves-over) | Urban Impressionism | 120× | [E05](scenes/e05/) |
| [One Stone Each](https://dills122.github.io/living-paintings-claude/#one-stone-each) | Nordic Symbolism | 60× | [E06](scenes/e06/) |
| [What Was Spilled](https://dills122.github.io/living-paintings-claude/#what-was-spilled) | Domestic Intimism | 240× | [E07](scenes/e07/) |
| [Fifteen Houses Share One Moon](https://dills122.github.io/living-paintings-claude/#one-moon) | Dreamlike Symbolism | 360× | [E08](scenes/e08/) |
| [The Whitsters' Meadow](https://dills122.github.io/living-paintings-claude/#whitsters-meadow) | Northern Renaissance | 12× | [E09](scenes/e09/) |
| [The Low Rows](https://dills122.github.io/living-paintings-claude/#low-rows) | Tonalism | 480× | [E10](scenes/e10/) |

Ten contestants, each a separate Claude Opus 5.6 session, got the same brief in a one-evening game jam and built one painting each. The places are invented. A sister edition made with Codex is at [living-paintings](https://github.com/dills122/living-paintings).

Round two is [People Watching](https://dills122.github.io/people-watching/): six ordinary places in other times, full of people, running on your own clock. Its code is at [people-watching](https://github.com/dills122/people-watching).

Since then: [Punxsutawney, 1953](https://dills122.github.io/punxsutawney-1953/), one small-town street corner with its own people, weather and weekly paper. Its code is at [punxsutawney-1953](https://github.com/dills122/punxsutawney-1953).

## How it works

[Ordinary Hours](https://www.npmjs.com/package/ordinary-hours/v/1.0.0-rc.1) rebuilds each place's whole history from a seed, a start date and a set of rules. Everyone who opens a painting at the same moment sees the same thing, and nothing is stored on a server.

## Run it yourself

Use Node.js 22.23.3.

```sh
npm ci
npm run build
npm start
```

`npm run check` tests all ten paintings, builds the gallery and tests its clock. Every push to `main` runs the same checks and then publishes the site.

The live gallery and studio tools use the locked npm package. The original Living Timeline alpha.1 kit stays in `engine/` for reference.

Each painting's folder has the contestant's own README, unchanged from the jam. Some of them mention `brief/` and `PITCH-REPLY.md`, which were jam paperwork and are not included here.

## Credits

Ordinary Hours and Three.js are MIT licensed. The speed control is adapted from the Codex edition. Every image is drawn by code.
