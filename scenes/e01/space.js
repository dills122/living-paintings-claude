// Exact geometry for one wall (the plane z = 0, y up, metres) and the roof in front of it.
export const WALL = { width: 34, height: 13.2, paintTop: 12.1, paintLeft: 0.55 }
export const EYE = { x: 11, y: 6, z: 34 }

// Equinox sun on a south wall: a shadow keeps its height and slides sideways through the day.
export const DROP = 0.62
export const sunSlope = hour => 1.18 * Math.tan((12 - hour) * Math.PI / 12)
const GAP = { x: 21, z: 19, width: 10.4 }

// The gap between two buildings behind us, projected along the sun onto the wall.
// A low roof in the gap keeps the near parapet dark. The second piece is light passing over the slope of the right-hand roof.
export function sheets(s) {
  const c = GAP.x - s * GAP.z, l = c - GAP.width / 2, r = c + GAP.width / 2
  return [
    [[l, -6.2], [r, -6.2], [r, 30], [l, 30]],
    [[r, 5.6], [r + 30, 5.6 + 30 * 1.15], [r, 5.6 + 30 * 1.15]]
  ]
}

// The sun directions that reach an object at (x, z) while the sheet passes over it.
export function exposures(x, z, count = 5) {
  const depth = GAP.z - z, middle = (GAP.x - x) / depth, range = GAP.width / depth
  return Array.from({ length: count }, (_, i) => middle + range * ((i + 0.5) / count - 0.5))
}

// A beam travels sideways by s and down by k for every metre toward the wall.
export const onWall = ([x, y, z], { s, k }) => [x - s * z, y - k * z]
export const onRoof = ([x, y, z], { s, k }) => [x - s * y / k, z - y / k]

export function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = list => {
    const out = []
    for (const q of list) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2)
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break
        out.pop()
      }
      out.push(q)
    }
    out.pop()
    return out
  }
  return [...half(p), ...half(p.reverse())]
}

// Cut a 3D polygon to one convex sheet of sun. Each sheet edge is a half-space along the sun.
export function clipToSheet(points, sheet, beam) {
  let out = points
  for (let i = 0; i < sheet.length && out.length; i++) {
    const a = sheet[i], b = sheet[(i + 1) % sheet.length]
    const side = p => {
      const [x, y] = onWall(p, beam)
      return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])
    }
    const next = []
    out.forEach((p, k) => {
      const q = out[(k + 1) % out.length], sp = side(p), sq = side(q)
      if (sp >= 0) next.push(p)
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq)
        next.push(p.map((v, n) => v + (q[n] - v) * t))
      }
    })
    out = next
  }
  return out
}

const box = (x0, x1, y0, y1, z0, z1) => {
  const v = []
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) v.push([x, y, z])
  return v
}
const strut = ([x0, y0, z0], [x1, y1, z1], r) =>
  [...box(x0 - r, x0 + r, y0, y0, z0 - r, z0 + r), ...box(x1 - r, x1 + r, y1, y1, z1 - r, z1 + r)]
export const ring = (x, y, z, r, n = 24) => Array.from({ length: n }, (_, i) => {
  const a = 2 * Math.PI * (i + 0.5) / n
  return [x + r * Math.sin(a), y, z + r * Math.cos(a)]
})

export const TANK = { x: 13, z: 2.55, r: 2.1, foot: 1.5, base: 0.4, floor: 5.7, top: 9.1, tip: 11.6 }
const T = TANK, f = T.foot
export const tankLegs = [[-f, -f], [f, -f], [-f, f], [f, f]].map(([dx, dz]) =>
  [[T.x + dx, T.base, T.z + dz], [T.x + dx, T.floor, T.z + dz]])
export const tankBraces = [f, -f].flatMap(dz => [
  [[T.x - f, 0.6, T.z + dz], [T.x + f, 3, T.z + dz]],
  [[T.x + f, 0.6, T.z + dz], [T.x - f, 3, T.z + dz]],
  [[T.x - f, 3, T.z + dz], [T.x + f, 3, T.z + dz]],
  [[T.x - f, 3, T.z + dz], [T.x + f, T.floor - 0.2, T.z + dz]],
  [[T.x + f, 3, T.z + dz], [T.x - f, T.floor - 0.2, T.z + dz]]
])
const platform = box(T.x - 1.75, T.x + 1.75, T.floor - 0.25, T.floor, T.z - 1.75, T.z + 1.75)
const tankParts = [
  ...tankLegs.map(([a, b]) => strut(a, b, 0.14)),
  ...tankBraces.map(([a, b]) => strut(a, b, 0.045)),
  platform,
  [...ring(T.x, T.floor, T.z, T.r), ...ring(T.x, T.top, T.z, T.r)],
  [...ring(T.x, T.top, T.z, T.r + 0.18), [T.x, T.tip, T.z]]
]

// The crew takes the roof off first, then one stave at a time, then the platform and the legs.
export const STAVES = 24
const span = (p, a, b) => Math.max(0, Math.min(1, (p - a) / (b - a)))
export function tankStage(p) {
  const roof = Math.round(STAVES * span(p, 0.06, 0.22)), staves = Math.floor(STAVES * span(p, 0.22, 0.68) + 1e-9)
  return {
    p, roof, staves,
    swing: p > 0.22 && p < 0.68 ? (STAVES * span(p, 0.22, 0.68)) % 1 : null,
    platform: p < 0.72,
    legs: 4 - Math.floor(4 * span(p, 0.74, 0.96) + 1e-9),
    pile: roof * 0.4 + staves + (p < 0.72 ? 0 : 4)
  }
}
const gone = (i, count) => (i - (STAVES - 3) + STAVES) % STAVES < count
export const staveGone = (i, stage) => gone(i, stage.staves)
export const roofGone = (i, stage) => gone(i, stage.roof)
export function stageParts(stage) {
  const low = ring(T.x, T.floor, T.z, T.r, STAVES), high = ring(T.x, T.top, T.z, T.r, STAVES), eave = ring(T.x, T.top, T.z, T.r + 0.18, STAVES)
  const parts = tankLegs.slice(0, stage.legs).map(([a, b]) => strut(a, b, 0.14))
  if (stage.legs > 3) parts.push(...tankBraces.map(([a, b]) => strut(a, b, 0.045)))
  if (stage.platform) parts.push(platform)
  for (let i = 0; i < STAVES; i++) {
    const j = (i + 1) % STAVES
    if (!staveGone(i, stage)) parts.push([low[i], low[j], high[j], high[i]])
    if (!roofGone(i, stage)) parts.push([eave[i], eave[j], [T.x, T.tip, T.z]])
  }
  return parts
}
export const PILE = { x0: 7.7, x1: 11.1, z0: 6, z1: 7 }
export const pileHeight = pieces => pieces * 0.021

export const LOFT = { width: 4.1, depth: 2.9, back: 3.3, front: 2.6, left: [2.3, 16.1, 20.4] }
export const loftWall = slot => ({ x0: LOFT.left[slot], x1: LOFT.left[slot] + LOFT.width, top: LOFT.back })
// A loft on the move is rolled out from the wall, along the roof and back in.
export function loftPlace({ slot, to }, progress) {
  if (progress === undefined || to === null) return { x: LOFT.left[slot], z: 0 }
  const ease = t => t * t * (3 - 2 * t)
  return {
    x: LOFT.left[slot] + (LOFT.left[to] - LOFT.left[slot]) * ease(span(progress, 0.2, 0.8)),
    z: 5.1 * (ease(span(progress, 0, 0.2)) - ease(span(progress, 0.8, 1)))
  }
}
export function loftParts({ x, z }) {
  const x1 = x + LOFT.width, z1 = z + LOFT.depth, { back, front } = LOFT
  return [[[x, 0, z], [x1, 0, z], [x, 0, z1], [x1, 0, z1], [x, back, z], [x1, back, z], [x, front, z1], [x1, front, z1]]]
}

export const CHIMNEY = { x: 25.2, z: 1.9, half: 0.62, top: 6.1 }
const C = CHIMNEY
export const chimneyParts = [box(C.x - C.half, C.x + C.half, 0, C.top, C.z - C.half, C.z + C.half),
  box(C.x - 0.78, C.x + 0.78, C.top - 0.55, C.top - 0.3, C.z - 0.78, C.z + 0.78)]
export const PIERS = tankLegs.map(([a]) => [a[0] - 0.36, a[0] + 0.36, 0, T.base, a[2] - 0.36, a[2] + 0.36])
export const pierParts = PIERS.map(p => box(...p))

// Washing on a line between the chimney and a post, when that stretch of roof is free.
export const LINE = { x0: 20.9, x1: C.x - C.half, y: 2.75, z: 2.4 }
// The cloth hangs from the line and swings from its lower edge.
export const washing = sway => [[0.35, 1.75, 1.55], [1.95, 3.1, 1.3]].map(([a, b, d], i) => {
  const w = 0.16 * Math.sin(sway + i * 1.3), z = LINE.z + 0.12 * Math.cos(sway * 0.7 + i)
  return [[LINE.x0 + a, LINE.y - 0.06, LINE.z], [LINE.x0 + b, LINE.y - 0.06, LINE.z], [LINE.x0 + b + w, LINE.y - d, z], [LINE.x0 + a + w, LINE.y - d, z]]
})

export const casterParts = (kind, slot) => kind === 'tank' ? tankParts : loftParts({ x: LOFT.left[slot], z: 0 })
export const casterCenter = (kind, slot) => kind === 'tank'
  ? [T.x, T.z]
  : [LOFT.left[slot] + LOFT.width / 2, LOFT.depth / 2]

// One enamelled lamp above the wall. Its cone meets the wall as a pointed arch and the roof as a disc.
export const LAMP = { x: 11.6, y: 11.45, z: 0.9 }
export function lampArch(spread) {
  const half = [], start = LAMP.z / spread
  for (let i = 0; i <= 24; i++) {
    const d = start + (LAMP.y - start) * (i / 24) ** 2
    half.push([Math.sqrt(Math.max(0, (spread * d) ** 2 - LAMP.z ** 2)), LAMP.y - d])
  }
  return [...half.map(([a, y]) => [LAMP.x + a, y, 0]), ...half.reverse().map(([a, y]) => [LAMP.x - a, y, 0])]
}
export const lampDisc = spread => ring(LAMP.x, 0, LAMP.z, LAMP.y * spread, 48).map(([x, y, z]) => [x, y, Math.max(0, z)])
export function lampOnRoof([x, y, z]) {
  const t = LAMP.y / (LAMP.y - Math.min(y, LAMP.y - 0.9))
  return [LAMP.x + (x - LAMP.x) * t, LAMP.z + (z - LAMP.z) * t]
}

// The painters work down the wall in five lanes, ten hours a day for three days.
export const LANES = 5
export function paintProgress(progress) {
  const hours = progress * 58, done = Math.min(1, (Math.floor(hours / 24) * 10 + Math.min(10, hours % 24)) / 30)
  const lane = Math.min(LANES - 1, Math.floor(done * LANES)), part = done * LANES - lane
  const width = (27.05 - WALL.paintLeft) / LANES
  const working = hours % 24 < 10
  return { lane, last: lane === LANES - 1, working, y: WALL.paintTop - 0.9 - (WALL.paintTop - 1.1) * Math.min(1, part), x0: WALL.paintLeft + lane * width, x1: WALL.paintLeft + (lane + 1) * width }
}
