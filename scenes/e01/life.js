// People and pigeons. Everything here is a pure function of world time and event progress.
const COUNT = 17
const hash = n => { const s = Math.sin(n * 91.7 + 17.3) * 24634.6345; return s - Math.floor(s) }
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = t => t * t * (3 - 2 * t)
const FRONT = [0, 0, 1], UP = [0, 1, 0], LEFT = [-1, 0, 0]

function path(u) {
  const a = 2 * Math.PI * u
  return [6.2 + 8.4 * Math.cos(a), 11.7 + 0.8 * Math.sin(a * 2 + 0.6), 4.6 + 1.9 * Math.sin(a)]
}
const plumage = i => hash(i + 200) > 0.3 ? [240, 238, 230] : [120, 126, 142]

// Birds wait along the front edge of the loft roof, closer together in the rain.
const perch = (i, loft, wet) => {
  const t = (i + 0.5 + 0.5 * (hash(i + 60) - 0.5)) / COUNT, squeeze = 1 - 0.45 * wet
  return [loft.x + 2.05 + (t - 0.5) * 4.1 * squeeze, 2.68, loft.z + 3.12]
}

export function flock({ progress, laps, loft, wet, time, motion }) {
  const flying = progress !== undefined, speed = motion === 'reduced' ? 0.25 : 1
  return Array.from({ length: COUNT }, (_, i) => {
    const color = plumage(i), home = perch(i, loft, wet)
    const away = flying ? ease(clamp((progress - 0.004 * i) / 0.09)) * ease(clamp((0.985 - 0.003 * i - progress) / 0.1)) : 0
    if (away <= 0.001) {
      const [x, y, z] = home, look = hash(Math.floor(time / 2.4e5) + i * 7) > 0.5 ? 1 : -1
      const body = [[x - 0.13 * look, y, z], [x + 0.1 * look, y + 0.02, z], [x + 0.13 * look, y + 0.2, z], [x - 0.02 * look, y + 0.17, z], [x - 0.24 * look, y + 0.02, z]]
      const head = [[x + 0.06 * look, y + 0.17, z], [x + 0.2 * look, y + 0.22, z], [x + 0.12 * look, y + 0.3, z], [x + 0.05 * look, y + 0.27, z]]
      return { parts: [body], draw({ plane, scene }) { plane(body, color, FRONT, scene); plane(head, color, FRONT, scene) } }
    }
    const u = 0.405 + progress * laps * speed - 0.0125 * i - 0.02 * hash(i)
    const p = path(u), q = path(u + 0.004)
    const spread = [1.5 * (hash(i + 40) - 0.5), 1.9 * (hash(i + 80) - 0.5), 1.6 * (hash(i + 120) - 0.5)]
    const c = p.map((v, k) => home[k] + (v + spread[k] - home[k]) * away)
    const dx = q[0] - p[0], dz = q[2] - p[2], n = Math.hypot(dx, dz) || 1
    const f = [dx / n, 0, dz / n], s = [-f[2], 0, f[0]]
    const beat = Math.sin(2 * Math.PI * (progress * 37.5 * laps * speed + hash(i + 7)))
    const point = (along, out, up) => [c[0] + f[0] * along + s[0] * out, c[1] + up, c[2] + f[2] * along + s[2] * out]
    const lift = 0.08 + 0.25 * beat
    const left = [point(0.16, 0, 0), point(-0.1, 0.42, lift), point(-0.13, 0, 0)]
    const right = [point(0.16, 0, 0), point(-0.1, -0.42, lift), point(-0.13, 0, 0)]
    const body = [point(0.28, 0, 0.02), point(0.04, 0, 0.08), point(-0.33, 0, 0), point(0.04, 0, -0.07)]
    return {
      parts: [left, right, body],
      draw({ plane, scene }) {
        plane(left, color, FRONT, scene); plane(right, color, UP, scene); plane(body, color, FRONT, scene)
      }
    }
  })
}

// One small figure in hard planes. `reach` lifts the right arm, `stride` opens the legs.
export function man({ x, y = 0, z, shirt = [238, 234, 222], reach = 0, stride = 0, pole = null, tool = null }) {
  const p = (a, b, d = 0) => [x + a, y + b, z + d]
  const box = (a, b, c, d) => [p(a, c, -0.12), p(b, c, 0.12), p(b, d, 0.12), p(a, d, -0.12)]
  const hand = p(0.36 + 0.1 * reach, 1.05 + 0.67 * reach)
  const parts = [box(-0.2, 0.2, 0, 0.85), box(-0.25, 0.25, 0.8, 1.45), box(-0.12, 0.12, 1.4, 1.75), [p(0.2, 1.4), hand, p(0.3, 1.3)]]
  let tip, flag
  if (pole) {
    tip = p(0.42 + pole.sway, 5.3)
    flag = [tip, [tip[0] + 0.66, tip[1] - 0.1 + pole.sway * 0.3, z], [tip[0] + 0.6, tip[1] - 0.5, z], [tip[0] - 0.12, tip[1] - 0.46, z]]
    parts.push([hand, tip, p(0.2, 1.4), p(0.46, 1.7)], flag)
  }
  const dull = shirt.map(v => v * 0.8), step = 0.22 * stride
  return {
    z, parts,
    draw({ plane, line, tone, scene }) {
      if (pole) { line(p(0.18, 1.0), tip, 0.045, tone(p(0.5, 2.6), [214, 196, 150], scene)); plane(flag, [226, 92, 34], FRONT, scene) }
      if (tool) line(hand, [hand[0] + tool[0], hand[1] + tool[1], z - 0.3], 0.05, tone(hand, [196, 176, 132], scene))
      plane([p(-0.2 - step, 0), p(-0.03 - step, 0), p(0, 0.86), p(-0.21, 0.88)], [52, 54, 70], LEFT, scene)
      plane([p(0.03 + step, 0), p(0.2 + step, 0), p(0.21, 0.88), p(0, 0.86)], [58, 60, 78], FRONT, scene)
      plane([p(-0.22, 0.84), p(0.22, 0.84), p(0.26, 1.42), p(0.1, 1.5), p(-0.1, 1.5), p(-0.26, 1.42)], shirt, FRONT, scene)
      plane([p(-0.22, 0.84), p(-0.06, 0.84), p(-0.1, 1.5), p(-0.26, 1.42)], dull, FRONT, scene)
      plane([p(0.14, 1.46), p(0.27, 1.36), [hand[0] + 0.05, hand[1] - 0.03, z], [hand[0] - 0.05, hand[1] + 0.04, z]], shirt, FRONT, scene)
      plane([p(-0.27, 1.4), p(-0.15, 1.42), p(0.2, 1.06), p(0.14, 0.96), p(-0.3, 1.1)], dull, FRONT, scene)
      plane([p(-0.09, 1.48), p(0.09, 1.48), p(0.11, 1.68), p(-0.11, 1.68)], [196, 140, 108], FRONT, scene)
      plane([p(-0.15, 1.66), p(0.17, 1.66), p(0.11, 1.8), p(-0.11, 1.8)], [58, 52, 56], FRONT, scene)
    }
  }
}
export const LAMP_ON = 17.35, LAMP_OFF = 6.75

// The keeper waves the flock round, then crosses the roof at dusk to throw the lamp switch.
export function keeper(hour, flight, loft, still) {
  if (flight) {
    const sway = 0.28 * Math.sin(2 * Math.PI * flight.progress * (still ? 2 : 9))
    return man({ x: loft.x + 0.8, z: loft.z + 6.1 > 11 ? 10 : 6.1, reach: 1, pole: { sway } })
  }
  const start = 16.95, there = LAMP_ON, back = 17.9
  if (hour < start || hour > back) return null
  const door = loft.x + 3.2, post = 15.2
  const t = hour < there ? ease(clamp((hour - start) / (there - start - 0.05))) : 1 - ease(clamp((hour - there - 0.12) / (back - there - 0.12)))
  const moving = t > 0.01 && t < 0.99
  return man({ x: door + (post - door) * t, z: 5.2 - 0.6 * t, reach: t > 0.99 ? 1 : 0, stride: moving ? Math.sin(hour * 260) : 0 })
}
