import { HOUR } from '../../engine/living-timeline.js'

export const SLOTS = 45   // stones in a finished cairn
export const MOST = 9     // markers the pass will hold, crest included
export const SIGHT = 0.2  // a stretch of route wider than this cannot be crossed blind
const BURIED = 6          // a marker lower than this disappears under the snow
const OLD = -1000         // laid long before the epoch

const winter = day => 0.5 + 0.5 * Math.cos(2 * Math.PI * (day - 25) / 365)
const stones = (n, laid) => Array(n).fill(laid)

// The widest stretch of the pass with no marker in it.
export function gap(cairns) {
  const line = [0, ...cairns.map(c => c.q)].sort((a, b) => a - b)
  let best = [0, 0]
  for (let i = 1; i < line.length; i++) if (line[i] - line[i - 1] > best[1] - best[0]) best = [line[i - 1], line[i]]
  return best
}

// Height of the sun in degrees at 68 degrees north. Day 0 is the winter solstice.
export function sunHeight(day, dayProgress) {
  const rad = Math.PI / 180, tilt = -23.44 * rad * Math.cos(2 * Math.PI * (day + dayProgress) / 365.25)
  const hour = 2 * Math.PI * (dayProgress - 0.5)
  return Math.asin(Math.sin(68 * rad) * Math.sin(tilt) + Math.cos(68 * rad) * Math.cos(tilt) * Math.cos(hour)) / rad
}
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

export default {
  initial: {
    cairns: [
      { id: 0, q: 1, off: 0, stones: stones(31, OLD), fallen: [] },
      { id: 1, q: 0.24, off: 0, stones: stones(22, OLD), fallen: [] },
      { id: 2, q: 0.62, off: 0, stones: stones(17, OLD), fallen: [] }
    ],
    made: 3,       // markers ever built, also the next id
    crossings: 0,
    lost: 0
  },

  plan({ day, state, random, pick, after }) {
    const stormy = random('storm') < 0.07 + 0.25 * winter(day)
    const blowFrom = 1 + 15 * random('storm/at'), blowFor = 5 + 7 * random('storm/for')
    if (stormy) after('whiteout', Math.round(blowFrom * HOUR), null, Math.round(blowFor * HOUR))

    const [a, b] = gap(state.cairns)
    let found = state.cairns.length >= MOST || b - a < SIGHT
    const count = 3 + Math.floor(3 * random('count'))
    for (let k = 0; k < count; k++) {
      const at = 0.5 + (k + 0.1 + 0.8 * random('at/' + k)) * 20 / count
      const out = random('way/' + k) < 0.5
      // One stone each: first where the wind has knocked some down, otherwise wherever they choose.
      const open = state.cairns.filter(c => c.stones.length < SLOTS)
      const hurt = open.filter(c => c.fallen.length)
      const goal = pick('goal/' + k, hurt.length && random('mend/' + k) < 0.6 ? hurt : open.length ? open : state.cairns)
      const caught = stormy && !found && at > blowFrom - 1 && at < blowFrom + blowFor - 1.5
      const hours = caught ? 6 : 3
      const pauses = [{ q: goal.q, share: 0.4 / hours, lay: goal.id }]
      if (caught) {
        found = true
        const q = a + (b - a) * (0.42 + 0.16 * random('lost/q')), side = random('lost/side') < 0.5 ? -1 : 1
        pauses.push({ q, share: 3 / hours, build: side * (0.03 + 0.05 * random('lost/off')) })
      }
      pauses.sort((x, y) => out ? x.q - y.q : y.q - x.q)
      after('crossing', Math.round(at * HOUR), {
        from: out ? 0 : 1.3, to: out ? 1.3 : 0, pauses, hours, strand: 2 * random('strand/' + k) - 1
      }, hours * HOUR)
    }
  },

  rules: {
    whiteout: {
      // When it clears, some markers are shorter and some are gone.
      end({ state, random }) {
        for (const c of state.cairns) {
          const crest = c.id === 0, r = random('hit/' + c.id)
          if (r > (crest ? 0.3 : 0.6)) continue
          const n = 1 + Math.floor((crest ? 4 : 13) * random('drop/' + c.id) ** 1.6)
          const keep = crest ? 30 : 0
          // Stones left lying from an earlier storm are drifted over for good.
          c.fallen = c.stones.splice(Math.max(keep, c.stones.length - n)).slice(-7)
        }
        state.cairns = state.cairns.filter(c => c.id === 0 || c.stones.length >= BURIED)
      }
    },
    crossing: {
      start({ state, event, after }) {
        state.crossings++
        const { from, to, pauses, hours } = event.data
        const pace = (to - from) / (1 - pauses.reduce((s, p) => s + p.share, 0))
        let used = 0, q = from
        for (const p of pauses) {
          used += (p.q - q) / pace + p.share * 0.6
          after(p.build === undefined ? 'lay' : 'build', Math.max(1, Math.round(used * hours * HOUR)), p)
          used += p.share * 0.4
          q = p.q
        }
      }
    },
    lay: {
      start({ state, day, event }) {
        const c = state.cairns.find(c => c.id === event.data.lay)
        if (!c || c.stones.length >= SLOTS) return
        c.stones.push(c.fallen.length ? c.fallen.pop() : day)
      }
    },
    build: {
      start({ state, day, event }) {
        state.lost++
        state.cairns.push({ id: state.made++, q: event.data.q, off: event.data.build, stones: stones(14, day), fallen: [] })
      }
    }
  },

  signals({ day, dayProgress, active, drift }) {
    const storm = active.find(e => e.type === 'whiteout')
    const hours = storm ? (storm.end - storm.start) / HOUR : 1
    return {
      cold: winter(day + dayProgress),
      light: ease(-9, 15, sunHeight(day, dayProgress)),
      storm: storm ? Math.min(1, storm.progress * hours, (1 - storm.progress) * hours) : 0,
      wind: 0.3 + 0.7 * drift('wind', 5 * HOUR)
    }
  }
}
