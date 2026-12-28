import { HOUR, DAY } from '../../engine/living-timeline.js'
import { FIELDS, HOUSES, LEVELS, hash, route } from './land.js'
import { YEAR, almanac, smooth, clamp, crop, chore, snowAt } from './season.js'

// One real day is one 365-day year. The epoch is local midnight.
export const MOON = YEAR / 12
const RECKONING = 335 // early December, after the harvest is in

const noonAfter = (dayProgress, days) => days * DAY + 12 * HOUR - Math.round(dayProgress * DAY)

export default {
  maxSteps: 2_000_000,

  initial({ random }) {
    return {
      // Everyone starts at a different point in a working life. These are the years each has left.
      houses: HOUSES.map((_, i) => ({ lit: true, since: 0, left: [31, 4, 27, 36, 12, 30][i] + Math.floor(3 * random('left/' + i)) })),
      // Day each field was last given up or taken back, and whether stumps remain.
      fields: FIELDS.map(() => ({ kept: true, since: 0, stumps: 0 })),
      // Bypass ditches cut round a gap, by the field they go round.
      ditches: {},
      // A bank that has burst and is not yet rebuilt, and every stretch rebuilt in stone since.
      breach: null,
      walls: {}
    }
  },

  // Once a year the hamlet settles who stays, and the coming year's storms are fixed.
  plan({ day, state, random, after }) {
    if (day === 0) after('storm', 26 * DAY + 16 * HOUR, null, 13 * HOUR)
    if (almanac(day) !== RECKONING) return
    let lit = state.houses.filter(h => h.lit).length
    state.houses.forEach((house, i) => {
      const years = (day - house.since) / YEAR
      if (house.lit) {
        house.left--
        if (house.left <= 0 && lit > 3) { lit--; after('departure', 12 * HOUR, { house: i }) }
      } else if (years > 9 && random('newcomer/' + i) < 0.12) {
        lit++
        after('arrival', 60 * DAY + 12 * HOUR, { house: i, stay: 14 + Math.floor(22 * random('stay/' + i)) })
      }
    })
    for (const [i, from, span] of [[0, 158, 40], [1, 232, 22], [2, 256, 30]]) {
      if (random('storms/' + i) > [0.8, 0.9, 0.6][i]) continue
      const date = from + Math.floor(span * random('storm day/' + i))
      after('storm', (date - RECKONING + YEAR) * DAY + Math.floor((15 + 3 * random('storm hour/' + i)) * HOUR), null, 13 * HOUR)
    }
  },

  rules: {
    // The water-keeper's nightly walk from the top gate to the bottom one.
    round: { at: 19 * HOUR, duration: 7 * HOUR },

    departure: {
      start({ state, event, day, random, after }) {
        const h = event.data.house
        state.houses[h] = { lit: false, since: day, left: 0 }
        for (const f of FIELDS) if (f.owner === h && f.k > 0) {
          after('letGo', (1 + Math.floor(random('go/' + f.id) * 420)) * DAY, { field: f.id })
        }
      }
    },
    letGo: {
      start({ state, event, day, after }) {
        const id = event.data.field
        if (state.houses[FIELDS[id].owner].lit || !state.fields[id].kept) return
        state.fields[id] = { kept: false, since: day, stumps: 0 }
        after('cutDitch', 45 * DAY, { field: id })
      }
    },
    // The neighbours below would go dry, so a channel is dug round the gap. It stays.
    cutDitch: {
      start({ state, event, day }) {
        const id = event.data.field
        if (!state.fields[id].kept && !(id in state.ditches)) state.ditches[id] = day
      }
    },
    arrival: {
      start({ state, event, day, random, after }) {
        const { house: h, stay } = event.data
        state.houses[h] = { lit: true, since: day, left: stay }
        for (const f of FIELDS) if (f.owner === h && !state.fields[f.id].kept) {
          after('takeBack', Math.floor(20 + random('back/' + f.id) * 900) * DAY, { field: f.id })
        }
      }
    },
    takeBack: {
      start({ state, event, day }) {
        const id = event.data.field, old = state.fields[id]
        if (!state.houses[FIELDS[id].owner].lit || old.kept) return
        state.fields[id] = { kept: true, since: day, stumps: day - old.since > 4 * YEAR ? 1 : 0 }
        delete state.ditches[id]
      }
    },

    // A storm keeps the keeper indoors, and a rain-heavy bank may give way.
    storm: { start({ after }) { after('burst', 5 * HOUR) } },
    burst: {
      start({ state, random, day, dayProgress, after }) {
        const near = FIELDS.filter(f => f.k > 1 && f.k < 8 && f.mid > -0.25 && state.fields[f.id].kept)
        if (state.breach || !near.length || random('holds') < 0.5) return
        const id = near[Math.floor(random('which') * near.length)].id
        state.breach = { field: id, since: day }
        after('rebuilt', noonAfter(dayProgress, 9 + Math.floor(8 * random('days'))), { field: id })
      }
    },
    rebuilt: {
      start({ state, event, day }) {
        state.breach = null
        state.walls[event.data.field] = day
      }
    }
  },

  signals({ day, dayProgress, state, active, drift }) {
    const today = almanac(day), date = today + dayProgress, hour = dayProgress * 24
    const storm = active.find(e => e.type === 'storm')
    const gale = storm ? smooth(0, 0.18, storm.progress) * (1 - smooth(0.8, 1, storm.progress)) : 0
    const wet = date > 155 && date < 200 ? 0.10 : 0
    const front = drift('front', 30 * HOUR) + wet
    const cloud = Math.max(gale, smooth(0.62, 0.78, front))
    const rain = Math.max(gale, smooth(0.72, 0.92, front))
    const snow = snowAt(day + dayProgress)

    // Levels passed so far tonight, counted from the top. Null when nobody is out.
    const round = storm ? null : active.find(e => e.type === 'round')
    const walk = round ? round.progress * (LEVELS - 1) : null
    const gates = route(state.fields)
    const lost = state.breach ? state.breach.field : -1
    // Through the evening each field soaks away, the high ones first, so the low ones hold the dusk.
    const soak = f => { const ebb = 16.6 + 2.2 * (1 - f.k / LEVELS) + 0.3 * f.mid; return hour < 12 ? 0 : 1 - smooth(ebb, ebb + 1.4, hour) }
    const water = FIELDS.map(f => {
      const mine = state.fields[f.id]
      // Nobody opens the gate of a given-up field again. Its last water goes that afternoon.
      if (!mine.kept) return mine.since === day ? 1 - smooth(12, 13.4, hour) : 0
      if (f.k === 0) return 1
      // A burst bank empties its field, and the ones it feeds get nothing.
      if (f.id === lost || f.feed === lost) return storm && storm.progress < 0.5 ? 1 - smooth(5 / 13, 0.48, storm.progress) : 0
      if (crop(f, date).drained) return 0
      // Rain fills the fields without the keeper, before any bank gives way.
      if (storm) return Math.max(soak(f), smooth(0.1, 0.36, storm.progress))
      // The gate on the level above lets water down into this one.
      const above = Math.min(LEVELS - 1, f.k + 1)
      const from = LEVELS - 1 - above + 0.05 + 0.4 * Math.abs(f.mid - gates[above])
      if (walk !== null) return Math.max(soak(f), smooth(from, from + 0.32, walk))
      if (hour < 12) return 1
      // Behind a bank mended at noon the water comes back over the next hour or so.
      return soak(f) * (state.walls[f.id] === day || state.walls[f.feed] === day ? smooth(12, 13.4, hour) : 1)
    })

    // Daylight work, one field a day. A burst bank comes before everything else.
    const job = lost >= 0 ? { task: 'wall', field: lost } : chore(today)
    if (!state.fields[job.field].kept) {
      const next = FIELDS.find(f => f.id > job.field && state.fields[f.id].kept) ?? FIELDS.find(f => f.k > 0 && state.fields[f.id].kept)
      job.task = 'mend'; job.field = next.id
    }
    const work = hour > 6.5 && hour < 17.5 && !storm && rain < 0.7 ? { ...job, done: clamp((hour - 7) / 10) } : null

    // Egrets feed in open water by day and shift whenever people come near.
    let birds = null
    if (hour > 6 && hour < 17.6 && gale < 0.1 && snow < 0.4) {
      const beat = (hour - 6) / 1.45, n = Math.floor(beat)
      const perch = i => {
        const wet = FIELDS.filter(f => f.k > 0 && f.k < 7 && state.fields[f.id].kept && f.id !== job.field && f.id !== lost && f.feed !== lost && !crop(f, date).drained && crop(f, date).rice < 0.45)
        return wet.length ? wet[Math.floor(hash('egret', day, i) * wet.length)].id : 0
      }
      birds = { from: perch(n - 1), to: perch(n), flight: clamp((beat - n) / 0.42), n: day * 8 + n }
    }
    return {
      date, hour, walk, gates, water, work, birds, cloud, rain, gale, snow,
      moon: (date / MOON) % 1, // 0 new, 0.5 full
      dark: 1 - smooth(4.6, 6.4, hour) + smooth(17.4, 19, hour)
    }
  }
}
