// Moon and tide for Tarry Sands. Pure functions of world time, shared by history and drawing.
import { DAY, HOUR } from '../../engine/living-timeline.js'

export const EPOCH = Date.parse('2026-12-20T00:00:00Z')
const SYNODIC = 29.53
// Chosen so a full moon stands over the sands at midnight on world day 197.2.
const AGE0 = 0.822
const frac = x => x - Math.floor(x)

/** 0 is new, 0.5 is full. */
export const moonAge = t => frac((t - EPOCH) / DAY / SYNODIC + AGE0)
/** Turns from the moon's highest point, -0.5 to 0.5. The world day begins at midnight. */
export const moonHour = t => frac((t - EPOCH) / DAY - moonAge(t)) - 0.5
/** 1 at full and new moon, 0 at the quarters. */
export const springs = t => 0.5 + 0.5 * Math.cos(4 * Math.PI * moonAge(t))
/** 0 is the lowest water of the largest tide, 1 the highest. High water follows the moon by six hours. */
export const tide = t => 0.5 - (0.24 + 0.26 * springs(t)) * Math.cos(4 * Math.PI * moonHour(t))

/** The low water nearest a given instant. */
export function lowWater(near) {
  let best = near
  for (let m = -7 * 60; m <= 7 * 60; m += 5) {
    const t = near + m * 60000
    if (tide(t) < tide(best)) best = t
  }
  return best
}
export const workable = low => tide(low) < 0.105 && Math.abs(low - EPOCH - Math.round((low - EPOCH) / DAY) * DAY) < 3.4 * HOUR
