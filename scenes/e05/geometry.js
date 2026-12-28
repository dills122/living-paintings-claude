// Shared shape of the place. Pure functions only: no DOM, no renderer, no clock.
// World axes in meters: x east, y north (away from the viewer), z up.
const HOUR = 3600000, DAY = 24 * HOUR

export const EYE = 50                       // belfry height
export const PITCH = 38 * Math.PI / 180     // looking down
export const AXIS_Y = -4                    // tower axis, just behind the viewer
export const SPIRE_TOP = 96, STUB_TOP = 66
export const FACADE_Y = 93
const sp = Math.sin(PITCH), cp = Math.cos(PITCH)

// One fixed picture plane. Every screen shape is a crop of this same plane.
export function project(x, y, z = 0) {
  // Painter's perspective: heights foreshorten truly, uprights stay upright.
  const d = y * cp + (EYE - z) * sp, foot = y * cp + EYE * sp
  return [x / foot, (y * sp - (EYE - z) * cp) / d, foot]
}
export function ground(X, Y) {
  const y = EYE * (cp + Y * sp) / (sp - Y * cp)
  return [X * (y * cp + EYE * sp), y]
}

// A stylized sundial sun: slower across the sky than a real southern summer sun,
// so the shadow sweeps the square instead of lying east and west.
export function sunAt(time) {
  const hour = (time % DAY) / HOUR
  const doy = (time / DAY - 10957) % 365.25            // 2000-01-01
  const season = Math.cos(2 * Math.PI * (doy - 172) / 365.25)
  const half = 6.3 + 1.0 * season
  const x = (hour - 12.5) / half
  const noon = 51 + 17 * season
  const c = Math.cos(Math.min(1, Math.abs(x)) * Math.PI / 2)
  const el = Math.abs(x) < 1 ? noon * c ** 1.4 : -12 * Math.min(1, Math.abs(x) - 1)
  return { hour, season, el, az: 9.2 * (hour - 12.5) }
}
export function shadowFrame(sun) {
  const a = sun.az * Math.PI / 180
  return { dx: Math.sin(a), dy: Math.cos(a), tan: Math.tan(Math.max(4, sun.el) * Math.PI / 180) }
}

// Half width of the tower's silhouette at height z. Lightning leaves everything below 66 m.
export function halfWidth(z, top) {
  if (z < 0 || z > top) return -1
  if (z < 3) return 12
  if (z < 40) return 10.4
  if (z < 42.5) return 12.4
  if (z < 60) return 9.2
  if (z < 62.5) return 11
  if (top < 70) return 7
  if (z < 86) return 8.2 * (1 - (z - 62.5) / 25)
  if (z < 90) return Math.sqrt(Math.max(0, 4.4 - (z - 88) ** 2)) + .3
  return z > 92 && z < 94 ? 2.6 : .7
}
// The open belfry: a round-headed arch with daylight on both sides of the bell.
export const inArch = (v, z) => z > 44.5 && (z < 52 ? Math.abs(v) < 6.3 : Math.hypot(v, z - 52) < 6.3)

export function towerShade(x, y, f, top, margin = 0) {   // f comes from shadowFrame
  const u = x * f.dx + (y - AXIS_Y) * f.dy
  const v = x * f.dy - (y - AXIS_Y) * f.dx
  const z = u * f.tan
  return Math.abs(v) < halfWidth(z, top) - margin && !inArch(v, z)
}

// Seven planes stand where the lost tip used to fall, hour by hour, at midsummer.
export const TREES = [12.7, 13.4, 14.1, 14.8, 15.4, 16, 16.5].map((hour, i) => {
  const s = sunAt(Date.UTC(2028, 5, 21) + hour * HOUR), f = shadowFrame(s)
  const r = 82 / f.tan
  return { x: r * f.dx, y: Math.min(FACADE_Y - 9, AXIS_Y + r * f.dy), i, hour }
})
export function canopy(years) {
  const g = Math.max(0, Math.min(1, years / 14)) ** .7
  return { r: .5 + 5.2 * g, h: 2.4 + 6.8 * g }
}

// Moonlight throws the same shadow at night, on the same slow dial.
export function moonAt(time) {
  const night = ((time % DAY) / HOUR + 12) % 24 - 12
  const phase = .5 - .5 * Math.cos(2 * Math.PI * (time / DAY - 10962.26) / 29.530589)   // new moon 2000-01-06
  return { az: 9.2 * (night - .3), el: 50 * Math.cos(Math.min(1, Math.abs(night - .3) / 7.4) * Math.PI / 2), phase }
}

// Leaves on the planes: 0 bare to 1 full, and how far they have turned.
export function leaves(time) {
  const d = ((time / DAY - 10957) % 365.25 + 365.25) % 365.25
  const ramp = (a, b) => Math.max(0, Math.min(1, (d - a) / (b - a)))
  return { full: ramp(78, 118) * (1 - ramp(300, 338)), turned: ramp(262, 305) }
}

export const LAMPS = [[-52, 40], [-52, 76], [14, 21], [-10, 32], [2, 62], [-20, 82], [18, 85], [44, 82], [72, 74], [64, 46]]
export const RUBBLE = { x: 7, y: 41 }       // where the spire came down

// Small keyed hash so every figure is a pure function of seed and time.
export function hasher(seed) {
  let s = 2166136261
  for (const c of seed) s = Math.imul(s ^ c.charCodeAt(0), 16777619)
  return (a, b = 0, c = 0) => {
    let h = s ^ Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c + 1, 2147483647 ^ 0x5bd1e995)
    h = Math.imul(h ^ h >>> 15, 2246822519); h = Math.imul(h ^ h >>> 13, 3266489917)
    return ((h ^ h >>> 16) >>> 0) / 4294967296
  }
}
