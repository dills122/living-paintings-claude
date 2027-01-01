import { DAY, HOUR, MINUTE } from 'ordinary-hours'
import { BEDS, HURDLES, RIPE, crossings, ditchAt, hurdleX } from './layout.js'
import { catDay, catNight } from './cat.js'

const ROUNDS = [7.5, 11.25, 14.75]
export const RUN = 4 * MINUTE // 20 seconds of wall time at 12x
export const LEAD = 8 * MINUTE
const PROWL = 6 * MINUTE
const hours = h => Math.round(h * HOUR)
const round2 = n => Math.round(n * 100) / 100

export default {
  initial: ({ random }) => ({
    // n counts wettings; a bed without cloth has web false.
    beds: Array.from({ length: BEDS }, (_, b) => ({
      web: true, n: Math.floor(random('n/' + b) * RIPE), wetAt: null, mud: null, liftedAt: null
    })),
    // Day on which each hurdle was woven. The oldest predate the epoch.
    fence: Array.from({ length: HURDLES }, (_, i) => ({ set: -Math.floor(20 + random('h/' + i) * 220), down: false })),
    trails: [],
    missed: [],
    vat: [], // when each fouled web went into the wash-house
    lastEscape: -9,
    escapes: 0,
    washed: 0,
    sold: 0,
    cat: [] // her last places and today's, each with the moment she sets out for it
  }),

  plan({ time, day, state, after, random, pick }) {
    // Rested beds receive a brown web at first light.
    let laid = 0
    state.beds.forEach((bed, b) => {
      if (!bed.web && time - bed.liftedAt > 1.2 * DAY && laid < 5) {
        after('lay', hours(5.6) + laid++ * 21 * MINUTE, { b }, 18 * MINUTE)
      }
    })
    // Three pairs of whitsters, two ditches each, three rounds a day.
    const wets = []
    let loose = null
    ROUNDS.forEach((start, r) => {
      for (let g = 0; g < 6; g++) {
        const late = random('late/' + r + '/' + g) * 9 * MINUTE
        after('wet', hours(start) + (g % 2) * 66 * MINUTE + Math.floor(late), { g, r }, 56 * MINUTE)
        wets.push({ g, r, from: time + hours(start) + (g % 2) * 66 * MINUTE + Math.floor(late) })
      }
    })
    after('evening', hours(17.4))
    // The night watchman walks the rows until first light.
    after('watch', hours(20.7), undefined, Math.round(8.8 * HOUR))
    // The sow tries one of the four oldest hurdles.
    const old = state.fence.map((h, i) => ({ i, set: h.set }))
      .filter(h => h.i > 3 && h.i < HURDLES - 4)
      .sort((a, b) => a.set - b.set || a.i - b.i).slice(0, 4)
    if (day >= 2 && day - state.lastEscape >= 4 && random('sow') < 0.32) {
      const { i } = pick('hurdle', old)
      const x = round2(hurdleX(i) + 0.8)
      const run = {
        id: day, hurdle: i, x, dir: x < -2 ? 1 : -1,
        reach: round2(15 + random('reach') * 6), depth: round2(11 + random('depth') * 14),
        amp: round2(2.2 + random('amp') * 2.4), turns: round2(1.1 + random('turns') * 0.7)
      }
      // She comes while people are working, in either half of a round.
      const begin = pick('round', ROUNDS) * HOUR + (13 + random('minute') * 34 + (random('half') < 0.5 ? 66 : 0)) * MINUTE
      after('prowl', Math.floor(begin) - PROWL, { hurdle: i, gives: true }, PROWL)
      after('escape', Math.floor(begin), run, RUN)
      loose = { ...run, from: time + Math.floor(begin) }
    } else {
      // Most days the wattle holds and she trots home again.
      for (const [k, start] of [[0, 6.4], [1, 9.9], [2, 13.6], [3, 18.6]]) {
        const { i } = pick('try/' + k, old)
        after('prowl', hours(start) + Math.floor(random('prowl/' + k) * 50 * MINUTE), { hurdle: i, gives: false }, 2 * PROWL)
      }
    }
    state.cat = catDay({ time, state, wets, run: loose })
  },

  rules: {
    lay: {
      end({ state, event }) {
        state.beds[event.data.b] = { web: true, n: 0, wetAt: null, mud: null, liftedAt: state.beds[event.data.b].liftedAt }
      }
    },
    wet: {
      end({ state, event, time }) {
        const { g } = event.data
        // Cloth dropped during a chase misses its round and falls behind.
        if (state.missed.includes(g)) {
          state.missed = state.missed.filter(m => m !== g)
          return
        }
        for (let b = g * 4; b < g * 4 + 4; b++) {
          const bed = state.beds[b]
          if (bed.web && bed.mud === null) { bed.n = Math.min(RIPE, bed.n + 1); bed.wetAt = time }
        }
      }
    },
    evening: {
      start({ state, after, time }) {
        const beds = state.beds.map((bed, b) => ({ ...bed, b })).filter(bed => bed.web)
        const foul = beds.filter(bed => bed.mud !== null).sort((a, b) => a.mud - b.mud || a.b - b.b).slice(0, 2)
        const ripe = beds.filter(bed => bed.mud === null && bed.n >= RIPE).slice(0, 3)
        const lifted = [...foul, ...ripe]
        lifted.forEach((bed, k) => {
          after('roll', (1 + k * 17) * MINUTE, { b: bed.b, to: bed.mud === null ? 'town' : 'wash' }, 15 * MINUTE)
        })
        state.cat = catNight({ time, state, lifted: lifted.map(bed => bed.b) })
      }
    },
    roll: {
      end({ state, event, time, after }) {
        const bed = state.beds[event.data.b]
        if (event.data.to === 'town') state.sold++
        else {
          state.washed++
          state.vat = [...state.vat, time].slice(-4)
        }
        after('carry', 1, event.data, 16 * MINUTE)
        state.beds[event.data.b] = { ...bed, web: false, n: 0, wetAt: null, mud: null, liftedAt: time }
        const used = new Set(state.beds.map(b => b.mud))
        state.trails = state.trails.filter(run => used.has(run.id) || time - run.at < 4 * DAY)
      }
    },
    escape: {
      start({ state, event, after, active, time, day }) {
        const run = event.data
        state.fence[run.hurdle].down = true
        state.lastEscape = day
        state.escapes++
        state.trails.push({ ...run, at: time })
        // Any crew within shouting distance of her line drops its scoops.
        const [lo, hi] = [run.x, run.x + run.dir * run.reach].sort((a, b) => a - b)
        state.missed = active.filter(e => e.type === 'wet').map(e => e.data.g)
          .filter(g => ditchAt(g + 1).x1 > lo - 9 && ditchAt(g).x0 < hi + 9)
        for (const { b, s } of crossings(run)) {
          if (state.beds[b].web) after('foul', Math.floor(s * RUN), { b, run: run.id })
        }
        after('lead', RUN, run, LEAD)
        after('mend', RUN + LEAD + 5 * MINUTE, { hurdle: run.hurdle }, 25 * MINUTE)
      }
    },
    foul: { start({ state, event }) { state.beds[event.data.b].mud = event.data.run } },
    lead: {},
    prowl: {},
    watch: {},
    carry: {},
    mend: { end({ state, event, day }) { state.fence[event.data.hurdle] = { set: day, down: false } } }
  },

  signals: ({ dayProgress, drift, environment }) => ({
    hour: dayProgress * 24,
    wind: drift('wind', 40 * MINUTE),
    haze: environment.fog
  })
}
