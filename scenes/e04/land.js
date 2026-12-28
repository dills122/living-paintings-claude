// The lie of the land. No DOM, no engine: the world and the renderer both read this.
// Topology (levels, cells, owners, gates) is fixed. Only the drawn shape depends on aspect.

export const LEVELS = 17
const CELLS = [1, 2, 2, 3, 2, 3, 3, 2, 3, 3, 2, 3, 3, 2, 3, 2, 2]
export const VIEW = 900 // design height in units

export function hash(...parts) {
  let h = 2166136261
  for (const c of parts.join('/')) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909)
  return ((h ^ h >>> 16) >>> 0) / 2 ** 32
}
const lerp = (a, b, t) => a + (b - a) * t
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))

// Six farmhouses beside the stair. k is the level they stand at, s the offset (1 = edge of the fields).
export const HOUSES = [
  { k: 2.2, s: 1.13 }, { k: 4.2, s: -1.2 }, { k: 5.6, s: 1.24 },
  { k: 8.3, s: 1.27 }, { k: 11.2, s: -1.62 }, { k: 13.6, s: 1.45 }
]

// Where the keeper's gate sits on each level.
export const GATES = Array.from({ length: LEVELS }, (_, k) => 0.62 * Math.sin(k * 1.05 + 0.5))

export const FIELDS = []
for (let k = 0; k < LEVELS; k++) {
  const n = CELLS[k], cuts = [-1]
  for (let j = 1; j < n; j++) cuts.push(-1 + 2 * (j + (hash('cut', k, j) - 0.5) * 0.62) / n)
  cuts.push(1)
  for (let j = 0; j < n; j++) {
    const mid = (cuts[j] + cuts[j + 1]) / 2
    let owner = 0, best = Infinity
    HOUSES.forEach((h, i) => {
      const d = ((k - h.k) / 1.7) ** 2 + ((mid - h.s) * 0.9) ** 2
      if (d < best) { best = d; owner = i }
    })
    FIELDS.push({ id: FIELDS.length, k, j, s0: cuts[j], s1: cuts[j + 1], mid, first: j === 0, last: j === n - 1, owner })
  }
}
// Water passes field to field: each one is fed by the field above that overlaps it most.
for (const f of FIELDS) {
  let feed = -1, best = 0
  for (const g of FIELDS) if (g.k === f.k + 1) {
    const over = Math.min(f.s1, g.s1) - Math.max(f.s0, g.s0)
    if (over > best) { best = over; feed = g.id }
  }
  f.feed = feed
}

// The walk down the stair. Each level's gate opens into the field below it, so when that field
// is given up the keeper shifts to the nearest one still worked, and the whole path bends.
export function route(fields) {
  return GATES.map((s, k) => {
    if (!k) return s
    const row = FIELDS.filter(f => f.k === k - 1), kept = row.filter(f => fields[f.id].kept)
    if (!kept.length) return 1.03
    const reach = f => Math.max(f.s0 + 0.12 - s, s - f.s1 + 0.12, 0)
    const f = kept.reduce((a, b) => reach(b) < reach(a) ? b : a)
    return Math.min(f.s1 - 0.12, Math.max(f.s0 + 0.12, s))
  })
}

// Centre and half width of the stair, as fractions of the picture width, by level.
const KEYS = [0, 1, 2, 4, 6, 8, 10, 12, 14, 17]
const WIDE = [[.50, .74], [.55, .43], [.58, .32], [.57, .245], [.475, .21], [.385, .185], [.40, .165], [.50, .14], [.61, .11], [.67, .07]]
const TALL = [[.50, .82], [.49, .56], [.425, .355], [.545, .335], [.51, .31], [.43, .30], [.43, .28], [.52, .25], [.60, .21], [.64, .14]]
function table(rows, k, c) {
  k = clamp(k, 0, KEYS.at(-1))
  let i = 0
  while (i < KEYS.length - 2 && k > KEYS[i + 1]) i++
  const t = (k - KEYS[i]) / (KEYS[i + 1] - KEYS[i]), u = t * t * (3 - 2 * t)
  return lerp(rows[i][c], rows[i + 1][c], lerp(t, u, 0.6))
}

export function layout(aspect) {
  const W = VIEW * aspect
  const q = clamp((aspect - 0.46) / (1.78 - 0.46))
  // The nearest field is a pool of its own; the stair behind it shrinks by a sixth each step.
  const RATIO = 0.835, NEAR = 168, T1 = 99, BASE = 872
  const t = k => k < 1 ? lerp(NEAR, T1, k) : T1 * RATIO ** (k - 1)
  const Y = k => k < 1 ? BASE - NEAR * k : BASE - NEAR - T1 * (1 - RATIO ** (k - 1)) / (1 - RATIO)
  const centre = k => W * lerp(table(TALL, k, 0), table(WIDE, k, 0), q)
  const half = k => W * lerp(table(TALL, k, 1), table(WIDE, k, 1), q)
  const lipS = (k, s) => {
    const p = 0.7 + 0.4 * k, a = t(k) * (k < 1 ? 0.10 + 0.55 * k : 0.65) * lerp(0.6, 1, q)
    return Y(k) + a * (Math.sin(1.9 * s + p) + 0.42 * Math.sin(4.1 * s - 1.3 * p))
  }
  const lip = (k, x) => lipS(k, (x - centre(k)) / half(k))
  const xAt = (k, s) => centre(k) + half(k) * s

  const fields = FIELDS.map(f => {
    const { k } = f, n = k < 3 ? 64 : k < 8 ? 40 : 24
    const front = [], back = []
    const gap = Math.max(1, 0.026 * t(k)) / half(k)
    const thick = k ? 0.86 + 0.14 * hash('thick', f.id) : 0.98
    const lean = (hash('lean', f.id) - 0.5) * 0.3 * t(k)
    for (let i = 0; i <= n; i++) {
      const r = (1 - Math.cos(Math.PI * i / n)) / 2, m = 2 * r - 1
      const x = xAt(k, lerp(f.s0 + gap, f.s1 - gap, r))
      const outer = m < 0 ? f.first : f.last
      const e = Math.sqrt(Math.max(0, 1 - Math.abs(m) ** (outer && k ? 2.5 : 64)))
      const y0 = lip(k, x) - Math.max(1.2, 0.045 * t(k))
      const room = Math.max(0.35 * t(k), y0 - lip(k + 1, x) - (k ? 0.17 : 0.13) * t(k))
      front.push([x, y0 - room * 0.10 * (1 - e)])
      back.push([x + lean * r * (1 - r) * 4, y0 - room * thick * Math.max(e, 0.1)])
    }
    // Moons lie off the keeper's gate, so lantern and moon never sit on top of each other.
    let at = lerp(0.34, 0.66, hash('moon', f.id))
    const gate = (GATES[k] - f.s0) / (f.s1 - f.s0)
    if (k && gate > 0 && gate < 1 && Math.abs(at - gate) < 0.24) at = gate > 0.5 ? gate - 0.27 : gate + 0.27
    const c = Math.round(n * Math.acos(1 - 2 * at) / Math.PI)
    const h = front[c][1] - back[c][1], w = front[n][0] - front[0][0]
    return {
      ...f, front, back, t: t(k),
      box: { x0: front[0][0], x1: front[n][0], y0: Math.min(...back.map(p => p[1])), y1: Math.max(...front.map(p => p[1])) },
      moon: { x: front[c][0], y: lerp(back[c][1], front[c][1], k ? 0.43 + 0.1 * hash('my', f.id) : 0.42), r: Math.min(h * (k ? 0.37 : 0.36), w * 0.2) }
    }
  })
  return { W, q, t, Y, centre, half, lip, lipS, xAt, fields }
}
