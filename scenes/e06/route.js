// Shared geometry of the pass. Pure functions, used by the world and the painter.
// q runs along the route: 0 is the far valley, 1 is where the path drops out of sight.
export const FAR = 64
export const NEAR = 5
export const depth = q => FAR * (NEAR / FAR) ** q

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

const knots = [[0, .30], [.14, .56], [.30, .82], [.45, .93], [.60, .80], [.74, .54], [.88, .25], [1, 0], [1.15, -.42], [1.3, -1]]
export function curve(points, x) {
  let i = 0
  while (i < points.length - 2 && x > points[i + 1][0]) i++
  const [x1, y1] = points[i], [x2, y2] = points[i + 1]
  const [x0, y0] = points[i - 1] ?? [2 * x1 - x2, 2 * y1 - y2]
  const [x3, y3] = points[i + 2] ?? [2 * x2 - x1, 2 * y2 - y1]
  const t = clamp((x - x1) / (x2 - x1)), h = x2 - x1
  const m1 = (y2 - y0) / (x2 - x0) * h, m2 = (y3 - y1) / (x3 - x1) * h
  return (2 * t ** 3 - 3 * t * t + 1) * y1 + (t ** 3 - 2 * t * t + t) * m1 +
    (3 * t * t - 2 * t ** 3) * y2 + (t ** 3 - t * t) * m2
}

const inner = cairns => cairns.filter(c => c.q < .98).sort((a, b) => a.q - b.q)
export const natural = q => curve(knots, q)
const bend = (q, line) => curve([[0, 0], ...line.map(c => [c.q, c.off]), [1, 0], [1.3, 0]], Math.min(q, 1.3))

// Sideways position of the path. It runs true from marker to marker. Across a wide gap
// people guess, so each one swings out to their own side (strand, -1 to 1).
export function lateral(q, cairns, strand = 0) {
  const line = inner(cairns), stops = [0, ...line.map(c => c.q), 1]
  let i = 0
  while (i < stops.length - 2 && q > stops[i + 1]) i++
  const wide = stops[i + 1] - stops[i], t = clamp((q - stops[i]) / wide)
  return natural(q) + bend(q, line) + strand * .13 * smooth(.15, .34, wide) * Math.sin(Math.PI * t) ** 1.5
}

// A traveler's own line, including the spot where they stop when lost.
export function track(data, q, cairns) {
  const lost = data.pauses.find(p => p.build !== undefined), usual = lateral(q, cairns, data.strand)
  if (!lost) return usual
  const pull = Math.exp(-(((q - lost.q) / .05) ** 2))
  return usual + (natural(q) + lost.build - usual) * pull
}

// Where a traveler is at a given progress. They pause to lay a stone, and stop when lost.
export function walk({ from, to, pauses }, progress) {
  const rest = pauses.reduce((sum, p) => sum + p.share, 0)
  let q = from, used = 0
  const pace = (to - from) / (1 - rest)
  for (const p of pauses) {
    const arrive = used + (p.q - q) / pace
    if (progress < arrive) return { q: q + (progress - used) * pace, resting: null }
    if (progress < arrive + p.share) return { q: p.q, resting: p, rested: (progress - arrive) / p.share }
    q = p.q
    used = arrive + p.share
  }
  return { q: q + (progress - used) * pace, resting: null }
}
