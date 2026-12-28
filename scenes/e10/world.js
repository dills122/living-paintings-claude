import { HOUR } from '../../engine/living-timeline.js'
import {
  COUNT, ROWS, DEEP, YEAR, coverage, browned, potOrder, potX, potZ, treeX, treeZ, reach, roundHours
} from './orchard.js'

// Each engine day runs from local noon to noon, so one night never spans two plans.
const START = 346 // the epoch falls on 12 December
export const doyOf = day => (day + START) % YEAR
const PLANTING = 74, BLOOM = 108, LAST_FROST = 160, SET = 200, PICKING = 254, LEAVES_DOWN = 305, VERDICT = 335

// A young tree carries only a little blossom.
export const promise = (planted, day) => Math.min(1, Math.max(0.15, (day - planted) / (6 * YEAR)))
// How many failed springs each tree is forgiven before it is felled.
export const patience = i => 2 + (i * 7) % 4
const between = (x, a, b) => x >= a && x < b
const h = hours => Math.round(hours * HOUR)

export default {
  maxSteps: 2000000,
  initial: ({ random }) => ({
    bloom: Array(COUNT).fill(1), // blossom that survived this spring, 0 to 1
    fruit: Array(COUNT).fill(0), // apples hanging now, 0 to 1
    fails: Array(COUNT).fill(0), // springs in a row that set almost nothing
    // Day each tree was planted. Negative days predate the painting.
    planted: Array.from({ length: COUNT }, (_, i) => -Math.round((18 + 22 * random('age/' + i)) * YEAR)),
    stump: Array(COUNT).fill(0), // 1 between felling and replanting
    mown: Array(ROWS + 1).fill(-999), // day each strip of grass was last cut
    felled: 0,
    chill: 1, // hard and mild springs come in runs
    round: null, // the orchardist's work this afternoon or night
    morning: null, // and the walk before noon
    night: null, // the latest frost night and its smoke
    fire: null // the latest brush fire
  }),

  plan({ time, day, state, random, after }) {
    const doy = doyOf(day)
    if (doy === BLOOM) after('blossom', 0)
    if (doy === SET) after('set', 0)
    if (doy === LEAVES_DOWN) after('windfall', 0)
    if (doy === VERDICT) after('verdict', 0)

    const row = Math.floor(random('row') * ROWS), other = (row + 1 + Math.floor(random('other') * (ROWS - 1))) % ROWS
    // Walks that change nothing need no event. They are laid out at noon for the day ahead.
    const walk = (kind, hour, stops, step) => ({ start: time + h(hour), kind, stops, step })
    state.morning = walk('look', 18.4 + 0.6 * random('early'), potOrder([row, row]).slice(0, DEEP), 0.42)

    if (between(doy, BLOOM + 3, LAST_FROST)) {
      if (random('frost') < 0.5) {
        // Fuel for two rows. The rows with most left to lose are lit first.
        const worth = Array.from({ length: ROWS }, (_, r) => {
          let sum = random('choice/' + r) * 7
          for (let d = 0; d < DEEP; d++) sum += state.bloom[d * ROWS + r]
          return [sum, r]
        }).sort((a, b) => b[0] - a[0])
        const from = -0.1 + 0.9 * random('wind'), turns = random('turns') < 0.35
        after('frost', h(7.4 + 0.6 * random('start')), {
          rows: [worth[0][1], worth[1][1]].sort((a, b) => a - b), step: 0.23,
          from, to: turns ? from + 1.7 : from + 0.25, turn: 4 + 2 * random('turn'),
          speed: 4 + 5 * random('speed'), cold: Math.min(0.5, state.chill ** 1.6 * (0.05 + 0.19 * random('cold'))), hours: 10
        }, h(10))
      } else state.round = walk('tend', 6.8 + random('start'), potOrder([row, other].sort()), 0.27)
    } else if (between(doy, LAST_FROST, PICKING)) {
      // One strip of grass between the rows each day it is dry enough.
      if (random('dry') < 0.6) {
        const aisle = state.mown.indexOf(Math.min(...state.mown))
        after('mow', h(2 + random('start')), { aisle })
      } else state.round = walk('look', 6.5 + random('start'), potOrder([row, other].sort()), 0.27)
    } else if (between(doy, PICKING, LEAVES_DOWN)) {
      // Only trees that bear are given a ladder.
      const bearing = state.fruit.flatMap((f, i) => (f > 0.2 ? [i] : []))
      if (bearing.length) {
        const first = bearing.reduce((a, b) => ((b % ROWS) * 10 + b / ROWS < (a % ROWS) * 10 + a / ROWS ? b : a))
        after('picking', h(2.2 + random('start')), { tree: first })
      } else state.round = walk('look', 6 + random('start'), potOrder([row, other].sort()), 0.27)
    } else if (between(doy, PLANTING, BLOOM) && state.stump.includes(1)) {
      after('planting', h(2.5 + random('start')), { tree: state.stump.indexOf(1) })
    } else {
      const doomed = state.fails.findIndex((f, i) => f >= patience(i))
      if (doomed >= 0 && (doy > VERDICT || doy < PLANTING)) after('felling', h(1.5 + random('start')), { tree: doomed })
      else {
        // Winter pruning. The brush is burned at the last tree.
        const stops = Array.from({ length: 6 }, (_, n) => row + ROWS * ((Math.floor(random('at') * DEEP) + n) % DEEP))
        state.round = walk('prune', 2 + random('start'), stops, 0.9)
        if ((doy > VERDICT || doy < PLANTING) && random('burn') < 0.6) after('brush', h(7.2), { tree: stops[5] })
      }
    }
  },

  rules: {
    blossom: {
      start({ state, day, random }) {
        state.chill = 0.6 * state.chill + 0.4 * (0.05 + 1.9 * random('spring'))
        state.bloom = state.planted.map((p, i) => (state.stump[i] ? 0 : promise(p, day)))
      }
    },
    frost: {
      start({ state, event }) {
        state.night = { start: event.start, ...event.data }
        state.round = { start: event.start, kind: 'light', stops: potOrder(event.data.rows), step: event.data.step }
      },
      // At first light, whatever the smoke did not cover has browned.
      end({ state }) {
        const cover = coverage(state.night)
        state.bloom = state.bloom.map((b, i) => Math.round(b * (1 - browned(state.night.cold, i, cover[i])) * 1000) / 1000)
      }
    },
    // Fruit can only come from blossom that lived.
    set: { start({ state }) { state.fruit = state.bloom.map(b => (b < 0.12 ? 0 : b)) } },
    windfall: { start({ state }) { state.fruit = state.fruit.map(() => 0) } },
    mow: {
      start({ state, event, after }) {
        const stops = Array.from({ length: DEEP }, (_, d) => 200 + event.data.aisle * 10 + d)
        const round = { start: event.start, kind: 'mow', stops, step: 0.62, aisle: event.data.aisle }
        state.round = round
        after('swath', h(reach(round, DEEP - 1)), event.data)
      }
    },
    swath: { start({ state, event, day }) { state.mown[event.data.aisle] = day } },
    picking: {
      start({ state, event, after }) {
        const t = event.data.tree, stops = [t, t + 100, t, t + 100, t, t + 100, t, t + 100]
        const round = { start: event.start, kind: 'pick', stops, step: 0.85, tree: t, had: state.fruit[t] }
        state.round = round
        after('picked', h(roundHours(round)), { tree: t })
      }
    },
    picked: { start({ state, event }) { state.fruit[event.data.tree] = 0 } },
    verdict: {
      start({ state, day }) {
        state.fails = state.fails.map((f, i) => (!state.stump[i] && state.bloom[i] < 0.22 * promise(state.planted[i], day) ? f + 1 : 0))
      }
    },
    felling: {
      start({ state, event, after }) {
        const t = event.data.tree
        const round = { start: event.start, kind: 'fell', stops: [t, t, t], step: 1.1, tree: t }
        state.round = round
        after('fell', h(reach(round, 2)), { tree: t })
      }
    },
    fell: {
      start({ state, event, after }) {
        const t = event.data.tree
        state.fails[t] = 0
        state.stump[t] = 1
        state.fruit[t] = 0
        state.felled++
        after('brush', h(1.2), { tree: t })
      }
    },
    planting: {
      start({ state, event, after }) {
        const t = event.data.tree
        const round = { start: event.start, kind: 'plant', stops: [t, t + 100, t], step: 1, tree: t }
        state.round = round
        after('plant', h(reach(round, 2)), { tree: t })
      }
    },
    plant: {
      start({ state, event, day }) {
        state.stump[event.data.tree] = 0
        state.planted[event.data.tree] = day
      }
    },
    brush: {
      start({ state, event, random }) {
        const t = event.data.tree, from = 0.1 + 0.8 * random('wind')
        state.fire = {
          start: event.start, x: (potX(t) + treeX(t)) / 2, z: potZ(t) + 1.6, hours: 5 + 2 * random('hours'),
          from, to: from + 0.3, turn: 3, speed: 3 + 4 * random('speed')
        }
      }
    }
  },

  signals({ time, day, dayProgress, state, drift, phase }) {
    const since = thing => (thing && time >= thing.start ? (time - thing.start) / HOUR : null)
    const hour = (12 + dayProgress * 24) % 24
    const doy = doyOf(day) + dayProgress
    // Longer days in June, short ones in December.
    const season = -Math.cos(2 * Math.PI * (doy + 10) / YEAR)
    const height = -Math.cos(2 * Math.PI * hour / 24) + 0.28 * season
    return {
      doy, hour, sun: height,
      daylight: Math.max(0, Math.min(1, 0.5 + 1.7 * height)),
      sinceNight: since(state.night), sinceRound: since(state.round), sinceMorning: since(state.morning), sinceFire: since(state.fire),
      mist: drift('mist', 5 * HOUR), breeze: drift('breeze', 3 * HOUR),
      cloud: drift('cloud', 7 * HOUR), snowfall: drift('snow/' + Math.floor((day + START - 200) / YEAR), 9 * 24 * HOUR),
      flutter: phase(HOUR)
    }
  }
}
