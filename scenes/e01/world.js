import { HOUR, MINUTE } from '../../engine/living-timeline.js'

// Persistent facts only: when the wall was painted, what stood where, and for how long.
// The renderer derives every faded shape from these dates.
export const COATS = ['cobalt', 'ochre', 'viridian', 'oxide']
export const LOFT_SLOTS = 3

const between = (random, key, low, high) => low + Math.floor(random(key) * (high - low + 1))
const rainfall = drift => 2 * drift('weather/rain', 3 * HOUR) - 1
export const isWet = drift => rainfall(drift) > 0.25

function closeSpan(state, kind, slot, since, until) {
  state.spans.push({ kind, slot, from: Math.max(since, state.coat.day), to: until })
}

// The keeper only lets the birds out in dry weather, and never over a crew at work.
const CREWS = ['tankDown', 'tankUp', 'repaint', 'loftMove']
const flight = (at, minutes) => ({
  at,
  duration: minutes * MINUTE,
  when: ({ drift, active }) => !isWet(drift) && !active.some(e => CREWS.includes(e.type))
})

export default {
  maxSteps: 250000,
  initial: ({ random }) => ({
    coat: { color: 0, day: -230, loftSlot: 0 },
    under: 1,
    painting: null,
    tank: { up: true, since: -900 },
    loft: { slot: 0, since: -400, to: null },
    spans: [],
    next: {
      loft: between(random, 'first/loft', 14, 24),
      tank: between(random, 'first/tank', 52, 58),
      paint: null
    }
  }),
  plan({ day, state, after }) {
    if (day === state.next.tank) after(state.tank.up ? 'tankDown' : 'tankUp', 7 * HOUR, null, 10 * HOUR)
    if (day === state.next.paint) after('repaint', 7 * HOUR, null, 58 * HOUR)
    // Nobody rolls the loft while the tank crew or the painters have the roof.
    if (day === state.next.loft) {
      const busy = state.painting !== null || [state.next.tank, state.next.paint].some(d => d !== null && d >= day - 3 && d <= day + 3)
      if (busy) state.next.loft = day + 5
      else after('loftMove', 12 * HOUR, null, 5 * HOUR)
    }
  },
  rules: {
    flockEarly: flight(7 * HOUR + 20 * MINUTE, 75),
    flock: flight(10 * HOUR + 5 * MINUTE, 50),
    flockNoon: flight(13 * HOUR, 65),
    flockLate: flight(14 * HOUR + 35 * MINUTE, 95),
    tankDown: {
      end({ state, day, random }) {
        closeSpan(state, 'tank', 0, state.tank.since, day)
        state.tank = { up: false, since: day }
        state.next.tank = day + between(random, 'tank/away/' + day, 90, 170)
      }
    },
    tankUp: {
      end({ state, day, random }) {
        state.tank = { up: true, since: day }
        state.next.tank = day + between(random, 'tank/stay/' + day, 92, 120)
        // A new tank leaks and the owner sends for the painters.
        state.next.paint = day + between(random, 'paint/' + day, 4, 9)
      }
    },
    loftMove: {
      start({ state, day, random }) {
        const step = 1 + Math.floor(random('loft/to/' + day) * (LOFT_SLOTS - 1))
        state.loft.to = day < 60 ? 1 : (state.loft.slot + step) % LOFT_SLOTS
      },
      end({ state, day, random }) {
        closeSpan(state, 'loft', state.loft.slot, state.loft.since, day)
        state.loft = { slot: state.loft.to, since: day, to: null }
        state.next.loft = day + between(random, 'loft/stay/' + day, 60, 110)
      }
    },
    repaint: {
      start({ state }) { state.painting = (state.coat.color + 1) % COATS.length },
      end({ state, day }) {
        state.under = state.coat.color
        state.coat = { color: state.painting, day, loftSlot: state.loft.slot }
        state.painting = null
        state.spans = []
        state.next.paint = null
      }
    }
  },
  signals({ drift }) {
    return { wet: Math.max(0, Math.min(1, (rainfall(drift) - 0.25) / 0.2)) }
  }
}
