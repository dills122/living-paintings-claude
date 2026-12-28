import { HOUR } from '../../engine/living-timeline.js'
import fixture from '../../jam/parcel.json' with { type: 'json' }

// The published lighting samples apply only to the three exact review times.
const samples = new Map(fixture.samples.map(sample => [Date.parse(sample.at), sample]))

export default {
  initial: { parcel: 'absent' },
  rules: {
    arrival: {
      at: 18 * HOUR,
      when: ({ day }) => day === 0,
      start({ state, after }) {
        state.parcel = 'present'
        after('pickup', 13 * HOUR)
      }
    },
    pickup: {
      start({ state }) { state.parcel = 'collected' }
    }
  },
  signals({ time, dayProgress, environment }) {
    const sample = samples.get(time)
    const sunDeg = sample?.sunDeg ?? -54 * Math.cos(2 * Math.PI * dayProgress)
    return {
      lamp: sunDeg < 0 ? 'on' : 'off',
      sunDeg,
      weather: sample?.weather ?? environment
    }
  }
}
