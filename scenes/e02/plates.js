// Silhouettes drawn in code: the ship from a small 3D hull model, the headland and its houses, the near shore.
import { PARTS, PANELS, STRAKES, HOUSE, PLOTS } from './ship.js'

export const hash = (...k) => {
  let n = 2166136261
  for (const c of k.join('|')) n = Math.imul(n ^ c.charCodeAt(0), 16777619)
  n ^= n >>> 15; n = Math.imul(n, 2246822507); n ^= n >>> 13
  return (n >>> 0) / 2 ** 32
}
const mix = (a, b, t) => a + (b - a) * t
const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t) }

// ---- Hull model. u runs stern to bow, v keel to rail, side is +1 toward the viewer.
// Successive wrecks differ in length, rig, lean and where the gale leaves them.
const HULLS = [
  { len: 54, masts: [[0.17, 0.70], [0.47, 0.93], [0.79, 0.86]], heel: -0.115, turn: 0, dx: 0, dz: 0 },
  { len: 47, masts: [[0.20, 0.50], [0.52, 0.80], [0.80, 0.88]], heel: 0.10, turn: 0.10, dx: -5, dz: 9 },
  { len: 60, masts: [[0.15, 0.82], [0.44, 0.98], [0.76, 0.94]], heel: -0.05, turn: -0.07, dx: 2, dz: 12 },
  { len: 50, masts: [[0.22, 0.62], [0.50, 0.98], [0.82, 0.70]], heel: -0.17, turn: 0.05, dx: -3, dz: 5 }
]
let LEN = 54, MASTS = []
/** The layout with one particular hull in its berth. */
export function berth(L, hull) {
  const h = HULLS[hull % HULLS.length], s = L.ship
  return { ...L, len: h.len, masts: h.masts, ship: { ...s, x: s.x + h.dx, z: s.z + h.dz, turn: s.turn + h.turn, heel: h.heel } }
}
const railAt = u => 11.4 + 4.6 * Math.pow(Math.max(0, 1 - u / 0.42), 1.6) + 2.4 * Math.pow(Math.max(0, (u - 0.7) / 0.3), 1.7)
const beamAt = u => 7.2 * (u < 0.32 ? mix(0.66, 1, smooth(u / 0.32)) : u > 0.7 ? Math.sqrt(Math.max(0, 1 - ((u - 0.7) / 0.3) ** 2)) : 1)
function hullPoint(u, v, side) {
  const fine = 0.34 + 1.5 * Math.max(0, 1 - u / 0.24) + 1.0 * Math.max(0, (u - 0.72) / 0.28)
  const tumble = 1 - 0.13 * smooth((v - 0.62) / 0.4)
  const rake = u < 0.12 ? -2.0 * (1 - u / 0.12) * smooth((v - 0.4) / 0.6) : 0
  const flare = u > 0.8 ? 3 * ((u - 0.8) / 0.2) * v : 0
  return [u * LEN + rake + flare, v * railAt(u), side * beamAt(u) * Math.pow(Math.max(0, v), fine) * tumble]
}

export function shipCamera(L) {
  const { f, cx, hz, eye } = L, { x, z, turn, heel, trim } = L.ship
  const c = Math.cos(turn), s = Math.sin(turn), ch = Math.cos(heel), sh = Math.sin(heel), ct = Math.cos(trim), st = Math.sin(trim)
  // Local (along, up, abeam) to painting pixels.
  return ([a, h, b]) => {
    const h1 = h * ch - b * sh, b1 = b * ch + h * sh
    const a1 = a * ct - h1 * st, h2 = h1 * ct + a * st
    const X = x - a1 * c - b1 * s, Z = z + a1 * s - b1 * c
    return [cx + f * X / Z, hz + f * (eye - h2) / Z, f / Z]
  }
}

function poly(g, pts, fill) {
  g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath()
  g.fillStyle = fill; g.fill()
}
function line(g, pts, width, color) {
  g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))
  g.lineWidth = width; g.strokeStyle = color; g.stroke()
}
// Edge light follows whatever is in the sky; without moon or day the edges sink back.
let shine = 1
export const setShine = v => { shine = v }
const rim = (r, g, b, a) => `rgba(${r},${g},${b},${a * shine})`
const mid = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)]
const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`

/** The stern face, shared by the ship and by the house it becomes. P maps (-1..1, 0..1) to pixels. */
export function gallery(g, e, P, px, { lit, rows = 2, bright = 1, pane = '#2b3a40' }) {
  poly(g, [P(-1, 0), P(-1.03, 0.55), P(-1, 0.86), P(-0.62, 1.02), P(0, 1.09), P(0.62, 1.02), P(1, 0.86), P(1.03, 0.55), P(1, 0)], '#14191d')
  for (const y of [0.16, 0.47, 0.8]) line(g, [P(-1.03, y), P(1.03, y)], px * 0.24, '#38423f')
  line(g, [P(-1, 0.86), P(-0.62, 1.02), P(0, 1.09), P(0.62, 1.02), P(1, 0.86)], px * 0.26, rim(120, 136, 128, 0.62))
  // Carved work: pilasters between the lights and a worn crest above them.
  for (let i = 0; i <= 6; i++) line(g, [P(-0.96 + i * 0.32, 0.17), P(-0.96 + i * 0.32, 0.8)], px * 0.12, '#2c3534')
  for (let i = 0; i < 9; i++) { const x = -0.6 + i * 0.15, c = P(x, 0.9 + 0.06 * Math.cos(x * 2.2)); g.beginPath(); g.arc(c[0], c[1], px * 0.24, 0, 7); g.fillStyle = i % 2 ? '#222b2a' : '#1a2222'; g.fill() }
  const n = 6
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
    const x0 = -0.9 + i * 1.8 / n + 0.055, x1 = x0 + 1.8 / n - 0.11, y0 = r ? 0.53 : 0.22, y1 = y0 + 0.21
    const a = lit(r, i)
    const quad = [P(x0, y0), P(x0, y1), P(x1, y1), P(x1, y0)]
    poly(g, quad, a > 0 ? rgb(mix(30, 255, a), mix(24, 178, a), mix(20, 84, a)) : pane)
    if (a > 0) poly(e, quad, rgb(255 * a * bright, 0, 0))
    line(g, [P((x0 + x1) / 2, y0), P((x0 + x1) / 2, y1)], px * 0.1, '#14191d')
    line(g, [P(x0, (y0 + y1) / 2), P(x1, (y0 + y1) / 2)], px * 0.1, '#14191d')
  }
}


export function drawShip(g, e, L, where, lampOn) {
  LEN = L.len; MASTS = L.masts.map(([u, k]) => ({ u, k }))
  const at = shipCamera(L), on = new Set()
  PARTS.forEach((p, i) => { if (where[i] === 's') on.add(p.kind + p.a + p.b) })
  const has = (k, a = 0, b = 0) => on.has(k + a + b), ink = '#080c10'
  g.lineCap = 'round'; g.lineJoin = 'round'
  const U = p => p / PANELS, V = s => s / STRAKES
  const panel = (p, s, side) => {
    const pts = []
    for (let i = 0; i <= 4; i++) pts.push(at(hullPoint(mix(U(p), U(p + 1), i / 4) + (i === 4 ? 0.0015 : 0), V(s), side)))
    for (let i = 4; i >= 0; i--) pts.push(at(hullPoint(mix(U(p), U(p + 1), i / 4) + (i === 4 ? 0.0015 : 0), V(s + 1) + 0.004, side)))
    return pts
  }
  const gone = 1 - on.size / PARTS.length
  const ribs = (side, color, w, n) => {
    for (let i = 0; i <= n; i++) {
      const u = 0.012 + i / n * 0.965, pts = [], snapped = hash('snap', i, side) < 0.3 * gone ? 0.45 : 0
      const top = 1.02 - (0.24 * hash('rib', i, side) + snapped * hash('snap2', i, side)) * gone - (side < 0 ? 0.3 * gone * gone : 0)
      for (let j = 0; j <= 12; j++) pts.push(at(hullPoint(u, top * j / 12, side)))
      line(g, pts, w * pts[6][2], color)
    }
  }
  // Far side, seen from within, then decks and masts, then the near side.
  for (let s = 0; s < STRAKES; s++) for (let p = 0; p < PANELS; p++) if (has('plank', p, s)) poly(g, panel(p, s, -1), '#0c1216')
  ribs(-1, gone > 0.6 ? 'rgba(17,26,29,0.62)' : '#0d1417', 0.34, 19)
  if (has('deck', 1)) poly(g, [at(hullPoint(0.02, 0.86, -1)), at(hullPoint(0.62, 0.8, -1)), at(hullPoint(0.62, 0.8, 1)), at(hullPoint(0.02, 0.86, 1))], '#0b1013')
  if (has('deck', 0)) for (const v of [0.42, 0.64]) {
    const pts = []
    for (let i = 0; i <= 10; i++) pts.push(at(hullPoint(0.03 + i * 0.092, v, 0.98)))
    line(g, pts, pts[5][2] * 0.5, '#0b1013')
  }
  line(g, [at([-1, 0, 0]), at([LEN * 0.97, 0, 0])], at([20, 0, 0])[2] * 1.1, '#070b0d')

  // Masts, spars and what is left of the rigging.
  const rimlight = rim(150, 172, 166, 0.55)
  const mastTop = m => has('spar', m, 2) ? 45 : has('spar', m, 1) ? 34.5 : has('spar', m, 0) ? 20.5 : 0
  const stick = (m, h) => [MASTS[m].u * LEN - 0.028 * h, railAt(MASTS[m].u) * 0.85 + h * MASTS[m].k, 0]
  const pole = (a, b, wa, wb) => {
    const p = at(a), q = at(b), n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const nx = -(q[1] - p[1]) / n, ny = (q[0] - p[0]) / n, A = wa * p[2] / 2, B = wb * q[2] / 2
    poly(g, [[p[0] + nx * A, p[1] + ny * A], [q[0] + nx * B, q[1] + ny * B], [q[0] - nx * B, q[1] - ny * B], [p[0] - nx * A, p[1] - ny * A]], ink)
    const s = nx > 0 ? 1 : -1
    line(g, [[p[0] + s * nx * A * 0.8, p[1] + s * ny * A * 0.8], [q[0] + s * nx * B * 0.8, q[1] + s * ny * B * 0.8]], Math.max(0.5, 0.09 * p[2]), rimlight)
  }
  for (const m of [2, 1, 0]) {
    const top = mastTop(m), M = MASTS[m], k = M.k
    if (!top) { if (has('deck', 1) || on.size) pole(stick(m, -9), stick(m, 1.5), 1.1, 1); continue }
    const rope = (a, b, w = 0.1, sag = 0) => {
      const p = at(a), q = at(b), pts = []
      for (let i = 0; i <= 10; i++) pts.push([mix(p[0], q[0], i / 10), mix(p[1], q[1], i / 10) + sag * Math.sin(Math.PI * i / 10)])
      line(g, pts, Math.max(0.55, w * p[2]), 'rgba(8,12,16,0.82)')
    }
    const foot = MASTS[m].u * LEN
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) rope(hullPoint((foot - 5 + i * 1.25 + 0.001) / LEN, 0.9, side), stick(m, 19.4), 0.1)
      if (side > 0) for (let r = 1; r < 9; r++) {
        const a = at(hullPoint((foot - 5) / LEN, 0.9, side)), b = at(hullPoint((foot + 2.5) / LEN, 0.9, side)), c = at(stick(m, 19.4)), t = r / 9.5
        line(g, [[mix(a[0], c[0], t), mix(a[1], c[1], t)], [mix(b[0], c[0], t), mix(b[1], c[1], t)]], 0.6, 'rgba(8,12,16,0.6)')
      }
      if (top > 21) for (let i = 0; i < 4; i++) rope([stick(m, 20)[0] - 2 + i, stick(m, 20)[1], side * 2.4], stick(m, 33.6), 0.08)
      if (top > 35) for (let i = 0; i < 2; i++) rope([stick(m, 34)[0] - 1 + i, stick(m, 34)[1], side * 1.4], stick(m, 43.6), 0.07)
      if (top > 21) rope(hullPoint((foot - 6.5) / LEN, 0.95, side), stick(m, top > 35 ? 43 : 33.5), 0.07)
    }
    // Stays run forward to the next mast or the bowsprit.
    const head = m === 2 ? (has('bowsprit') ? [LEN + 15, railAt(1) + 6.5, 0] : hullPoint(0.99, 1, 0)) : stick(m + 1, 1)
    rope(stick(m, 19.6), head, 0.13)
    if (top > 21) rope(stick(m, 33.8), m === 2 ? [LEN + 9, railAt(1) + 4.2, 0] : stick(m + 1, Math.min(18, mastTop(m + 1) || 2)), 0.09, 5)
    if (top > 35) rope(stick(m, 44), m === 2 ? head : stick(m + 1, Math.min(33, mastTop(m + 1) || 2)), 0.08, 7)
    pole(stick(m, -9), stick(m, 20.5), 1.15, 0.86)
    if (top > 21) pole(stick(m, 17.6), stick(m, 34.5), 0.74, 0.5)
    if (top > 35) pole(stick(m, 32.6), stick(m, 45), 0.42, 0.18)
    const t0 = at(stick(m, 18.4)); poly(g, [[-1.7, 0], [1.7, 0], [1.2, -0.7], [-1.2, -0.7]].map(([a, b]) => [t0[0] + a * t0[2], t0[1] + b * t0[2]]), ink)
    // Yards, one of them cockbilled, with rags of furled sail.
    ;[[14, 11.5], [27.5, 8.6], [39.5, 5.6]].forEach(([h, half], y) => {
      if (!has('yard', m, y)) return
      const c = stick(m, h), tilt = (hash('tilt', m, y) - 0.42) * (y === 1 && m === 2 ? 0.75 : 0.2), brace = 0.28 + 0.3 * hash('brace', m, y)
      const end = s => [c[0] + s * half * k * Math.sin(brace), c[1] + s * half * k * tilt, s * half * k * Math.cos(brace)]
      pole(end(-1), end(0), 0.2, 0.52); pole(end(0), end(1), 0.52, 0.2)
      const A = at(end(-0.86)), B = at(end(0.86)), rag = [A]
      for (let i = 0; i <= 18; i++) { const q = i / 18; rag.push([mix(A[0], B[0], q), mix(A[1], B[1], q) + A[2] * (0.25 + 0.75 * Math.sin(Math.PI * q) * (0.45 + 0.9 * hash('rag', m, y, i)))]) }
      rag.push(B); poly(g, rag, '#0a0f13')
      rope(end(-0.95), stick(m, h + 6), 0.07); rope(end(0.95), stick(m, h + 6), 0.07)
    })
  }
  if (has('bowsprit')) pole([LEN * 0.93, railAt(0.95) * 0.92, 0], [LEN + 16, railAt(1) + 7, 0], 1, 0.3)
  if (has('figure')) { const p = at([LEN + 3.6, railAt(1) * 0.72, 0]); g.beginPath(); g.ellipse(p[0], p[1], p[2] * 0.6, p[2] * 1.7, 0.5, 0, 7); g.fillStyle = ink; g.fill() }

  ribs(1, '#0a0f12', 0.52, 24)
  if (gone > 0.5) {
    // Bare frame: stem, sternpost, keelson and the few beams nobody could shift.
    const w = at([20, 0, 0])[2]
    line(g, [at([-1.2, 0, 0]), at([-0.4, 8, 0]), at([-1.6, 15.5, 0])], w * 1.0, ink)
    line(g, [at([LEN * 0.97, 0, 0]), at([LEN + 1.2, 6, 0]), at([LEN + 3.6, 13.4, 0])], w * 0.95, ink)
    for (const u of [0.16, 0.31, 0.44, 0.60, 0.74]) line(g, [at(hullPoint(u, 0.52, 1)), at(hullPoint(u, 0.50, -1))], w * 0.5, ink)
    const rail = []; for (let i = 0; i <= 12; i++) rail.push(at(hullPoint(0.30 + i * 0.045, 0.36, 1.0))); line(g, rail, w * 0.55, '#0a0f12')
  }
  for (let s = 0; s < STRAKES; s++) for (let p = 0; p < PANELS; p++) {
    if (!has('plank', p, s)) continue
    const tone = 0.9 + 0.2 * hash('tone', p, s), up = 0.55 + 0.75 * s / STRAKES
    poly(g, panel(p, s, 1), rgb(15 * tone * up, 20 * tone * up, 23 * tone * up))
    // Seams, weed on the lower strakes and the pale wale lines.
    for (const f of [0.33, 0.66]) {
      const pts = []
      for (let i = 0; i <= 4; i++) pts.push(at(hullPoint(mix(U(p), U(p + 1), i / 4), V(s + f), 1)))
      line(g, pts, 0.7, 'rgba(4,6,8,0.7)')
    }
    if (s === 3 || s === 5) {
      const pts = []
      for (let i = 0; i <= 4; i++) pts.push(at(hullPoint(mix(U(p), U(p + 1), i / 4), V(s + 0.98), 1)))
      line(g, pts, pts[2][2] * 0.26, rim(84, 96, 90, 0.28))
    }
    if ((s === 3 || s === 5) && p > 0 && p < 11) for (const k of [0.3, 0.8]) {
      const a = at(hullPoint(U(p + k), V(s + 0.3), 1)), b = at(hullPoint(U(p + k + 0.2), V(s + 0.78), 1))
      g.fillStyle = '#030507'; g.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))
    }
  }
  // Moonlight on whatever rail survives.
  for (let p = 0; p < PANELS; p++) if (has('plank', p, STRAKES - 1)) {
    const pts = []
    for (let i = 0; i <= 4; i++) pts.push(at(hullPoint(mix(U(p), U(p + 1), i / 4), 1.005, 1)))
    line(g, pts, pts[2][2] * 0.2, rim(158, 178, 170, 0.7))
  }
  // The stern. Until the gallery goes, a watchman's lamp burns behind its glass.
  const T = (x, y) => at([-2.2 * smooth(y) - 0.2, railAt(0) * (0.42 + 0.62 * y), x * beamAt(0) * (1 - 0.1 * y)])
  if (has('gallery')) {
    const w = at([0, 0, 0])[2]
    poly(g, [T(-0.98, 0), T(0.98, 0), at(hullPoint(0.004, 0.2, 1)), at(hullPoint(0.004, 0.02, 1)), at(hullPoint(0.004, 0.2, -1))], '#090d10')
    gallery(g, e, T, w, { lit: (r, i) => lampOn ? (r === 1 ? [0.10, 0.2, 0.5, 1, 0.86, 0.34][i] : [0, 0, 0, 0.07, 0.04, 0][i]) : 0 })
    // Quarter gallery on the near side, tying the stern into the hull.
    const Q = (u, v) => at(hullPoint(u, v, 1.06))
    poly(g, [Q(0.0, 0.43), Q(0.05, 0.5), Q(0.082, 0.56), Q(0.082, 0.9), Q(0.05, 0.99), Q(0.0, 1.0)], '#10161a')
    for (const [v, a] of [[0.55, 0], [0.76, 0.3]]) for (const u of [0.012, 0.045]) {
      const pane = [Q(u, v), Q(u + 0.024, v + 0.01), Q(u + 0.024, v + 0.13), Q(u, v + 0.13)], glow = lampOn && u < 0.03 ? a : 0
      poly(g, pane, glow ? rgb(120, 82, 42) : '#1c272c');
      for (const f of [0.33, 0.66]) line(g, [mid(pane[0], pane[3], f), mid(pane[1], pane[2], f)], w * 0.09, '#10161a')
      line(g, [mid(pane[0], pane[1], 0.5), mid(pane[3], pane[2], 0.5)], w * 0.09, '#10161a'); if (glow) poly(e, pane, rgb(255 * glow, 0, 0))
    }
    line(g, [Q(0, 0.72), Q(0.082, 0.74)], w * 0.2, '#38423f'); line(g, [Q(0, 1.0), Q(0.05, 0.99), Q(0.082, 0.9)], w * 0.16, rim(112, 128, 120, 0.55))
    // Three dead stern lanterns on the taffrail.
    for (const x of [-0.62, 0, 0.62]) {
      const p = T(x, x ? 1.02 : 1.09), k = w * (x ? 0.42 : 0.56)
      line(g, [p, [p[0] + k * 0.25, p[1] - k * 1.5]], k * 0.22, ink)
      poly(g, [[-0.5, -1.5], [-0.72, -2.7], [0, -3.5], [0.72, -2.7], [0.5, -1.5]].map(([a, b]) => [p[0] + k * (0.25 + a), p[1] + k * b]), ink)
    }
  }
}

/** Where the hull meets the sand, as [x, y] at the stern and at the bow. */
export const waterline = L => { const at = shipCamera(L); return [at([-6, BURIED + 6 * 0.03, 0]), at([L.len + 5, BURIED, 0])] }
const BURIED = 1.9
/** What is left of an earlier wreck: rib ends standing out of the sand, lower with every hull since. */
export function drawKeel(g, L, hull, since) {
  LEN = L.len
  const at = shipCamera(L), high = [0, 0.62, 0.40, 0.27][since] ?? 0.2
  g.lineCap = 'round'
  for (const side of [-1, 1]) for (let i = 0; i <= 15; i++) {
    const u = 0.02 + i / 15 * 0.95, top = high * (0.45 + 0.75 * hash('stump', hull, i, side)), pts = []
    if (hash('lost', hull, i, side) < 0.12 * since) continue
    for (let j = 0; j <= 8; j++) pts.push(at(hullPoint(u, 0.02 + top * j / 8, side)))
    line(g, pts, 0.5 * pts[4][2], side > 0 ? '#070b0e' : '#0b1114')
    line(g, pts.slice(5).map(p => [p[0] + 0.16 * p[2], p[1]]), Math.max(0.5, 0.08 * pts[4][2]), rim(140, 162, 156, 0.4))
  }
}
export function bury(g, L) {
  const [a, b] = waterline(L), n = 60, pts = []
  for (let i = -8; i <= n + 8; i++) {
    const t = i / n
    pts.push([mix(a[0], b[0], t), mix(a[1], b[1], t) + 5 * (hash('scour', i >> 2) - 0.5) + 1.6 * (hash('grain', i) - 0.5)])
  }
  g.globalCompositeOperation = 'destination-out'
  poly(g, [...pts, [pts.at(-1)[0], L.h], [pts[0][0], L.h]], '#000')
  g.globalCompositeOperation = 'source-over'
}

// ---- The headland. Built in its own frame, 700 wide, 360 high, foot at the origin.
export const HILL = [[-120, 9], [-60, 3], [0, -3], [28, -12], [64, -20], [96, -46], [128, -58], [170, -66], [206, -104], [236, -136], [284, -152], [330, -176], [372, -222], [420, -246], [500, -262], [580, -286], [680, -296], [860, -302]]
export function hillY(x) {
  let i = 1
  while (i < HILL.length - 1 && HILL[i][0] < x) i++
  const [a, b] = [HILL[i - 1], HILL[i]]
  return mix(a[1], b[1], Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))))
}
// Plots in order of building: first along the skyline from the landing, then down the slope below it. [x, drop]
const SITES = [[88, 0], [140, 0], [192, 0], [330, 0], [232, 54], [296, 54], [362, 54], [428, 54], [494, 54], [556, 54],
  [290, 108], [356, 108], [422, 108], [488, 108], [552, 108], [360, 160], [440, 160], [522, 160]].slice(0, PLOTS)
// The best places on the ridge are kept for the ships' own faces.
const FACES = [[400, 0], [262, 0], [520, 0]], BEACON = 462

const footing = (L, x, drop) => { const { kx } = L.hill, y = hillY(x); return [x * kx, y + 8 + drop * (0.35 + 0.65 * Math.min(1, -y / 200))] }
const toPainting = (L, [x, y]) => [L.hill.x + x * L.hill.s, L.hill.y + y * L.hill.s]
/** The lane runs just under the skyline. t is 0 at the landing. */
export const laneAt = (L, t) => toPainting(L, footing(L, 8 + 552 * t, 12))
export const laneEnd = state => Math.min(1, 0.14 + state.houses.length * 0.075)

/** Every building with its plot, back to front. */
export function village(state) {
  let faces = 0, n = 0
  const jobs = state.houses.map((h, i) => h.kind === 'gallery' ? { h, i, plot: FACES[faces++ % FACES.length] }
    : h.kind === 'beacon' ? { h, i, plot: [BEACON, 0] } : { h, i, plot: SITES[n++ % SITES.length] })
  return jobs.sort((a, b) => a.plot[1] - b.plot[1])
}
/** Chimneys in use, for smoke. */
export const chimneys = (L, state) => village(state).filter(({ h }) => h.kind !== 'beacon' && h.n >= (h.kind === 'gallery' ? 1 : HOUSE)).map(({ h, i, plot }) => {
  const k = L.hill.hs, [x, y] = footing(L, ...plot)
  return h.kind === 'gallery' ? toPainting(L, [x + 58 * k, y - 84 * k]) : toPainting(L, [x + 9 * k, y - (46 + (h.n >= 2 * HOUSE ? 20 : 0)) * k])
})

/** lit(i) gives the lamp strength of house i, 0 to 1. */
export function drawHill(g, e, L, state, lit) {
  const { x: ox, y: oy, s, kx, hs } = L.hill, hy = x => hillY(x / kx)
  g.save(); g.translate(ox, oy); g.scale(s, s)
  e.save(); e.translate(ox, oy); e.scale(s, s)
  const grad = g.createLinearGradient(0, -300, 0, 20)
  grad.addColorStop(0, '#070c0e'); grad.addColorStop(0.55, '#070b0b'); grad.addColorStop(1, '#040607')
  g.beginPath(); g.moveTo(-120 * kx, 10)
  for (let x = -120 * kx; x <= 860; x += 4) g.lineTo(x, hy(x) - 3.4 * hash('turf', x | 0) - 5 * hash('tuft', x >> 4))
  g.lineTo(860, 10); g.closePath(); g.fillStyle = grad; g.fill()
  for (let i = 0; i < 520; i++) {
    const x = -20 + 860 * hash('mark', i), d = Math.pow(hash('depth', i), 1.4), y = mix(hy(x) + 5, 12, d), len = 8 + 26 * hash('len', i)
    line(g, [[x, y], [x + len * 0.6, y - len * (0.1 + 0.25 * hash('slope', i))]], 2 + 4 * hash('w', i), i % 3 ? 'rgba(48,60,54,0.055)' : 'rgba(1,2,3,0.22)')
  }
  // The lane is only as long as the village, and paler the more has gone up it.
  const lane = [], far = laneEnd(state)
  for (let i = 0; i <= 40; i++) lane.push(footing(L, 8 + 552 * far * i / 40, 12))
  line(g, lane, 4, `rgba(120,128,112,${0.10 + 0.22 * Math.min(1, state.houses.length / 14)})`)

  for (const { h, i, plot } of village(state)) {
    const [x, y] = footing(L, ...plot), on = lit(i)
    g.save(); g.translate(x, y); g.scale(hs, hs); e.save(); e.translate(x, y); e.scale(hs, hs)
    if (h.kind === 'beacon') {
      line(g, [[0, 4], [0, -92]], 3.4, '#070b0e'); line(g, [[-17, -72], [17, -72]], 2.2, '#070b0e')
      for (const d of [-22, 22]) line(g, [[d, 4], [0, -72]], 0.9, '#070b0e')
      if (on) { e.fillStyle = 'rgb(0,235,0)'; e.beginPath(); e.arc(0, -97, 4, 0, 7); e.fill() }
      g.fillStyle = on ? '#ffcf85' : '#10171a'; g.beginPath(); g.arc(0, -97, 4, 0, 7); g.fill()
    } else if (h.kind === 'gallery') {
      // The stern itself, the same drawing that stood on the ship, now the front of a hall.
      const P = (a, b) => [a * 43, 2 - b * 80]
      poly(g, [P(0.9, 0), P(1.75, 0), P(1.75, 0.70), P(1.1, 0.98), P(0.4, 1.05)], '#0a0f12')
      line(g, [P(0.45, 1.06), P(1.1, 0.985), P(1.76, 0.71)], 2, rim(140, 160, 152, 0.5))
      g.fillStyle = '#080c0e'; g.fillRect(55, -88, 7, 18)
      const wave = Math.floor(on * 2 + 0.01)
      gallery(g, greenOf(e), P, 8, { lit: (r, k) => on ? (wave ? 0.62 + 0.38 * hash('lamp', i, r, k) : r === 1 && k === 3 ? 0.9 : 0) : 0 })
      for (const a of [-0.62, 0, 0.62]) { const p = P(a, a ? 1.02 : 1.09); line(g, [p, [p[0], p[1] - 7]], 1.6, '#080c10'); poly(g, [[-3, -6], [-4, -12], [0, -16], [4, -12], [3, -6]].map(q => [p[0] + q[0], p[1] + q[1]]), '#080c10') }
    } else {
      const k = Math.min(1, h.n / HOUSE), tall = h.n > HOUSE ? 20 * Math.min(1, (h.n - HOUSE) / HOUSE) : 0
      const w = 20 + 4 * hash('w', i), hh = 20 + 3 * hash('h', i) + tall, roof = 14 + 4 * hash('r', i)
      if (k < 1) {
        // Going up: ship's ribs for a frame, planked as far as the loads have reached.
        for (const a of [-1, -0.5, 0, 0.5, 1]) line(g, [[a * w, 2], [a * w, -hh]], 2.4, '#0b1012')
        line(g, [[-w, -hh], [0, -hh - roof], [w, -hh]], 2.2, '#0b1012')
        line(g, [[-w, -hh], [w, -hh]], 1.2, rim(140, 160, 152, 0.35))
      }
      const c = hash('c', i), up = hh * Math.min(1, k * 1.1)
      g.fillStyle = rgb(15 + 6 * c, 20 + 6 * c, 22 + 5 * c); g.fillRect(-w, -up, 2 * w, up + 2)
      // Hull planking still shows its seams and pale wale.
      for (let r = 1; r * 5 < up; r++) line(g, [[-w, -r * 5], [w, -r * 5]], 0.7, 'rgba(4,6,8,0.7)')
      if (up > 9) line(g, [[-w, -7], [w, -7]], 1.6, rim(110, 124, 116, 0.45))
      if (k >= 1) {
        const edge = rim(158, 178, 170, 0.62)
        if (h.kind === 'boat') {
          g.beginPath(); g.moveTo(-w - 6, -hh + 2); g.bezierCurveTo(-w * 0.8, -hh - roof * 1.8, w * 0.8, -hh - roof * 1.8, w + 6, -hh + 2); g.closePath(); g.fillStyle = '#090d10'; g.fill()
          g.beginPath(); g.moveTo(-w * 0.75, -hh - roof * 0.85); g.bezierCurveTo(-w * 0.4, -hh - roof * 1.42, w * 0.4, -hh - roof * 1.42, w * 0.85, -hh - roof * 0.75); g.lineWidth = 1.8; g.strokeStyle = edge; g.stroke()
        } else {
          poly(g, [[-w - 4, -hh + 2], [-w * 0.55, -hh - roof], [w * 0.6, -hh - roof], [w + 4, -hh + 2]], '#090d10')
          line(g, [[-w - 4, -hh + 2], [-w * 0.55, -hh - roof], [w * 0.6, -hh - roof]], 1.7, edge)
        }
        g.fillStyle = '#070b0d'; g.fillRect(6, -hh - roof - 8, 6, 12)
        // Gunports for windows.
        for (let f = 0; f < (tall > 15 ? 2 : 1); f++) for (const [j, a] of [-0.68, -0.13, 0.42].entries()) {
          const glow = on * (0.62 + 0.38 * hash('glow', i, j, f)), at = [a * w, -hh + 5 + f * 20, 6.4, 8.4]
          g.fillStyle = glow ? rgb(255 * glow, 176 * glow, 88 * glow) : '#05080a'; g.fillRect(...at)
          if (glow) { e.fillStyle = rgb(0, 235 * glow, 0); e.fillRect(...at) }
        }
      }
    }
    g.restore(); e.restore()
  }
  // Loads waiting at the landing.
  state.stack.forEach((part, i) => {
    const row = Math.floor(i / 4), y = 0 - row * 5, x = 6 + (i % 4) * 11 * kx + row * 5
    line(g, [[x, y], [x + (44 - row * 3) * hs, y - 3.4]], 4, ['#1a2120', '#0c1111', '#28302e'][part % 3])
  })
  g.restore(); e.restore()
}
// Windows on the hill go to the second light channel so they mirror from the hill foot.
const greenOf = e => new Proxy(e, {
  set: (t, k, v) => { t[k] = k === 'fillStyle' ? v.replace(/rgba\((\d+),\d+/, 'rgba(0,$1') : v; return true },
  get: (t, k) => typeof t[k] === 'function' ? t[k].bind(t) : t[k]
})

// ---- Near shore: dune grass and an old anchor with its chain, almost black.
export function drawShore(g, L) {
  const { w: W, h: H } = L, { x, y, s } = L.anchor
  const dune = (pts, seed) => {
    g.beginPath(); g.moveTo(pts[0][0], H + 10); pts.forEach(p => g.lineTo(p[0], p[1])); g.lineTo(pts.at(-1)[0], H + 10); g.closePath(); g.fillStyle = '#05080a'; g.fill()
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]], n = Math.ceil(Math.abs(b[0] - a[0]) / 5)
      for (let j = 0; j < n; j++) {
        const t = (j + hash(seed, i, j)) / n, X = mix(a[0], b[0], t), Y = mix(a[1], b[1], t) + 4, len = L.grass * (0.35 + hash(seed, 'l', i, j)), bend = (hash(seed, 'b', i, j) * 0.8 + 0.15) * len
        g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + bend * 0.2, Y - len * 0.7, X + bend, Y - len)
        g.lineWidth = 1 + hash(seed, 'w', i, j); g.strokeStyle = hash(seed, 'c', i, j) > 0.93 ? rim(90, 112, 106, 0.24) : '#05080a'; g.stroke()
      }
    }
  }
  L.dunes.forEach((d, i) => dune(d, 'dune' + i))
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate(-0.5); g.lineCap = 'round'
  line(g, [[0, 16], [0, -104]], 9, '#05080a'); line(g, [[-34, -84], [30, -96]], 8, '#05080a')
  g.beginPath(); g.arc(0, -112, 8, 0, 7); g.lineWidth = 4; g.stroke()
  g.beginPath(); g.moveTo(-54, -26); g.quadraticCurveTo(-34, 14, 0, 14); g.lineWidth = 11; g.stroke()
  poly(g, [[-66, -20], [-52, -50], [-38, -22]], '#05080a')
  line(g, [[3.6, 0], [3.6, -100]], 1.2, rim(140, 164, 158, 0.5))
  g.restore()
  const c = L.chain
  for (let i = 0; i < 44; i++) {
    const t = i / 44, X = mix(c[0], c[2], t), Y = mix(c[1], c[3], Math.pow(t, 0.55)) + 5 * Math.sin(t * 9), z = mix(1, 0.22, Math.pow(t, 0.6)) * s
    if (Math.sin(i * 0.55 + 1) > 0.72) continue
    g.beginPath(); g.ellipse(X, Y, 8.6 * z, (i % 2 ? 2 : 5) * z, -0.75, 0, 7); g.lineWidth = 3.6 * z; g.strokeStyle = '#06090b'; g.stroke()
  }
}
