// Who is where. A pure function of seed, world time and world state.
// Each group keeps sitting down somewhere for half an hour or so. When a sitting ends it looks
// at the square again and chooses by one rule: comfort. Shade in summer, sun in winter,
// lamplight after dark, anywhere at all under cloud, the arcades in a storm.
import { AXIS_Y, FACADE_Y, LAMPS, RUBBLE, SPIRE_TOP, STUB_TOP, TREES, canopy, halfWidth, hasher, inArch, leaves, shadowFrame, sunAt, towerShade } from './geometry.js'
import { coverAt } from './world.js'

const MIN = 60000, DAY = 86400000
const GROUPS = 400, WALKERS = 70, CAFE = 170
const curve = [[0, .42], [1, .2], [2, .06], [5, .05], [7, .3], [9.5, .85], [12, 1], [19, 1], [21, .95], [23, .7], [24, .42]]
function outdoors(hour, season) {
  let i = 1
  while (curve[i][0] < hour) i++
  const [a, u] = curve[i - 1], [b, v] = curve[i], o = u + (v - u) * (hour - a) / (b - a)
  return hour > 19.5 || hour < 8 ? o * (.72 + .28 * season) : o
}

export function makeCrowd(seed) {
  const h = hasher(seed + '/crowd')
  const groups = Array.from({ length: GROUPS }, (_, g) => ({
    g, size: 1 + Math.floor(h(g, 1) ** 1.5 * 5), period: (26 + 28 * h(g, 2)) * MIN, offset: h(g, 3) * 80 * MIN
  }))
  const memo = new Map()

  function choose(group, k, state) {
    const { g } = group, start = k * group.period - group.offset, mid = start + group.period * .55
    const sun = sunAt(mid), today = Math.floor(mid / DAY) === Math.floor(state.now / DAY)
    const clouds = today ? state.today : mid < state.now ? state.yesterday : null
    const storm = today && state.day === state.stormDay && sun.hour > 20.2 && sun.hour < 22.6
    if (storm) return { mode: 'shelter', x: (h(g, k, 40) * 2 - 1) * 90, y: FACADE_Y - .8 - 2.5 * h(g, k, 41) }
    if (h(g, k, 42) > outdoors(sun.hour, sun.season)) return { mode: 'home', x: (h(g, k, 43) * 2 - 1) * 95, y: FACADE_Y }
    if (sun.el < 5) {
      const front = h(g, k, 44) < .5, l = LAMPS[front ? 2 + Math.floor(h(g, k, 45) * 6) : Math.floor(h(g, k, 45) * LAMPS.length)]
      const r = 1.6 + 6 * h(g, k, 46) ** .8, q = 6.283 * h(g, k, 47)
      return { mode: 'lamp', x: l[0] + r * Math.cos(q), y: l[1] + r * Math.sin(q) * .9 }
    }
    if (coverAt(clouds, sun.hour) > .5) {
      return { mode: 'loose', x: 6 + 78 * (h(g, k, 48) + h(g, k, 49) - 1), y: 15 + 72 * h(g, k, 50) }
    }
    const top = state.spire || start < (state.struckAt ?? Infinity) ? SPIRE_TOP : STUB_TOP
    const a = shadowFrame(sunAt(start + group.period * .12)), f = shadowFrame(sun), b = shadowFrame(sunAt(start + group.period * .95))
    const at = (u, v) => [u * f.dx + v * f.dy, AXIS_Y + u * f.dy - v * f.dx]
    let best = -99, spot
    if (sun.season + (h(g, 97) - .5) * .7 > -.12) {
      const years = state.plantedAt === null ? 0 : (mid - state.plantedAt) / (365.25 * DAY), full = leaves(mid).full
      if (years > 0 && h(g, k, 90) < .36 * Math.min(1, years / 8) * full) {
        const c = canopy(years), t = TREES[Math.floor(h(g, k, 91) * TREES.length)]
        const r = c.r * .85 * Math.sqrt(h(g, k, 92)), q = h(g, k, 93) * 6.283, reach = Math.min(7, c.h * .62 / f.tan)
        return { mode: 'tree', x: t.x + f.dx * reach + r * Math.cos(q), y: t.y + f.dy * reach + r * Math.sin(q) }
      }
      const far = Math.min(98, (top - 2) / f.tan)
      for (let i = 0; i < 20 && best < 5; i++) {
        const u = 12 + (far - 12) * h(g, k, 10 + i * 2) ** .8, v = (h(g, k, 11 + i * 2) * 2 - 1) * 10.8, p = at(u, v), z = u * f.tan
        // Nobody settles by the belfry: the light comes and goes there with the bell.
        const score = 3 * towerShade(p[0], p[1], f, top, .8) + towerShade(p[0], p[1], a, top, .7) + towerShade(p[0], p[1], b, top, .7)
          - 4 * (z > 41 && z < 61) - 3 * (p[1] > FACADE_Y - 3)
        if (score > best) { best = score; spot = p }
      }
      return { mode: 'shade', x: spot[0], y: spot[1] }
    }
    // Cold: as near the tower's edge as the sun allows, so the shadow is left empty.
    for (let i = 0; i < 20 && best < 5; i++) {
      const u = 14 + (Math.min(100, top / f.tan) + 10 - 14) * h(g, k, 10 + i * 2) ** .9, side = h(g, k, 11 + i * 2) * 2 - 1
      const w = Math.max(0, halfWidth(u * f.tan, top)), v = Math.sign(side) * (w + 1.6 + 22 * Math.abs(side) ** 2.4), p = at(u, v)
      const lit = q => !towerShade(p[0], p[1], q, top, -1.4)
      const score = 3 * lit(f) + lit(a) + lit(b) - 3 * (p[1] > FACADE_Y - 3) - 2 * (p[1] < 10) - 2 * inArch(v, u * f.tan)
      if (score > best) { best = score; spot = p }
    }
    return { mode: 'sun', x: spot[0], y: spot[1] }
  }

  return function crowd(time, history) {
    const state = { ...history, now: time }, out = []
    const stamp = [state.day, state.spire, state.plantedAt].join('/')
    if (memo.stamp !== stamp) { memo.clear(); memo.stamp = stamp }
    const seat = (group, k) => {
      const key = group.g * 1e7 + k % 1e7
      let s = memo.get(key)
      if (!s) memo.set(key, s = clear(choose(group, k, state), state))
      return s
    }
    for (const group of groups) {
      const t = time + group.offset, k = Math.floor(t / group.period), into = t - k * group.period
      const to = seat(group, k)
      let { x, y } = to, moving = 0
      const from = seat(group, k - 1), stroll = Math.min(20, 4 + Math.hypot(to.x - from.x, to.y - from.y) / 9) * MIN
      if (into < stroll) {
        const p = into / stroll, e = p * p * (3 - 2 * p)
        x = from.x + (to.x - from.x) * e; y = from.y + (to.y - from.y) * e; moving = 1
      }
      if (to.mode === 'home' && (!moving || from.mode === 'home')) continue
      for (let m = 0; m < group.size; m++) {
        const q = 6.283 * (m / group.size + h(group.g, m, 4)), r = m ? 1 + .55 * h(group.g, m, 5) : 0
        const id = group.g * 8 + m
        out.push({ id, mode: to.mode, x: x + r * Math.cos(q), y: y + r * Math.sin(q), moving, seated: !moving && to.mode !== 'sun' && h(id, 7) < .4 })
      }
    }
    const { hour } = sunAt(time), rain = state.day === state.stormDay ? Math.floor(time / DAY) * DAY + 20.3 * 60 * MIN : Infinity
    // People who have somewhere to be: they cross the paving without stopping.
    // The far lane starts and ends outside the widest crop, which leans to the right.
    for (let w = 0; w < WALKERS; w++) {
      const period = (26 + 30 * h(w, 60)) * MIN, t = time + h(w, 61) * period, k = Math.floor(t / period), p = t / period - k
      const left = time - p * period, sky = sunAt(left)
      // Nobody sets out if the rain would catch them halfway.
      if (h(w, k, 67) > outdoors(sky.hour, sky.season) || (left < rain + 2.2 * 60 * MIN && left + period > rain)) continue
      const x0 = (h(w, k, 62) * 2 - 1) * 82, x1 = (h(w, k, 63) * 2 - 1) * 82
      const lane = h(w, k, 64), along = h(w, k, 65) < .5 ? p : 1 - p
      const pos = lane < .62
        ? { x: -110 + 246 * along, y: FACADE_Y - 3 - 13 * h(w, k, 66) ** 1.4 + 1.5 * Math.sin(along * 9 + w) }
        : { x: x0 + (x1 - x0) * along, y: 2 + (FACADE_Y - 2.2) * along }
      clear(pos, state)
      out.push({ id: 5000 + w, mode: 'walk', x: pos.x, y: pos.y, moving: 1, seated: false })
    }
    // The cafés have awnings of their own, so their tables fill by the hour.
    for (let c = 0; c < CAFE; c++) {
      const period = (50 + 60 * h(c, 80)) * MIN, t = time + h(c, 81) * period, k = Math.floor(t / period)
      const busy = Math.max(0, Math.sin((hour - 6.5) / 17 * Math.PI)) * .85
      if (h(c, k, 82) > busy) continue
      const table = Math.floor(h(c, k, 83) * 38)
      out.push({ id: 7000 + c, mode: 'cafe', x: (h(table, 84) * 2 - 1) * 96 + (h(c, k, 85) - .5) * 4, y: FACADE_Y - 1.2 - 2.6 * h(c, k, 86), moving: 0, seated: h(c, 87) < .6 })
    }
    return out
  }
}

// Fallen stone is roped off until the planting.
function clear(p, state) {
  if (!state.rubble) return p
  const dx = p.x - RUBBLE.x, dy = p.y - RUBBLE.y, d = Math.hypot(dx, dy)
  if (d < 9) { const k = 9 / Math.max(.1, d); p.x = RUBBLE.x + dx * k; p.y = RUBBLE.y + dy * k }
  return p
}
