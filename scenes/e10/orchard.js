// Shared geometry and closed-form smoke. Used by the world (to decide which
// blossom survives) and by the renderer (to paint the same smoke).
// Units: metres for space, hours for time. The viewer looks towards negative z.
export const ROWS = 5
export const DEEP = 8
export const COUNT = ROWS * DEEP
export const YEAR = 365
export const HOUR_MS = 3600000
export const rowX = r => -22.5 + r * 9
export const treeX = i => rowX(i % ROWS) + Math.sin(i * 12.9898) * 0.7
export const treeZ = i => -37 - Math.floor(i / ROWS) * 9 + Math.sin(i * 78.233) * 0.8

// A hollow that is lowest at the near left. Cold air drains there.
export function ground(x, z) {
  const near = Math.max(0, z + 28), wide = Math.min(34, Math.abs(x + 16))
  const run = Math.abs(z + 48), curve = Math.min(run, 55)
  return 0.0012 * curve * curve + 0.04 * (run - curve) + 0.0034 * wide * wide + 0.012 * near * near
}

// 0 on the sheltered rise, 1 in the bottom of the hollow.
export const exposure = i => Math.max(0, Math.min(1, 1.1 - ground(treeX(i), treeZ(i)) / 4))

const inner = i => (i % ROWS < 3 ? 1 : -1)
export const potX = i => treeX(i) + 3 * inner(i)
export const potZ = i => treeZ(i) + 2.2

// Down one chosen row and back up the other.
export function potOrder(rows) {
  const [a, b] = rows
  const order = []
  for (let d = 0; d < DEEP; d++) order.push(d * ROWS + a)
  for (let d = DEEP - 1; d >= 0; d--) order.push(d * ROWS + b)
  return order
}

// A stop is a tree (0 to 39), a crate beside that tree (100 and up),
// or a place in the grass between two rows (200 + aisle * 10 + depth).
export const aisleX = a => -27 + a * 9
function spot(stop) {
  if (stop >= 200) return [aisleX(Math.floor((stop - 200) / 10)), -31 - ((stop - 200) % 10) * 9.4]
  const i = stop % 100
  return stop >= 100 ? [potX(i) + 0.4 * inner(i), potZ(i) + 3.4] : [potX(i) + inner(i), potZ(i) + 0.5]
}
const DOOR = [-2, -118]
export const WALK = 0.9 // hours from the door to the first stop

// When the k-th stop of a round is reached, in hours since the round began.
export const reach = (round, k) => WALK + k * round.step
export const roundHours = round => 2 * WALK + round.stops.length * round.step

// Where the orchardist is, h hours into the round. Null when indoors.
export function walkerAt(round, h) {
  const { stops, step, kind } = round, total = roundHours(round)
  if (h <= 0.05 || h >= total - 0.05) return null
  const ease = f => f * f * (3 - 2 * f)
  const along = (from, to, f) => ({
    x: from[0] + (to[0] - from[0]) * f, z: from[1] + (to[1] - from[1]) * f,
    moving: f > 0.02 && f < 0.98, right: to[0] >= from[0]
  })
  const via = p => [p[0] + (p[0] > 0 ? -1 : 1) * 0.5, -106]
  const first = spot(stops[0]), final = spot(stops.at(-1))
  if (h < WALK) return h < WALK * 0.25 ? along(DOOR, via(first), h / WALK * 4) : along(via(first), first, (h / WALK - 0.25) / 0.75)
  const left = total - h
  if (left < WALK) return left < WALK * 0.25 ? along(via(final), DOOR, 1 - left / WALK * 4) : along(final, via(final), 1 - (left / WALK - 0.25) / 0.75)
  const k = (h - WALK) / step, i = Math.min(stops.length - 1, Math.floor(k))
  if (i === stops.length - 1) return along(final, final, 0)
  const pause = kind === 'mow' ? 0 : kind === 'pick' ? 0.6 : 0.4
  const f = Math.max(0, Math.min(1, (k - i - pause) / (1 - pause)))
  return along(spot(stops[i]), spot(stops[i + 1]), kind === 'mow' ? f : ease(f))
}

// Total drift since the smoke began. The wind may turn once, over about an hour.
export function drift(night, h) {
  const { from, to, turn, speed } = night
  const u = Math.max(0, Math.min(1, h - turn))
  const B = u * u / 2 + Math.max(0, h - turn - 1)
  const A = h - B
  return [
    speed * (Math.cos(from) * A + Math.cos(to) * B),
    -speed * (Math.sin(from) * A + Math.sin(to) * B)
  ]
}

// Every puff still in the air, as [x, z, sigma, strength].
// A burn has sources: [x, z, hour lit, vigour].
export function puffs(burn, sources, h) {
  const [dx, dz] = drift(burn, h), out = [], until = Math.min(h, burn.hours)
  for (const [x, z, lit, vigour] of sources) {
    for (let e = lit; e < until; e += 0.4) {
      const age = h - e
      if (age > 7) continue
      const [ex, ez] = drift(burn, e)
      const sigma = 2 + 3.1 * Math.sqrt(age)
      out.push([x + dx - ex, z + dz - ez, sigma, vigour * Math.min(1, age / 0.35) * Math.exp(-age / 2.6) * 2.6 / sigma])
    }
  }
  return out
}
export const potSources = night => potOrder(night.rows).map((i, k) => [potX(i), potZ(i), reach(night, k), 1])

// How well the smoke covers each tree, 0 to 1, over the coldest hours.
// The same sum as puffs(), written flat because a cold read runs it for every frost night.
const EXPOSED = Array.from({ length: COUNT }, (_, i) => i).filter(i => exposure(i) > 0) // frost never settles elsewhere
const EX = Float64Array.from(EXPOSED, treeX), EZ = Float64Array.from(EXPOSED, treeZ)
export function coverage(night) {
  const { speed, turn } = night, cover = Array(COUNT).fill(0), sum = new Float64Array(EXPOSED.length)
  const ax = Math.cos(night.from), az = Math.sin(night.from), bx = Math.cos(night.to), bz = Math.sin(night.to)
  const turned = t => { const u = Math.max(0, Math.min(1, t - turn)); return u * u / 2 + Math.max(0, t - turn - 1) }
  const sources = potSources(night)
  for (const h of [5.5, 7.5, 9.2]) {
    sum.fill(0)
    const late = turned(h), until = Math.min(h, night.hours)
    const dx = speed * (ax * (h - late) + bx * late), dz = -speed * (az * (h - late) + bz * late)
    for (const [x, z, lit, vigour] of sources) {
      for (let e = lit; e < until; e += 0.4) {
        const age = h - e
        if (age > 7) continue
        const B = turned(e), A = e - B
        const px = x + dx - speed * (ax * A + bx * B), pz = z + dz + speed * (az * A + bz * B)
        const sigma = 2 + 3.1 * Math.sqrt(age), spread = 2 * sigma * sigma
        const strength = vigour * Math.min(1, age / 0.35) * Math.exp(-age / 2.6) * 2.6 / sigma
        for (let n = 0; n < sum.length; n++) {
          const u = EX[n] - px, v = EZ[n] - pz, d = (u * u + v * v) / spread
          if (d < 6) sum[n] += strength * Math.exp(-d)
        }
      }
    }
    for (let n = 0; n < sum.length; n++) cover[EXPOSED[n]] += Math.min(1, 1.7 * sum[n]) / 3
  }
  return cover
}
export const browned = (cold, i, cover) => cold * exposure(i) * (1 - cover)
