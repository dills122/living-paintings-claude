// Hob's Ring. One world day is one real hour at 24x, and one chamber of the kiln.
import { DAY, HOUR, MINUTE } from '../../engine/living-timeline.js'

export const DOORS = 12
export const BANDS = 24          // bands in one arch, so one arch is one real day
export const ARCHES = 48
export const LAG = 7             // days between burning a chamber and laying its bricks
export const RED = 0, BLACK = 1, PALE = 2

const chamberOf = day => ((day % DOORS) + DOORS) % DOORS

// A gale swells and dies over a fifth of its length at each end.
const swell = p => Math.min(1, 5 * p, 5 * (1 - p))
const swellSoFar = p => p < 0.2 ? 2.5 * p * p : p < 0.8 ? p - 0.1 : 0.8 - 2.5 * (1 - p) * (1 - p)
const seconds = ms => ms / 24000 // seconds as a viewer feels them

export default {
  // The kiln was already burning at the epoch, so the first bands come from older chambers.
  // `blown` is all the wind gales have delivered so far. Smoke drifts by it and never jumps.
  initial: { kiln: Array(DOORS).fill(RED), laid: 0, black: [], pale: [], gales: 0, blown: 0 },
  rules: {
    // Midnight: the fire stands at this day's door. In a gale it burns too hot.
    burn: {
      at: 0,
      start({ state, day, active }) {
        state.kiln[chamberOf(day)] = active.some(event => event.type === 'gale') ? BLACK : RED
      }
    },
    // A long gale blows for about a week and overburns every chamber it catches.
    gale: {
      at: [1 * HOUR, 5 * HOUR],
      duration: [132 * HOUR, 192 * HOUR],
      chance: 1 / 16,
      cooldown: 26 * DAY,
      start({ state, day }) {
        state.kiln[chamberOf(day)] = BLACK
        state.gales++
      },
      end({ state, event }) { state.blown += 0.8 * seconds(event.end - event.start) }
    },
    // A wet setting comes out underfired and pale.
    wet: {
      at: 6 * HOUR,
      chance: 1 / 20,
      start({ state, day }) {
        if (state.kiln[chamberOf(day)] === RED) state.kiln[chamberOf(day)] = PALE
      }
    },
    // Late morning: the chamber burned seven days ago is emptied and laid as one band.
    lay: {
      at: 10 * HOUR,
      start({ state, day }) {
        if (state.laid >= ARCHES * BANDS) return
        const quality = state.kiln[chamberOf(day - LAG)]
        if (quality === BLACK) state.black.push(state.laid)
        if (quality === PALE) state.pale.push(state.laid)
        state.laid++
      }
    }
  },
  signals({ time, day, dayProgress, state, active, phase, drift }) {
    const gale = active.find(event => event.type === 'gale')
    const feed = phase(8 * MINUTE) // a stoker drops coal every eight world minutes, twenty real seconds
    return {
      hour: (day + dayProgress) % DOORS,
      gale: gale ? swell(gale.progress) : 0,
      blown: state.blown + (gale ? swellSoFar(gale.progress) * seconds(gale.end - gale.start) : 0),
      breeze: drift('wind', 9 * HOUR),
      sun: Math.max(0, Math.cos(2 * Math.PI * (dayProgress - 0.5)) - 0.5) * 2, // short winter day
      feed,
      load: Math.floor(time / (8 * MINUTE)),
      flare: feed < 0.05 ? feed / 0.05 : Math.exp(-(feed - 0.05) * 4.2)
    }
  }
}
