// Linen, mud, ghosts in the grass and the wattle fence. All of it reads engine state.
import { BEDS, HURDLES, RIPE, bedAt, fenceZ, hash, hurdleX, sowPath } from './layout.js'
import { clamp, lerp, mix, poly, ramp, rng, smooth } from './paint.js'

const DAY = 864e5
const TONES = ['#a07c4c', '#b99a68', '#d6c295', '#e8dcb9', '#f1ead0', '#f7f3e2', '#fbf9ee']
const INK = 'rgba(40,30,20,.62)'

function strip(v, bed, b, za, zb, kinks, grow = 0) {
  const n = 56, L = [], R = []
  for (let i = 0; i <= n; i++) {
    const z = 1 / lerp(1 / za, 1 / zb, i / n)
    let k = 0.07 * Math.sin(z * 0.23 + b * 1.7) + 0.035 * Math.sin(z * 0.9 + b)
    for (const q of kinks) k += q.dir * 0.85 * Math.exp(-(((z - q.z) / 1.9) ** 2))
    const e = 0.03 * Math.sin(z * 1.9 + b * 3)
    L.push(v.at(bed.x0 + k - e - grow, z)); R.push(v.at(bed.x1 + k * 0.92 + e + grow, z))
  }
  return { L, R, all: [...L, ...R.slice().reverse()] }
}
const line = (c, pts) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke() }

// A crew that ran after the sow leaves its wet edge where it stood.
export function wetReach(state, e) {
  const run = state.trails.at(-1)
  return state.missed.includes(e.data.g) && run && run.at >= e.start ? (run.at - e.start) / (e.end - e.start) : e.progress
}

export function paintLinen(c, v, { time, state, active }) {
  const webs = []
  const { u } = v
  const laying = new Map(active.filter(e => e.type === 'lay').map(e => [e.data.b, e.progress]))
  const rolling = new Map(active.filter(e => e.type === 'roll').map(e => [e.data.b, e]))
  const wetting = new Map(active.filter(e => e.type === 'wet').map(e => [e.data.g, wetReach(state, e)]))
  const fouled = []

  for (let b = 0; b < BEDS; b++) {
    const bed = bedAt(b), s = state.beds[b], r = rng(b * 31 + 7)
    if (s.liftedAt !== null) {
      const age = (time - s.liftedAt) / DAY
      const a = s.web ? 0 : 0.9 * (1 - 0.75 * smooth(0.2, 2, age))
      if (a > 0.01) {
        const q = strip(v, bed, b, bed.z0, bed.z1, [], -0.03)
        c.globalAlpha = a; poly(c, q.all, '#c0b064'); c.globalAlpha = 1
        for (let i = 0; i < 130; i++) {
          const z = 1 / lerp(1 / bed.z0, 1 / bed.z1, r()), [x, y] = v.at(lerp(bed.x0, bed.x1, r()), z), l = clamp(v.px(z) * 0.22, 1, 8 * u)
          c.strokeStyle = r() < 0.6 ? 'rgba(226,212,140,.55)' : 'rgba(110,112,48,.5)'; c.lineWidth = clamp(v.px(z) * 0.035, 0.6, 1.6 * u)
          c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * l, y - l * 0.7); c.stroke()
        }
      }
    }
    const lay = laying.get(b)
    if (!s.web && lay === undefined) continue
    let za = bed.z0, zb = bed.z1
    if (lay !== undefined) zb = 1 / lerp(1 / za, 1 / zb, Math.max(0.02, lay))
    const roll = rolling.get(b), wash = roll?.data.to === 'wash'
    if (roll) wash ? zb = 1 / lerp(1 / zb, 1 / za, Math.min(0.97, roll.progress)) : za = 1 / lerp(1 / za, 1 / zb, Math.min(0.97, roll.progress))
    const kinks = []
    if (s.mud !== null) {
      const run = state.trails.find(t => t.id === s.mud)
      if (run) {
        const { z } = sowPath(run, ((bed.x0 + bed.x1) / 2 - run.x) * run.dir / run.reach)
        kinks.push({ z, dir: run.dir })
      }
    }
    const white = s.n / RIPE
    const tone = ramp(TONES, Math.pow(white, 0.72))
    const q = strip(v, bed, b, za, zb, kinks)
    // Shadow lifts the cloth off the grass.
    poly(c, strip(v, { ...bed, x0: bed.x0 + 0.1, x1: bed.x1 + 0.13 }, b, za * 0.997, zb, kinks).all, 'rgba(30,38,18,.55)')
    const [, yn] = v.at(0, za), [, yf] = v.at(0, zb), g = c.createLinearGradient(0, yf, 0, yn)
    g.addColorStop(0, mix(tone, '#c9d0b6', 0.32)); g.addColorStop(0.3, mix(tone, '#dfe0cb', 0.1)); g.addColorStop(1, tone)
    poly(c, q.all, g)
    c.save(); c.beginPath(); q.all.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.clip()
    // Lengthways folds and cross creases.
    c.lineCap = 'round'
    for (const [k, col] of [[0.18, 'rgba(255,255,248,.5)'], [0.42 + r() * 0.1, 'rgba(96,82,58,.16)'], [0.8, 'rgba(96,82,58,.2)']]) {
      c.strokeStyle = col; c.lineWidth = 1.6 * u; line(c, q.L.map((p, i) => [lerp(p[0], q.R[i][0], k), p[1]]))
    }
    for (let i = 0; i < 46; i++) {
      const z = 1 / lerp(1 / bed.z0, 1 / bed.z1, r()), x0 = bed.x0 + r() * 0.5, p = v.at(x0, z), p2 = v.at(x0 + 0.3 + r() * 0.6, z + (r() - 0.5) * 0.7)
      c.strokeStyle = r() < 0.5 ? 'rgba(255,255,250,.4)' : 'rgba(92,78,54,.2)'; c.lineWidth = clamp(v.px(z) * 0.03, 0.5, 1.5 * u)
      c.beginPath(); c.moveTo(...p); c.quadraticCurveTo((p[0] + p2[0]) / 2, p[1] + 2 * u, ...p2); c.stroke()
    }
    // Damp cloth reads a little greyer, up to where the whitsters have reached.
    const p = wetting.get(bed.g), damp = s.wetAt === null ? 0 : 1 - smooth(0.1, 2.2, (time - s.wetAt) / 36e5)
    if (s.mud === null && (p !== undefined || damp > 0)) {
      const reach = p === undefined ? zb : crewZ(p) * (0.96 + 0.08 * hash(b + 60)), wet = p === undefined ? 0.15 * damp : 0.15
      if (reach > za) {
        // Darkest where the water has just landed, drying back towards us.
        const [, near] = v.at(0, za), [, far] = v.at(0, Math.min(zb, reach)), soak = c.createLinearGradient(0, far, 0, Math.max(near, far + 1))
        const fresh = p === undefined ? 0 : 0.2 * (1 - smooth(0.88, 1, p))
        soak.addColorStop(0, `rgba(88,100,90,${wet * 0.4})`); soak.addColorStop(0.07, `rgba(88,100,90,${wet + fresh})`)
        soak.addColorStop(0.6, `rgba(104,112,98,${wet})`); soak.addColorStop(1, `rgba(104,112,98,${wet})`)
        poly(c, strip(v, bed, b, za, Math.min(zb, reach), kinks).all, soak)
      }
    }
    c.strokeStyle = 'rgba(110,88,56,.4)'; c.lineWidth = u
    for (let z = za + 9 + hash(b) * 6; z < zb; z += 15) { c.beginPath(); c.moveTo(...v.at(bed.x0 - 0.2, z)); c.lineTo(...v.at(bed.x1 + 0.2, z)); c.stroke() }
    c.restore()
    c.strokeStyle = INK; c.lineWidth = 0.9 * u; line(c, q.R); line(c, [q.R[0], q.L[0]])
    c.strokeStyle = 'rgba(60,48,32,.4)'; c.lineWidth = 0.7 * u; line(c, q.L)
    c.strokeStyle = '#4a3823'
    for (let z = za + 0.5; z < Math.min(zb, 62); z += 2.6) for (const x of [bed.x0 - 0.1, bed.x1 + 0.1]) {
      const [px, py] = v.at(x, z); c.lineWidth = clamp(v.px(z) * 0.05, 0.6, 1.8 * u); c.beginPath(); c.moveTo(px, py + u); c.lineTo(px, py - v.px(z) * 0.13); c.stroke()
    }
    if (lay !== undefined) rollEnd(c, v, bed, zb, tone)
    if (roll) rollEnd(c, v, bed, wash ? zb : za, tone)
    if (s.mud !== null) fouled.push({ q, id: s.mud })
    if (lay === undefined && !roll) webs.push({ L: q.L, R: q.R, id: b })
  }
  return { webs, fouled }
}

export function paintMud(c, v, { time, state }, fouled) {
  for (const run of state.trails) mud(c, v, run, time, fouled.filter(f => f.id === run.id))
}

// Wind lifts the cloth in low waves that travel down every web.
export function ripples(c, webs, secs, wind) {
  const lift = 0.35 + wind * 0.65
  webs.forEach(({ L, R, id }) => {
    const n = L.length - 1
    for (let m = 0; m < 3; m++) {
      const t = 1 - ((secs * (0.05 + wind * 0.04) + m / 3 + hash(id + 300) * 0.4 + id * 0.021) % 1), i = Math.floor(t * (n - 8)), f = t * (n - 8) - i
      const at = (S, j) => [lerp(S[i + j][0], S[i + j + 1][0], f), lerp(S[i + j][1], S[i + j + 1][1], f)]
      const fade = lift * Math.min(1, 6 * t * (1 - t))
      for (let j = 0; j < 7; j++) {
        const a = fade * (j < 3 ? 0.1 * Math.sin((j + 0.5) / 3 * Math.PI) : 0.26 * Math.sin((j - 2.5) / 4 * Math.PI))
        poly(c, [at(L, j), at(R, j), at(R, j + 1), at(L, j + 1)], j < 3 ? `rgba(74,70,54,${a})` : `rgba(255,255,248,${a})`)
      }
    }
  })
}

function rollEnd(c, v, bed, z, tone) {
  const a = v.at(bed.x0 - 0.05, z), b = v.at(bed.x1 + 0.05, z), h = v.px(z) * 0.42
  poly(c, [a, b, [b[0], b[1] - h], [a[0], a[1] - h]], mix(tone, '#5b4427', 0.15), INK, v.u)
}

// Whitsters work away from us, evenly on the page.
export const crewZ = p => 1 / lerp(1 / 31, 1 / 96, p)

function mud(c, v, run, time, fouled) {
  const s1 = clamp((time - run.at) / (4 * 6e4)) * 0.95, age = (time - run.at) / DAY
  const wide = v.tall ? 0.8 : 1.25
  const swathe = (alpha, colors, grow, clipSet) => {
    const r = rng(run.id * 17 + 3)
    c.save(); c.lineCap = 'round'
    if (clipSet) { c.beginPath(); for (const f of clipSet) { f.q.all.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath() } c.clip() }
    // Dragged smears that follow her line, thick then thin.
    for (let s = 0.004; s < s1; s += 0.0009) {
      const e0 = s + 0.006 + r() * 0.016, p = sowPath(run, s), e = sowPath(run, Math.min(s1, e0)), k = v.px(p.z)
      const body = clamp(0.45 + 0.7 * Math.sin(s * 88 + 1) * Math.sin(s * 37) + 0.3 * Math.sin(s * 241), 0.06, 1.25)
      const jx = (r() - 0.5) * 0.4, jz = (r() + r() - 1) * (0.45 + 1.5 * body) * grow * wide
      const [x, y] = v.at(p.x + jx, p.z + jz), [x2, y2] = v.at(e.x + jx + (r() - 0.5) * 0.3, e.z + jz * (0.6 + r() * 0.8))
      c.globalAlpha = alpha * (r() < 0.75 ? 1 : 0.45)
      c.strokeStyle = colors[Math.floor(r() * colors.length)]; c.lineWidth = k * (0.03 + r() * r() * 0.2) * grow * (0.5 + body)
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo((x + x2) / 2, y + (r() - 0.5) * k * 0.2, x2, y2); c.stroke()
      if (clipSet && r() < 0.34) {
        const [sx, sy] = v.at(p.x + (r() - 0.5) * 2, p.z + (r() + r() - 1) * 3.8 * wide), q = k * (0.014 + r() ** 4 * 0.13)
        c.globalAlpha = alpha; c.fillStyle = c.strokeStyle; c.beginPath(); c.ellipse(sx, sy, q * (1 + r()), q * 0.8, r() - 0.5, 0, 7); c.fill()
      }
    }
    // Trotters land in bunches, as they do at a gallop.
    c.globalAlpha = alpha; c.fillStyle = '#21160d'
    for (let s = 0.012; s < s1; s += 0.034) for (const [a, o] of [[0, -0.5], [0.004, 0.35], [0.012, -0.2], [0.015, 0.6]]) {
      const p = sowPath(run, s + a + r() * 0.002), k = v.px(p.z), [x, y] = v.at(p.x, p.z + o * wide)
      c.beginPath(); c.ellipse(x - k * 0.03, y, k * 0.045, k * 0.07, 0.3, 0, 7); c.ellipse(x + k * 0.05, y, k * 0.045, k * 0.07, -0.1, 0, 7); c.fill()
    }
    c.restore()
  }
  const grass = 1 - smooth(1, 5, age)
  if (grass > 0.02) swathe(0.42 * grass, ['#3f3a1c', '#4d4522', '#34381a'], 0.62)
  if (fouled.length) swathe(0.93, ['#4a3420', '#5d432a', '#38271a', '#6e5236'], 1.2, fouled)
}

const WATTLE = ['#e2bd78', '#c9a468', '#a78f68', '#8d8570', '#7d7a6e', '#6d6b63']

export function paintFence(c, v, { state, day, active }) {
  const { u } = v, mending = active.find(e => e.type === 'mend')
  for (let i = 0; i < HURDLES; i++) {
    const h = state.fence[i], x0 = hurdleX(i), x1 = x0 + 1.5, z0 = fenceZ(x0), z1 = fenceZ(x1), r = rng(i * 13 + 5)
    const tone = ramp(WATTLE, Math.pow(clamp((day - h.set) / 110), 0.6))
    const tall = 1.08 + r() * 0.3
    const p = mending?.data.hurdle === i ? mending.progress : 0
    if (h.down) {
      // Knocked flat into the meadow, and cleared away once the menders start.
      if (p < 0.04) {
      const q = [v.at(x0 - 0.2, z0 + 0.5), v.at(x1 - 0.35, z1 + 0.15), v.at(x1 + 0.35, z1 + 2.3), v.at(x0 + 0.45, z0 + 2.6)]
      poly(c, q.map(([x, y]) => [x + 2 * u, y + 3 * u]), 'rgba(24,20,12,.5)')
      poly(c, q, mix(tone, '#3a2c1c', 0.3), INK, 1.2 * u)
      for (let k = 1; k < 7; k++) { c.strokeStyle = k % 2 ? tone : 'rgba(40,28,18,.7)'; c.lineWidth = 2 * u; c.beginPath(); c.moveTo(lerp(q[0][0], q[3][0], k / 7), lerp(q[0][1], q[3][1], k / 7)); c.lineTo(lerp(q[1][0], q[2][0], k / 7), lerp(q[1][1], q[2][1], k / 7)); c.stroke() }
      }
      for (const x of [x0, x1]) { const a = v.at(x, fenceZ(x)), t = v.at(x + (x === x0 ? -0.25 : 0.3), fenceZ(x), 0.8); c.strokeStyle = '#4b3a27'; c.lineWidth = 4 * u; if (p < 0.1) line(c, [a, t]) }
      if (!p) continue
    }
    const made = h.down ? p : 1, fresh = h.down ? WATTLE[0] : tone
    const P = (t, up) => { const x = lerp(x0, x1, t); return v.at(x, fenceZ(x), up) }
    if (made === 1) poly(c, [P(0, 0.05), P(1, 0.05), P(1, tall), P(0, tall)], mix(tone, '#2b2016', 0.55))
    c.lineCap = 'round'
    for (let k = 0; k < 9 && k < (made - 0.2) / 0.8 * 9; k++) {
      const up = 0.1 + k / 8.4 * (tall - 0.12)
      c.strokeStyle = k % 2 ? mix(fresh, '#33271a', 0.22) : fresh; c.lineWidth = v.px(z0) * 0.085
      c.beginPath()
      for (let t = 0; t <= 6; t++) { const p = P(t / 6, up + (t + k) % 2 * 0.035 + (r() - 0.5) * 0.02); t ? c.lineTo(...p) : c.moveTo(...p) }
      c.stroke()
    }
    for (let k = 0; k < 5 && k < made * 25; k++) {
      const t = 0.05 + k * 0.225, a = P(t, -0.05), b = P(t, tall + 0.1 + r() * 0.16)
      c.strokeStyle = 'rgba(30,22,14,.8)'; c.lineWidth = v.px(z0) * 0.1; line(c, [a, b])
      c.strokeStyle = mix(fresh, '#4a3b28', 0.28); c.lineWidth = v.px(z0) * 0.062; line(c, [a, b])
    }
  }
}
