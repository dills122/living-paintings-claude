// Meadow geometry shared by the world rules and the painter.
// X runs across the meadow and Z away from the viewer, both in metres.
export const GROUPS = 6
export const BEDS = GROUPS * 4
export const HURDLES = 30
export const RIPE = 27 // wettings needed to turn a brown web white

const PITCH = 7.75
const LEFT = -26

export function hash(n) {
  let h = Math.imul(Math.floor(n) ^ 0x9e3779b9, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export function bedAt(b) {
  const g = b >> 2, i = b & 3
  const x0 = LEFT + g * PITCH + 1.45 + i * 1.55
  return { g, x0, x1: x0 + 1.17, z0: fenceZ(x0) + 2.9 + hash(b + 40) * 1.7, z1: 118 + hash(b + 90) * 62 }
}

// Ditches 0..GROUPS lie either side of each group of four beds.
export function ditchAt(g) {
  const x0 = LEFT + g * PITCH
  return { x0, x1: x0 + 0.95, z0: fenceZ(x0) + 1.7, z1: 205 }
}

export const fenceZ = x => 25.9 + x * 0.085
export const hurdleX = i => -26.2 + i * 1.56 // left end of each hurdle

// The sow's route. X advances evenly, so every bed is crossed once at most.
export function sowPath(run, s) {
  const x = run.x + run.dir * run.reach * s
  const settle = Math.min(1, s / 0.12)
  const z = fenceZ(run.x) + 4.6 * settle + run.depth * s * s * (3 - 2 * s) +
    run.amp * Math.sin(s * Math.PI * 2 * run.turns) * settle
  return { x, z }
}

export function crossings(run) {
  const list = []
  for (let b = 0; b < BEDS; b++) {
    const bed = bedAt(b)
    const s = ((bed.x0 + bed.x1) / 2 - run.x) * run.dir / run.reach
    if (s <= 0.03 || s >= 0.97) continue
    const { z } = sowPath(run, s)
    if (z > bed.z0 + 0.5 && z < bed.z1) list.push({ b, s, z: Math.round(z * 100) / 100 })
  }
  return list.sort((a, b) => a.s - b.s)
}
