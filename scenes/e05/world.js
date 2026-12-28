import { DAY, HOUR } from '../../engine/living-timeline.js'
import { moonAt, sunAt } from './geometry.js'

const MINUTE = HOUR / 60
const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// How much cloud lies over the square, 0 to 1. `clouds` is one day's [from, to] in hours.
export const coverAt = (clouds, hour) => clouds ? ramp(clouds[0] - .15, clouds[0] + .15, hour) * (1 - ramp(clouds[1] - .15, clouds[1] + .15, hour)) : 0

// Everything the painter needs that follows directly from time and history.
export function look(time, state) {
  const sun = sunAt(time), moon = moonAt(time)
  const cover = coverAt(state.today, sun.hour)
  const minutes = state.struckAt === null ? -1e9 : (time - state.struckAt) / MINUTE
  const eve = state.stormDay === state.day ? sun.hour : -1
  // One flash throws the whole tower across the square. The next throws what is left of it.
  const flash = eve >= 20.94 && eve < 21 ? 1 - ramp(20.965, 20.995, eve) : minutes >= 2 && minutes < 6 ? 1 - ramp(3.5, 6, minutes) : 0
  return {
    sun, moon, cover, flash,
    rain: eve < 0 ? 0 : ramp(20.3, 20.6, eve) * (1 - ramp(22, 22.5, eve)),
    treeYears: state.plantedAt === null ? 0 : (time - state.plantedAt) / (365.25 * DAY),
    sinceBell: time % HOUR / MINUTE
  }
}

// History of the square. The renderer reads this and never decides any of it.
export default {
  maxSteps: 2_000_000,
  initial: ({ random }) => ({
    day: 0,
    stormDay: 610 + Math.floor(random('storm-day') * 25),   // second summer
    today: null, yesterday: null,                            // cloud over the square, [from, to] in hours
    spire: true, struckAt: null, rubble: false, plantedAt: null
  }),
  rules: {
    weather: {
      at: 0,
      start({ state, random, day }) {
        state.day = day
        state.yesterday = state.today
        const roll = random('sky/' + day), from = 8 + 8 * random('from/' + day)
        state.today = roll < .10 ? [0, 24] : roll < .34 ? [from, from + 1.6 + 2.2 * random('for/' + day)] : null
        if (day === state.stormDay) state.today = [17.5, 24]
        if (day === state.stormDay + 1) state.today = null
      }
    },
    lightning: {
      at: 21 * HOUR,
      when: ({ state, day }) => state.spire && day === state.stormDay,
      start({ state, time, after }) {
        state.spire = false
        state.struckAt = time
        state.rubble = true
        after('planting', 96 * DAY + 13 * HOUR)
      }
    },
    planting: {
      start({ state, time }) { state.rubble = false; state.plantedAt = time }
    }
  },
  signals: ({ time, state }) => look(time, state)
}
