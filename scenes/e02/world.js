import { DAY, HOUR, MINUTE } from '../../engine/living-timeline.js'
import { PARTS, HOUSE, PLOTS } from './ship.js'
import { moonAge, moonHour, springs, tide, lowWater, workable } from './sky.js'

// Where each load of the present hull is: s ship, l sledge, b sand, k stack at the hill foot, h hill.
const put = (state, i, where) => { state.where = state.where.slice(0, i) + where + state.where.slice(i + 1) }
const reached = (from, progress) => Math.round((from + (1 - from) * progress) * 1000) / 1000

function build(state, part) {
  const { kind, a, b } = PARTS[part], { houses, hull } = state
  if (kind === 'gallery') return houses.push({ hull, kind, n: 1 })
  if (kind === 'spar' && a === 1 && b === 1 && !houses.some(h => h.kind === 'beacon')) return houses.push({ hull, kind: 'beacon', n: 1 })
  const homes = houses.filter(h => h.kind === 'plank' || h.kind === 'boat')
  let house = homes.find(h => h.n < HOUSE)
  if (!house && homes.length < PLOTS) houses.push(house = { hull, kind: 'plank', n: 0 })
  // With every plot taken, new timber raises the oldest low house by a storey, then goes to repairs.
  house ??= homes.find(h => h.n < 2 * HOUSE)
  if (!house) return state.repairs++
  if (kind === 'boat' && house.n < HOUSE) house.kind = 'boat'
  house.n++
}

export default {
  maxSteps: 1e6,
  initial: {
    hull: 0, where: 's'.repeat(PARTS.length), sledgeFrom: 0, sand: [], stack: [], houses: [], repairs: 0,
    tracks: [], keels: [], bareSince: null, dark: false, clearedAt: 0
  },
  plan({ time, day, state, random, after }) {
    const low = lowWater(time + DAY), work = workable(low)
    if (work) {
      const from = Math.round(low - time - 2.9 * HOUR)
      after('lowwater', from, null, 5.8 * HOUR)
      const loads = 1 + Math.floor(random('loads') * 2.5)
      for (let i = 0; i < loads; i++) after('haul', Math.round(from + (0.6 + i * 1.7 + random('late' + i) * 0.3) * HOUR), { day }, 34 * MINUTE)
      if (day > 3 && random('cutter') < 0.3) after('cutter', Math.round(from + (0.85 + random('cutter/at') * 2.6) * HOUR), null, 24 * MINUTE)
    }
    if (!work && state.stack.length) after('build', 16 * HOUR, null, 5 * HOUR)
    // Cocklers have every other good low water, by lantern after dark. While there is water in the bay a
    // skiff works across it, so the flats are never left empty for long.
    for (const h of [5, 11, 17, 23]) {
      const ebb = lowWater(time + h * HOUR) - time
      if (ebb > (h - 3) * HOUR && ebb <= (h + 3) * HOUR && tide(time + ebb) < 0.2 && !workable(time + ebb)) after('cockle', Math.round(ebb - 1.9 * HOUR), null, 3.8 * HOUR)
    }
    for (let i = 0; i < 24; i++) {
      const at = Math.round((i + random('skiff' + i) * 0.1) * HOUR)
      if (tide(time + at) > 0.2 && tide(time + at + 50 * MINUTE) > 0.2) after('skiff', at, { way: random('way' + i) < 0.5 ? -1 : 1 }, 50 * MINUTE)
    }
    // A stripped hull lies bare for a fortnight or so. Then a gale on a big tide brings another.
    if (state.bareSince !== null && day - state.bareSince >= 14 && springs(time) > 0.9) after('gale', 10 * HOUR, null, 14 * HOUR)
  },
  rules: {
    lowwater: { end({ state }) { state.tracks = [] } },
    cockle: {}, skiff: {},
    haul: {
      when: ({ state }) => !state.dark && !state.where.includes('l') && (state.where.includes('s') || state.sand.length > 0),
      start({ state, event }) {
        // A load dropped on the sand waits for the next run of big tides, and is fetched before anything new.
        const left = state.sand.findIndex(x => event.data.day - x.day > 9)
        const load = left >= 0 ? state.sand.splice(left, 1)[0] : { part: state.where.indexOf('s'), at: 0 }
        if (load.part < 0) return
        put(state, load.part, 'l')
        state.sledgeFrom = load.at
        state.tracks.push([load.at, 1])
      },
      end({ state }) {
        const part = state.where.indexOf('l')
        if (part < 0) return
        put(state, part, 'k')
        state.stack.push(part)
      }
    },
    cutter: {
      start({ state, active }) {
        state.dark = true
        const part = state.where.indexOf('l'), sledge = active.find(e => e.type === 'haul')
        if (part < 0 || !sledge) return
        const at = reached(state.sledgeFrom, sledge.progress)
        put(state, part, 'b')
        state.sand.push({ part, at, day: sledge.data.day })
        state.tracks[state.tracks.length - 1][1] = at
      },
      end({ state, time }) { state.dark = false; state.clearedAt = time }
    },
    build: {
      end({ state, day, random }) {
        for (let n = 2 + Math.floor(random('hands') * 3); n > 0 && state.stack.length; n--) {
          const part = state.stack.shift()
          put(state, part, 'h')
          build(state, part)
        }
        if (state.bareSince === null && /^h+$/.test(state.where)) state.bareSince = day
      }
    },
    gale: {
      start({ state }) {
        state.keels = [...state.keels, state.hull].slice(-3)
        state.hull++
        state.where = 's'.repeat(PARTS.length)
        state.bareSince = null
      }
    }
  },
  signals({ time, dayProgress, drift, active }) {
    const noon = Math.cos(2 * Math.PI * (dayProgress - 0.5)), gale = active.find(e => e.type === 'gale')
    const storm = gale ? Math.min(1, gale.progress * 6, (1 - gale.progress) * 4) : 0
    return {
      tide: Math.min(1, tide(time) + 0.15 * storm), springs: springs(time), storm,
      moon: { age: moonAge(time), hour: moonHour(time) },
      day: Math.min(1, Math.max(0, (noon - 0.72) / 0.22)),
      wind: 0.25 + 1.1 * drift('wind', 9 * HOUR) + storm,
      cover: 0.35 + 0.3 * drift('cloud', 7 * HOUR) + 0.4 * storm
    }
  }
}
