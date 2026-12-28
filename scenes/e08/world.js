import { HOUR } from '../../engine/living-timeline.js'

// Fifteen slices of moon, fifteen houses, thirty nights to a moon.
// Slice i always belongs to house i, counted from the left in both places.
export const HOUSES = 15
export const MOON = 30 // nights
const MAX_HOLDERS = 4
const TENANCY = 40 // moons before a house changes its temper

// The porter waits at tonight's door from ERRAND for LONG hours, then walks the rim.
export const ERRAND = 12
export const LONG = 10

// The first fifteen nights give slices out, the next fifteen collect them.
export const errand = day => {
  const night = day % MOON
  return { house: night % HOUSES, giving: night < HOUSES }
}

export default {
  maxSteps: 400_000,
  initial: () => ({
    // Where each slice is now: 'sky', 'air' or 'house'.
    slices: Array(HOUSES).fill('sky'),
    // Moons in a row that a house has refused to hand its slice back.
    held: Array(HOUSES).fill(0),
    // How far moonlight kept past its due night has bleached each house, 0 to 1.
    pale: Array(HOUSES).fill(0),
    // Tonight's errand: give, take, refuse or pass, and how bleached the house was before it.
    tonight: { kind: 'pass', house: 0, was: 0 }
  }),
  rules: {
    handover: {
      at: ERRAND * HOUR,
      duration: LONG * HOUR,
      data: ({ day }) => errand(day),
      start({ day, state, random, event }) {
        const { house, giving } = event.data
        const { slices, held, pale } = state
        const was = pale[house]
        let kind = 'pass' // a house that never gave its slice back has nothing to receive
        if (giving) {
          if (slices[house] === 'sky') {
            kind = 'give'
            slices[house] = 'air'
          }
        } else {
          const moon = Math.floor(day / MOON)
          const stagger = house * 11 // tempers do not all change together
          const stubborn = random('temper/' + house + '/' + Math.floor((moon + stagger) / TENANCY)) < 0.27
          const others = held.filter((moons, i) => moons > 0 && i !== house).length
          const chance = held[house]
            ? (stubborn ? 0.82 : 0.4)
            : others < MAX_HOLDERS ? (stubborn ? 0.24 : 0.012) : 0
          if (random('door/' + day) < chance) {
            kind = 'refuse'
            held[house] += 1
            pale[house] += (1 - pale[house]) * 0.3
          } else {
            kind = 'take'
            held[house] = 0
            pale[house] *= 0.93 // weather slowly darkens a wall again
            slices[house] = 'air'
          }
        }
        state.tonight = { kind, house, was }
      },
      end({ state, event }) {
        const { house, giving } = event.data
        if (state.slices[house] === 'air') state.slices[house] = giving ? 'house' : 'sky'
      }
    }
  },
  signals({ dayProgress, drift }) {
    // The sky pales once a day, around half past nine, while the porter is out on the rim.
    const morning = Math.max(0, Math.cos(2 * Math.PI * (dayProgress - 9.5 / 24)))
    return { night: 1 - 0.94 * Math.pow(morning, 1.6), mist: drift('mist', 5 * HOUR) }
  }
}
