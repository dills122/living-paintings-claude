// What the sun has done to the paint. Pure functions of the stored dates, shared by the
// renderer and the trace test.
import { DROP, casterCenter, casterParts, exposures, hull, loftWall, onWall } from './space.js'

// Fresh paint bleaches fastest and then cures, so early shade is remembered longest.
const CURE = 60, TONE = 21
export const STEPS = 5
const dose = age => CURE * (1 - Math.exp(-Math.max(0, age) / CURE))
const bleach = d => 1 - Math.exp(-Math.max(0, d) / TONE)

export const openBleach = (coat, day) => bleach(dose(day - coat.day))

// The share of bleaching that a fully shaded patch was spared, from 0 to 1.
export function spared(coat, span, day) {
  const open = openBleach(coat, day)
  if (open < 1e-6) return 0
  const missed = dose(span.to - coat.day) - dose(span.from - coat.day)
  return Math.max(0, 1 - bleach(dose(day - coat.day) - missed) / open)
}

// Finished spans, plus whatever is still standing and shading the wall today.
export function shade({ coat, spans, tank, loft }, day) {
  const now = [...spans]
  if (tank.up) now.push({ kind: 'tank', slot: 0, from: Math.max(tank.since, coat.day), to: day })
  now.push({ kind: 'loft', slot: loft.slot, from: Math.max(loft.since, coat.day), to: day })
  return now.filter(span => span.to > span.from)
}

// One object leaves several overlapping shadow outlines, one for each step of sun that reached it.
export function outlines({ kind, slot }) {
  const [x, z] = casterCenter(kind, slot)
  return exposures(x, z, STEPS).map(s =>
    casterParts(kind, slot).map(part => hull(part.map(p => onWall(p, { s, k: DROP })))))
}

const inside = ([x, y], polygon) => polygon.every(([ax, ay], i) => {
  const [bx, by] = polygon[(i + 1) % polygon.length]
  return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0
})
export const covers = (point, polygons) => polygons.some(polygon => inside(point, polygon))

// How bleached one spot on the wall is: 0 is fresh paint, 1 is fully sun-worn.
export function wallAt(point, state, day) {
  let tone = openBleach(state.coat, day)
  for (const span of shade(state, day)) {
    const steps = outlines(span).filter(shape => covers(point, shape)).length
    tone *= 1 - spared(state.coat, span, day) * steps / STEPS
  }
  return tone
}
export const isUnderCoat = ([x, y], { coat }) => {
  const { x0, x1, top } = loftWall(coat.loftSlot)
  return x >= x0 && x <= x1 && y <= top
}
