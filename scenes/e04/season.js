// The hamlet's year, as pure arithmetic on the almanac day (0 = new year, 365 days).
import { FIELDS, hash } from './land.js'

export const YEAR = 365
export const OFFSET = 230 // the almanac day on which this history begins
export const almanac = day => (day + OFFSET) % YEAR
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

// One field a day, from the warm bottom of the stair to the cold top.
const rank = f => f.id - 1
export const harrowDay = f => 84 + rank(f)
export const plantDay = f => 126 + rank(f)
export const reapDay = f => 255 + rank(f)

// What stands in a field at a moment. The nearest pool is the reserve: never drained, never planted.
export function crop(f, date) {
  if (f.k === 0) return { rice: 0, gold: 0, racks: 0, drained: false }
  const from = plantDay(f) + 0.7, to = reapDay(f) + 0.7, grown = date - from
  const rice = grown >= 0 && date < to ? 0.12 + 0.88 * smooth(0, 78, grown) : 0
  return {
    rice, gold: rice ? smooth(222, 252, date) : 0,
    racks: date >= to && date < to + 22 ? 1 - smooth(18, 22, date - to) : 0,
    drained: date > reapDay(f) - 11 && date < reapDay(f) + 4
  }
}

// The daylight job for a day of the year: which field, and what is being done to it.
export function chore(day) {
  for (const [task, first] of [['harrow', 84], ['plant', 126], ['reap', 255]]) {
    const i = day - first
    if (i >= 0 && i < FIELDS.length - 1) return { task, field: i + 1 }
  }
  // Weeding and bank mending wander over the stair instead of marching down it.
  return { task: day > 166 && day < 255 ? 'weed' : 'mend', field: 1 + (day * 17) % (FIELDS.length - 1) }
}

// Snow on the ground at an absolute day (fractions allowed). Each winter comes a little early or late.
export function snowAt(day) {
  const date = almanac(day), winter = Math.floor((day + OFFSET) / YEAR) + (date < 180 ? 0 : 1), late = 14 * hash('late', winter) - 7
  const d = date < 110 ? date + YEAR : date
  return smooth(352 + late, 366 + late, d) * (1 - smooth(415 + late, 429 + late, d))
}
