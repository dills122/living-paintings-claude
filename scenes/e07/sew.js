// The cloth and everything that stays on it: linen, stains and stitches.
// Each mark goes to two canvases: colour, and a small height map that the light picks up.
import { REGION, TABLE, css, grey, mix, rng, tablePath } from './kit.js'

const TAU = Math.PI * 2
const STAIN = {
  wine: ['#8a3f63', '#6b2348'], coffee: ['#8a5a30', '#5b3518'], ink: ['#27407f', '#182a5e'],
  soup: ['#cf8420', '#a85a12'], berry: ['#7b3a78', '#56245a']
}
const WET = {
  wine: ['#7a0c2c', '#4a0519'], coffee: ['#6b3c1c', '#40220f'], ink: ['#1b2f73', '#0e1a4c'],
  soup: ['#a88a28', '#6f6a1c'], berry: ['#6a2468', '#421446']
}
export const THREAD = {
  wine: ['#c81e2c', '#86101f', '#ee6a5c'], coffee: ['#7d4c2a', '#56311a', '#b07a46'], ink: ['#2f55a4', '#1d3878', '#6b8fd0'],
  soup: ['#e09a20', '#b86a14', '#f3c557'], berry: ['#9a4f97', '#6b2f70', '#c98cc4']
}
const PETALS = { wine: 6, soup: 11, berry: 5, ink: 2, coffee: 9 }

// Distance to the edge of a heart of about unit size, a = 0 pointing at the notch.
function heart(a) {
  const x = Math.sin(a), y = Math.cos(a)
  let lo = 0, hi = 2
  for (let i = 0; i < 18; i++) {
    const r = (lo + hi) / 2, u = r * x, v = r * y
    if (Math.pow(u * u + v * v - 1, 3) - u * u * v * v * v < 0) lo = r; else hi = r
  }
  return lo
}

// The edge of a stain, and later the edge of the flower sewn over it.
export function outline(s) {
  const r = rng(s.key + 11), n = PETALS[s.kind], turn = s.kind === 'ink' ? (s.y < 60 ? 1.57 : -1.57) + (r() - 0.5) * 0.9 : r() * TAU
  const waves = [2, 3, 4, 5, 7].map(k => [k, (r() - 0.5) * (s.kind === 'coffee' ? 0.05 : 0.17) / Math.sqrt(k - 1), r() * TAU])
  const edge = a => {
    let v = 1
    for (const [k, amp, p] of waves) v += amp * Math.sin(k * a + p)
    if (s.kind === 'ink') { // two lobes and a point, so it can become a heart
      return s.r * (0.6 + 0.4 * v) * heart(a - turn)
    }
    const lobe = Math.abs(Math.cos((a - turn) * n / 2))
    return s.r * v * (0.84 + 0.2 * Math.pow(lobe, 0.6))
  }
  return { edge, turn, n }
}

// grow: 0 to 1 while the spill is still running through the weave.
// wet: 1 while it is fresh and dark, 0 once it has dried.
export function drawStain(c, s, strength = 1, grow = 1, wet = 0) {
  const { edge: full } = outline(s), [body, rim] = STAIN[s.kind].map((t, i) => mix(t, WET[s.kind][i], wet)), r = rng(s.key + 5), ctx = c.ctx
  const edge = a => grow >= 1 ? full(a) : grow * (full(a) * grow + s.r * (1 - grow) * (0.95 + 0.13 * Math.sin(a * 2 + s.key) + 0.07 * Math.sin(a * 3 + 1)))
  const TAU = Math.PI * 2
  const path = k => { ctx.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU; ctx.lineTo(s.x + Math.cos(a) * edge(a) * k, s.y + Math.sin(a) * edge(a) * k) } ctx.closePath() }
  if (s.kind === 'coffee') {
    ctx.strokeStyle = css(body, 0.5 * strength); ctx.lineWidth = 0.75; path(0.92); ctx.stroke()
    ctx.strokeStyle = css(rim, 0.6 * strength); ctx.lineWidth = 0.22; path(1); ctx.stroke()
    return
  }
  ctx.fillStyle = css(body, (0.62 + 0.2 * wet) * strength); path(1); ctx.fill()
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = css(i % 3 ? rim : mix(body, '#ffffff', 0.25 + wet * 0.3), 0.12 * strength)
    const a = r() * TAU, d = r() * s.r * 0.6 * grow
    ctx.beginPath(); ctx.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, s.r * grow * (0.1 + r() * 0.3), 0, TAU); ctx.fill()
  }
  ctx.strokeStyle = css(rim, 0.6 * strength); ctx.lineWidth = 0.3; path(0.985); ctx.stroke()
  for (let i = 0; i < 5 + s.r; i++) {
    const a = r() * TAU, d = full(a) * (1.08 + r() * 0.45) * Math.min(1, grow * 3)
    ctx.fillStyle = css(body, 0.6 * strength)
    ctx.beginPath(); ctx.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 0.12 + r() * 0.35, 0, TAU); ctx.fill()
  }
}

function stitch(c, m, x1, y1, x2, y2, w, color, lift = 190) {
  const a = c.ctx, b = m.ctx
  a.strokeStyle = css(color); a.lineWidth = w
  a.beginPath(); a.moveTo(x1, y1); a.lineTo(x2, y2); a.stroke()
  b.strokeStyle = grey(lift); b.lineWidth = w * 0.62
  b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke()
}

// done: 0 to 1, how far round the stain the needle has got. fade: 0 new thread, 1 many years of washing.
export function drawFlower(c, m, s, done, fade) {
  const { edge, turn, n } = outline(s), r = rng(s.key + 77)
  if (done < 1) { // the pencilled line she is following
    c.ctx.setLineDash([0.5, 0.45]); c.ctx.strokeStyle = css('#4c64a0', 0.75); c.ctx.lineWidth = 0.16
    c.ctx.beginPath()
    for (let i = 0; i <= 120; i++) { const a = i / 120 * TAU; c.ctx.lineTo(s.x + Math.cos(a) * edge(a) * 1.05, s.y + Math.sin(a) * edge(a) * 1.05) }
    c.ctx.stroke(); c.ctx.setLineDash([])
  }
  const age = t => mix(t, '#e6dccb', fade)
  const [mid, dark, light] = THREAD[s.kind].map(age)
  const w = s.r > 6 ? 0.42 : 0.3, sweep = done * TAU
  const at = (a, d) => [s.x + Math.cos(a) * d, s.y + Math.sin(a) * d]
  if (s.kind === 'coffee') {
    // The ring left by a cup becomes a wreath of seeds.
    const count = 22
    for (let i = 0; i < count * done; i++) {
      const a = turn + i / count * TAU, side = i % 2 ? 1 : -1, d = edge(a) * 0.94
      stitch(c, m, ...at(a, d), ...at(a + TAU / count, edge(a + TAU / count) * 0.94), 0.2, dark)
      const p = at(a + 0.06, d), q = at(a + 0.26, d + side * 0.95)
      for (const o of [-0.13, 0.13]) stitch(c, m, p[0], p[1], q[0] + o, q[1] + o, 0.26, i % 3 ? mid : light, 215)
    }
    return
  }
  if (s.kind === 'ink') {
    const rows = Math.ceil(s.r * 2.6 / 0.24)
    for (let i = 0; i < rows * done; i++) {
      // Satin rows across the heart, square to its axis.
      const u = -1.3 + 2.6 * i / rows, hits = []
      for (let k = 0; k < 120; k++) {
        const a = turn + k / 120 * TAU, d = edge(a), along = Math.cos(a - turn) * d, across = Math.sin(a - turn) * d
        if (Math.abs(along - u * s.r) < 0.2) hits.push(across)
      }
      if (hits.length < 2) continue
      const lo = Math.min(...hits), hi = Math.max(...hits), ca = Math.cos(turn), sa = Math.sin(turn), v = u * s.r
      const pt = t => [s.x + ca * v - sa * t, s.y + sa * v + ca * t]
      stitch(c, m, ...pt(lo), ...pt((lo + hi) / 2), w, mix(mid, i % 2 ? dark : light, 0.45))
      stitch(c, m, ...pt((lo + hi) / 2), ...pt(hi), w, mix(mid, i % 2 ? light : dark, 0.5))
    }
    return
  }
  const rings = s.kind === 'soup' ? [[1, 0.42, 0], [0.62, 0.2, 0.5]] : s.r > 4 ? [[1, 0.5, 0], [0.7, 0.3, 0.5], [0.43, 0.12, 0.2]] : [[1, 0.36, 0], [0.55, 0.12, 0.5]]
  rings.forEach(([outer, inner, shift], ring) => {
    const total = Math.ceil(TAU * s.r * outer / (w * 0.98))
    for (let i = 0; i < total * done; i++) {
      const a = i / total * TAU, petal = ((a - turn) * n / TAU + shift + 100) % 1, u = petal * 2 - 1 // -1..1 across one petal
      const scallop = 1 - 0.15 * Math.pow(Math.abs(u), 3)
      const far = ring ? s.r * outer * scallop * (0.96 + 0.05 * Math.sin(a * 3)) : edge(a) * 1.02
      const near = s.r * inner * (0.9 + r() * 0.2), split = near + (far - near) * (0.42 + r() * 0.24)
      const bend = u * 0.1
      const shade = Math.abs(u) > 0.82 ? mix(dark, '#3a1020', 0.18) : mix(mid, u < 0 ? light : dark, 0.12 + 0.45 * Math.abs(u) + (r() - 0.5) * 0.2)
      stitch(c, m, ...at(a - bend * 0.7, near), ...at(a - bend * 0.35, split), w, mix(shade, dark, 0.25 + (i % 3 === 1) * 0.5), 175 + ring * 15)
      stitch(c, m, ...at(a - bend * 0.35, split), ...at(a, far), w, mix(shade, light, ring * 0.14 + (i % 3 === 0) * 0.55), 195 + ring * 18)
    }
    if (!ring) for (let i = 0; i < 100 * done; i++) stitch(c, m, ...at(i / 100 * TAU, edge(i / 100 * TAU) * 1.03), ...at((i + 1) / 100 * TAU, edge((i + 1) / 100 * TAU) * 1.03), 0.2, dark, 205)
  })
  if (done > 0.9) for (let i = 0; i < 9 + s.r * 2; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * s.r * 0.15 + 0.1, [x, y] = at(a, d)
    stitch(c, m, x, y, x + 0.05, y + 0.05, 0.5, age(i % 3 ? '#e5b23a' : '#fff0b8'), 245)
  }
  return sweep
}

function drawVine(c, m, from, to, fade) {
  const r = rng(from.key + to.key), dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy)
  const bow = (r() < 0.5 ? -1 : 1) * (0.16 + r() * 0.16), start = from.r / len, stop = 1 - to.r / len
  if (stop - start < 0.12) return
  const p = t => { const b = Math.sin(t * Math.PI) * bow; return [from.x + dx * t - dy * b, from.y + dy * t + dx * b] }
  const green = mix(r() < 0.5 ? '#4f7f74' : '#5b7fa6', '#e6dccb', 0.12 + fade * 0.9), steps = Math.ceil((stop - start) * len / 0.7)
  for (let i = 0; i < steps; i++) {
    const t = start + (stop - start) * i / steps, u = start + (stop - start) * (i + 1.1) / steps
    stitch(c, m, ...p(t), ...p(u), 0.2, green, 180)
    if (i % 4 === 2) {
      const [x, y] = p(t), a = Math.atan2(p(u)[1] - y, p(u)[0] - x) + (i % 8 === 2 ? 0.8 : -0.8), l = 1.5 + r() * 0.7
      for (const o of [-0.22, -0.08, 0.08, 0.22]) stitch(c, m, x, y, x + Math.cos(a + o) * l * (1 - Math.abs(o)), y + Math.sin(a + o) * l * (1 - Math.abs(o)), 0.2, mix(green, '#ffffff', o > 0 ? 0.16 : 0), 195)
    }
  }
}

export function drawCloth(c, m, flowers, dry, day) {
  const a = c.ctx, b = m.ctx, { w, h, x: ox, y: oy } = REGION, r = rng(91)
  c.wipe('#3a2734'); m.wipe(grey(128))
  // Floorboards, a storey of air below the cloth.
  for (let i = 0, y = oy; y < oy + h; i++, y += 9.4) {
    const tone = mix('#62424a', i % 2 ? '#4a3344' : '#75504c', r() * 0.8)
    a.fillStyle = css(tone); a.fillRect(ox, y, w, 9.4)
    for (let k = 0; k < 40; k++) {
      a.strokeStyle = css(r() < 0.5 ? '#241723' : '#7a5350', 0.22); a.lineWidth = 0.15 + r() * 0.2
      const x = ox + r() * w, yy = y + r() * 9
      a.beginPath(); a.moveTo(x, yy); a.lineTo(x + 8 + r() * 30, yy + r() - 0.5); a.stroke()
    }
    a.fillStyle = '#2a1a26'; a.fillRect(ox, y, w, 0.5)
    const joint = ox + r() * w; a.fillRect(joint, y, 0.4, 9.4)
  }
  // Rush seats of chairs pushed in under the hem.
  for (const [x, side, pull] of [[50, -1, 0], [104, -1, 3], [160, -1, -1], [50, 1, 0], [108, 1, 1]]) {
    const y = side < 0 ? 5 - pull : 115 + pull
    a.save(); a.translate(x, y); a.fillStyle = '#75543f'; a.beginPath(); a.moveTo(-17, -side * 10); a.lineTo(17, -side * 10); a.lineTo(14.5, side * 5); a.lineTo(-14.5, side * 5); a.fill()
    for (let k = 0; k < 90; k++) {
      a.strokeStyle = css(r() < 0.5 ? '#4c342c' : '#a07a55', 0.45); a.lineWidth = 0.35
      const q = -14 + r() * 28, l = r() * 9 - 4
      a.beginPath(); a.moveTo(q, side * l); a.lineTo(q * 0.94, side * (l - 4)); a.stroke()
    }
    a.restore()
  }
  // The overhang: linen falling away in soft folds.
  a.save(); tablePath(a, 6.4, 0.35); a.fillStyle = '#cfc4b6'; a.fill(); a.clip()
  for (let i = 0; i < 150; i++) {
    const t = (i + r() * 0.9) / 150 * TAU, wide = 0.8 + r() * 2.6
    const k = Math.sign, px = TABLE.x + k(Math.cos(t)) * Math.pow(Math.abs(Math.cos(t)), 2 / TABLE.n) * (TABLE.a + 3), py = TABLE.y + k(Math.sin(t)) * Math.pow(Math.abs(Math.sin(t)), 2 / TABLE.n) * (TABLE.b + 3)
    const nx = Math.cos(t) * 5, ny = Math.sin(t) * 5
    for (const [ctx, tone] of [[a, css(i % 2 ? '#9c93a4' : '#efe6d6', 0.3)], [b, grey(i % 2 ? 116 : 156)]]) {
      ctx.strokeStyle = tone; ctx.lineWidth = wide
      ctx.beginPath(); ctx.moveTo(px - nx * 0.6, py - ny * 0.6); ctx.lineTo(px + nx, py + ny); ctx.stroke()
    }
  }
  a.restore()
  // The top of the cloth.
  tablePath(a, 0); a.fillStyle = '#efe6d5'; a.fill()
  tablePath(b, 0); b.fillStyle = grey(140); b.fill()
  a.save(); tablePath(a, 0); a.clip(); b.save(); tablePath(b, 0); b.clip()
  for (let i = 0; i < 9000; i++) {
    const x = ox + r() * w, y = oy + r() * h, l = 0.8 + r() * 3, flip = r() < 0.5
    a.strokeStyle = css(r() < 0.5 ? '#ffffff' : '#c9bba6', 0.2); a.lineWidth = 0.16
    a.beginPath(); a.moveTo(x, y); a.lineTo(x + (flip ? l : 0), y + (flip ? 0 : l)); a.stroke()
    b.strokeStyle = css(r() < 0.5 ? [152, 152, 152] : [128, 128, 128], 0.7); b.lineWidth = 0.2
    b.beginPath(); b.moveTo(x, y); b.lineTo(x + (flip ? l : 0), y + (flip ? 0 : l)); b.stroke()
  }
  // Creases from the ironing board and the drawer.
  const crease = (x1, y1, x2, y2) => {
    for (const [o, g, k] of [[-0.5, 118, 0.8], [0.5, 164, 0.8]]) {
      b.strokeStyle = css([g, g, g], k); b.lineWidth = 0.8
      b.beginPath(); b.moveTo(x1 + (x1 === x2 ? o : 0), y1 + (y1 === y2 ? o : 0)); b.lineTo(x2 + (x1 === x2 ? o : 0), y2 + (y1 === y2 ? o : 0)); b.stroke()
    }
  }
  for (const x of [34, 72, 110, 148, 186, 224]) crease(x, 0, x + 0.001 * 0, 120)
  crease(ox, 60, ox + w, 60)
  a.restore(); b.restore()
  // Drawn-thread hem.
  for (const [g, col, lw, dash] of [[-2.6, '#7e93b5', 0.28, [0.9, 0.7]], [-3.7, '#a9b6c9', 0.2, [0.3, 0.6]], [-0.5, '#fffaf0', 0.6, []]]) {
    tablePath(a, g); a.setLineDash(dash); a.strokeStyle = css(col, 0.85); a.lineWidth = lw; a.stroke(); a.setLineDash([])
  }

  const fadeOf = s => Math.min(0.66, 0.16 + (day - s.day) / 365.25 * 0.055)
  flowers.forEach((s, i) => {
    let near = null
    for (let j = 0; j < i; j++) {
      const f = flowers[j], d = Math.hypot(f.x - s.x, f.y - s.y) - f.r - s.r
      if (d < 16 && (!near || d < near.d)) near = { d, s: f }
    }
    if (near) drawVine(c, m, s, near.s, fadeOf(s))
  })
  for (const s of flowers) { drawStain(c, s, 0.22); drawFlower(c, m, s, 1, fadeOf(s)) }
  for (const s of dry) drawStain(c, s, 1)
}
