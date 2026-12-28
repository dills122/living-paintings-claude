// Things that come and go on the table. Every shape is drawn four times:
// colour as the lamp sees it, height as the lamp sees it, height as the cloth sees it, and what light it lets through.
import { EYE, css, grey, mix, rng } from './kit.js'
import { THREAD, outline } from './sew.js'
import { present, seats } from './world.js'

const TAU = Math.PI * 2
export const TALL = 40

export function painter(colour, seen, cast, through) {
  // Tall things lean away from the point under the lamp, as they do in any view from above.
  function shape(x, y, turn, h, path, fill, opt = {}) {
    const f = EYE.z / (EYE.z - h), lx = EYE.x + (x - EYE.x) * f, ly = EYE.y + (y - EYE.y) * f
    const go = (ctx, px, py, s, style, line) => {
      ctx.save(); ctx.translate(px, py); ctx.scale(s, s); ctx.rotate(turn)
      ctx.beginPath(); path(ctx)
      if (line) { ctx.strokeStyle = style; ctx.lineWidth = line; ctx.stroke() } else { ctx.fillStyle = style; ctx.fill() }
      ctx.restore()
    }
    go(colour.ctx, lx, ly, f, fill, opt.line)
    if (!opt.ghost) go(seen.ctx, lx, ly, f, grey(h / TALL * 255), opt.line)
    if (!opt.paint) {
      go(cast.ctx, x, y, 1, grey(h / TALL * 255), opt.line)
      go(through.ctx, x, y, 1, opt.through ?? '#000', opt.line)
    }
  }
  const disc = (x, y, h, r, fill, opt) => shape(x, y, 0, h, c => c.arc(0, 0, r, 0, TAU), fill, opt)
  const ring = (x, y, h, r, w, fill, opt) => shape(x, y, 0, h, c => c.arc(0, 0, r, 0, TAU), fill, { line: w, ...opt })
  const line = (pts, h, w, fill, opt) => shape(0, 0, 0, h, c => pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])), fill, { line: w, ...opt })
  return { shape, disc, ring, line }
}

function plate(p, x, y, r, key) {
  const k = rng(key)
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, rr = r * (1 - 0.36 * t)
    p.disc(x, y, 2 - 1.4 * t, rr, css(mix('#f4f2ea', '#dfe2e2', t * 0.6)))
  }
  p.disc(x, y, 0.5, r * 0.62, '#efeee6')
  p.ring(x, y, 2, r * 0.975, 0.4, '#47699f', { paint: true })
  p.ring(x, y, 0.62, r * 0.63, 0.22, '#7e9ac2', { paint: true })
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * TAU + k() * 0.05, d = r * 0.82
    p.shape(x + Math.cos(a) * d, y + Math.sin(a) * d, a, 1.4, c => c.ellipse(0, 0, 0.5, 1.05, 0, 0, TAU), i % 3 ? '#5f82b8' : '#d9a441', { paint: true })
  }
}

function glass(p, x, y, h, r, wine) {
  const tint = wine > 0 ? '#bd3850' : '#c4d2d6'
  p.disc(x, y, h, r, 'rgba(220,232,232,0.06)', { ghost: true, through: tint })
  p.ring(x, y, 0.4, r * 0.8, 0.35, 'rgba(110,125,150,0.55)', { ghost: true, paint: true })
  if (wine > 0) {
    p.disc(x, y, h * wine, r * 0.93, '#5e0f27', { paint: true, ghost: true })
    p.shape(x, y, 0, h * wine, c => c.arc(0, 0, r * 0.62, 0.2, 1.9), '#b23350', { line: 0.5, paint: true, ghost: true })
  }
  for (let i = 0; i < 3; i++) p.ring(x, y, h * (0.3 + i * 0.25), r * (0.9 + i * 0.03), 0.14, 'rgba(150,165,185,0.35)', { ghost: true, paint: true })
  p.ring(x, y, h, r, 0.32, 'rgba(236,240,238,0.75)', { ghost: true, paint: true })
  p.shape(x, y, 0, h, c => c.arc(0, 0, r, 3.3, 4.6), '#ffffff', { line: 0.5, ghost: true, paint: true })
}

function stack(p, x, y, profile, opt) {
  // profile: [height, radius, colour], bottom to top
  for (let i = 0; i < profile.length - 1; i++) {
    const [h0, r0, c0] = profile[i], [h1, r1, c1] = profile[i + 1], n = Math.max(1, Math.ceil(Math.abs(h1 - h0) / 0.5))
    for (let k = 0; k < n; k++) p.disc(x, y, h0 + (h1 - h0) * k / n, r0 + (r1 - r0) * k / n, css(mix(c0, c1, k / n)), opt)
  }
  const [h, r, c] = profile.at(-1); p.disc(x, y, h, r, c, opt)
}

function bottle(p, x, y) {
  const g = '#1f3a2a', o = { through: '#4d7a45' }
  stack(p, x, y, [[0, 3.8, g], [18, 3.8, '#2f5a3b'], [23, 1.7, '#6fa06a'], [23.5, 1.6, '#2f5a3b'], [29, 1.5, '#3b6a45']], o)
  p.ring(x, y, 29, 1.45, 0.5, '#9bb38a', { paint: true })
  p.disc(x, y, 28.4, 0.95, '#0e1a14', { paint: true })
  p.shape(x, y, 0, 18.5, c => c.arc(0, 0, 3, 3.1, 4.3), '#a9c79b', { line: 0.45, paint: true })
}

function jug(p, x, y, turn) {
  p.shape(x, y, turn, 11, c => { c.moveTo(5, -1); c.bezierCurveTo(12, -3, 12, 3, 5, 1) }, '#2d4f8c', { line: 1.5 })
  stack(p, x, y, [[0, 4.4, '#24406f'], [6, 6.4, '#2f569b'], [12, 5.6, '#4a76b8'], [17, 4.6, '#7fa3d0']])
  p.shape(x, y, turn + Math.PI, 17, c => { c.moveTo(3, -2.4); c.lineTo(6.6, 0); c.lineTo(3, 2.4) }, '#8fb0d8')
  p.disc(x, y, 16.6, 3.9, '#1c2c50', { paint: true })
  p.disc(x, y, 13, 3.6, '#dfe9ee', { paint: true })
  p.shape(x, y, 0, 13, c => c.arc(0.6, 0.8, 2, 0, TAU), '#b9ccd8', { paint: true })
}

function lemons(p, x, y) {
  stack(p, x, y, [[0, 5, '#b8b3a6'], [4, 9.5, '#e9e4d6'], [5.4, 11, '#f4efe2']])
  for (let i = 0; i <= 6; i++) p.disc(x, y, 5.2 - i * 0.6, 10.3 - i * 0.9, css(mix('#e4ddcd', '#b5ab9f', i / 6)))
  p.ring(x, y, 5.4, 10.7, 0.45, '#6b8fbe', { paint: true })
  const fruit = [[-4.4, -2.6, 0.5, '#e9b92c'], [3.6, -4.4, 2.1, '#efc93f'], [4.6, 3.2, 1.2, '#e3a723'], [-3, 4.6, 2.6, '#e07f2a'], [0, 0, 0.9, '#f0cd48']]
  fruit.forEach(([dx, dy, a, col], i) => {
    for (let k = 0; k <= 9; k++) {
      const t = k / 9, s = Math.sqrt(1 - t * t * 0.97), base = i === 4 ? 6.4 : 4
      p.shape(x + dx, y + dy, a, base + t * 3.2, c => c.ellipse(0, 0, 4.1 * s, (i === 3 ? 4 : 3.2) * s, 0, 0, TAU), css(mix(mix(col, '#8a4a18', 0.45), col, Math.min(1, t * 1.7))))
    }
    p.shape(x + dx, y + dy, a, 7, c => c.arc(i === 3 ? 0 : 3.7, 0, 0.45, 0, TAU), '#7a7a2a', { paint: true })
  })
  p.shape(x + 7, y - 6.4, -0.7, 8, c => { c.moveTo(-4, 0); c.quadraticCurveTo(0, -2.8, 5, 0); c.quadraticCurveTo(0, 2.4, -4, 0) }, '#4d6b3c')
  p.shape(x + 7, y - 6.4, -0.7, 8.1, c => { c.moveTo(-4, 0); c.lineTo(5, 0) }, '#93a86c', { line: 0.2, paint: true })
}

function loaf(p, x, y, turn) {
  p.shape(x, y, turn, 1.6, c => c.roundRect(-16, -8.6, 31, 17.2, 3), '#8b5a35')
  for (let i = -3; i < 4; i++) p.shape(x, y, turn, 1.62, c => { c.moveTo(-16, i * 2.4); c.lineTo(16, i * 2.4 + 0.3) }, i % 2 ? '#a8734a' : '#6d4427', { line: 0.25, paint: true })
  const c0 = Math.cos(turn), s0 = Math.sin(turn), at = (u, v) => [x + c0 * u - s0 * v, y + s0 * u + c0 * v]
  for (let k = 0; k <= 12; k++) {
    const t = k / 12, s = Math.sqrt(1 - t * t * 0.96)
    p.shape(...at(-4, 0), turn, 1.6 + t * 7.4, c => { c.ellipse(0, 0, 9.4 * s, 7.6 * s, 0, 0.62, TAU - 0.62); c.closePath() }, css(mix('#6f3d1c', '#d99a55', t)))
  }
  p.shape(...at(3.4, 0), turn, 5.2, c => c.ellipse(0, 0, 1, 5, 0, 0, TAU), '#f0d9a8', { paint: true })
  for (const o of [-3, 0, 3]) p.shape(...at(-5 + o * 0.5, 0), turn, 9, c => { c.moveTo(o - 1.6, -3.4); c.lineTo(o + 1.2, 3.4) }, '#f3dfb4', { line: 0.6, paint: true })
  for (const [u, v, a] of [[8.4, 0.6, 0.12], [11.4, -0.6, 0.3]]) {
    p.shape(...at(u, v), turn + a, 2.8, c => c.ellipse(0, 0, 1.6, 6.2, 0, 0, TAU), '#b9753a')
    p.shape(...at(u + 0.3, v), turn + a, 3, c => c.ellipse(0, 0, 1.2, 5.6, 0, 0, TAU), '#f2dcae')
  }
}

function cutlery(p, x, y, side) {
  // Fork and knife, handles toward the sitter.
  const up = -side, steel = '#b9bec8', lit = '#f3f1ea'
  p.line([[x - 14, y - up * 7], [x - 14, y + up * 4]], 0.6, 0.75, steel)
  p.shape(x - 14, y + up * 5, 0, 0.7, c => c.ellipse(0, 0, 1.15, 1.7, 0, 0, TAU), steel)
  for (const o of [-0.85, -0.28, 0.28, 0.85]) p.line([[x - 14 + o, y + up * 5], [x - 14 + o * 1.05, y + up * 8.8]], 0.7, 0.28, steel)
  p.line([[x - 14.15, y - up * 6.5], [x - 14.15, y + up * 4]], 0.7, 0.2, lit, { paint: true })
  p.line([[x + 14, y - up * 7.5], [x + 14, y]], 0.9, 1.15, '#4a3024')
  p.shape(x + 14, y + up * 4.5, 0, 0.6, c => c.ellipse(0, 0, 0.85, 5.2, 0, 0, TAU), steel)
  p.line([[x + 13.7, y + up * 0.5], [x + 13.7, y + up * 8]], 0.7, 0.22, lit, { paint: true })
}

function napkin(p, x, y, turn, key) {
  const r = rng(key), blue = key % 2 ? '#8fa6c9' : '#c9a98a'
  p.shape(x, y, turn, 0.7, c => c.roundRect(-5, -7, 10, 14, 0.5), '#e9e4da')
  for (let i = -4; i <= 4; i += 1.6) p.shape(x, y, turn, 0.75, c => { c.moveTo(i, -7); c.lineTo(i + r() * 0.2, 7) }, blue, { line: 0.4, paint: true })
  for (let i = -6; i <= 6; i += 1.7) p.shape(x, y, turn, 0.75, c => { c.moveTo(-5, i); c.lineTo(5, i) }, blue, { line: 0.3, paint: true })
  p.shape(x, y, turn, 1.1, c => { c.moveTo(-5, -7); c.lineTo(5, -7); c.lineTo(5, 5) }, '#f5f0e6')
}

// lift: the needle's place in its stroke, 0 down in the cloth and 1 drawn right up.
function mending(p, s, stitched, lift, astray) {
  const [thread, shade] = THREAD[s.kind], R = s.r + 4.2, wood = '#c98f4e', { edge } = outline(s)
  p.ring(s.x, s.y, 1.5, R, 1.25, wood)
  p.ring(s.x, s.y, 1.7, R + 0.25, 0.35, '#f0c58a', { paint: true })
  p.ring(s.x, s.y, 1.5, R - 0.45, 0.16, '#7d4f27', { paint: true })
  p.ring(s.x, s.y, 1.5, R + 0.68, 0.14, '#8d5c2e', { paint: true })
  const a = -0.95, sx = s.x + Math.cos(a) * (R + 1.3), sy = s.y + Math.sin(a) * (R + 1.3)
  p.shape(sx, sy, a, 1.8, c => c.roundRect(-1, -1.5, 2.2, 3, 0.4), '#d3a64a')
  p.shape(sx + Math.cos(a) * 1.7, sy + Math.sin(a) * 1.7, a, 1.9, c => c.roundRect(-0.7, -1, 1.5, 2, 0.4), '#f1d27c')
  // The needle waits where the last stitch went in, its thread trailing to the reel.
  const t = stitched * TAU, nx = s.x + Math.cos(t) * edge(t) * 0.98, ny = s.y + Math.sin(t) * edge(t) * 0.98
  const na = t + 0.95 - lift * 0.5, reach = 1.2 + lift * 4.6, bx = nx + Math.cos(na) * lift * 4, by = ny + Math.sin(na) * lift * 4
  const ex = bx + Math.cos(na) * reach, ey = by + Math.sin(na) * reach
  const reel = astray ? [186, 88] : [s.x + R + 9, s.y + 9.5]
  p.shape(0, 0, 0, 0.45, c => { c.moveTo(ex, ey); c.bezierCurveTo(ex - 8, ey + 4, s.x - R - 9, s.y + 3, s.x - R - 1, s.y + 12); c.bezierCurveTo(s.x - 7, s.y + R + 9, s.x + 6, s.y + R - 1, s.x + R + 8, s.y + 10.5)
    if (astray) { c.bezierCurveTo(s.x + R + 16, s.y + 21, s.x + R + 4, s.y + 36, s.x + R + 26, s.y + 33); c.bezierCurveTo(s.x + R + 50, s.y + 29, s.x + R + 34, s.y - 6, 160, 74); c.bezierCurveTo(172, 84, 158, 102, 176, 99); c.bezierCurveTo(184, 97, 180, 92, 186, 90) }
  }, thread, { line: 0.34 })
  if (lift > 0) p.line([[nx, ny], [bx, by]], 1, 0.3, thread)
  p.line([[bx, by], [ex, ey]], 1.6 + lift * 3, 0.42, '#eef0f2')
  stack(p, ...reel, [[0, 2.3, '#a9793f'], [0.8, 2.3, '#c9965a'], [0.9, 1.9, shade], [4, 1.9, thread], [4.1, 2.3, '#c9965a'], [4.8, 2.3, '#e8c089']])
  p.disc(...reel, 4.8, 0.6, '#4a2d18', { paint: true })
  // Embroidery scissors, slightly open.
  const cx = s.x + R + 6.5, cy = s.y - 6
  for (const k of [-1, 1]) {
    p.line([[cx, cy], [cx + 6.6, cy - 2.2 + k * 1.1]], 0.8, 0.65, '#d7dade')
    p.line([[cx, cy], [cx - 3, cy + 1 - k * 1.2]], 0.8, 0.6, '#d9ae4e')
    p.shape(cx - 4.6, cy + 1.4 - k * 2, 0.2 * k, 0.8, c => c.ellipse(0, 0, 1.8, 1.25, 0, 0, TAU), '#d9ae4e', { line: 0.55 })
  }
}

function curled(p, x, y, turn, breath) {
  // Asleep on one side, nose to tail: a round back, tucked haunch, head resting on the paws.
  const c0 = Math.cos(turn), s0 = Math.sin(turn), at = (u, v) => [x + c0 * u - s0 * v, y + s0 * u + c0 * v]
  const swell = 1 + breath * 0.035, shade = '#b0703c', fur = '#edb277', light = '#ffe2b6'
  const lump = (u, v, a, w, l, h0, h1, tint = 0) => {
    for (let k = 0; k <= 9; k++) {
      const t = k / 9, r = Math.sqrt(1 - t * t * 0.94)
      p.shape(...at(u, v), turn + a, h0 + (h1 - h0) * t, c => c.ellipse(0, 0, w * r, l * r, 0, 0, TAU), css(mix(mix(shade, fur, Math.min(1, t * 1.6)), light, Math.max(0, t - 0.45) * 0.9 + tint)))
    }
  }
  lump(0, 0, 0, 13.6 * swell, 11.2 * swell, 0, 7.5 * swell)
  lump(-6.2, 2.6, 0.5, 7.4 * swell, 6.8 * swell, 3, 9.2 * swell)
  // Tabby bars across the back.
  for (let i = 0; i < 7; i++) {
    const a = -2.75 + i * 0.36, near = 7.2, far = 11
    p.shape(x, y, turn, 6.6, c => { c.moveTo(Math.cos(a) * near, Math.sin(a) * near * 0.84); c.quadraticCurveTo(Math.cos(a + 0.1) * 9.4, Math.sin(a + 0.1) * 7.9, Math.cos(a) * far, Math.sin(a) * far * 0.82) }, 'rgba(126,72,36,0.7)', { line: 1.1, paint: true })
  }
  // The tail comes round under the chin.
  for (let k = 0; k <= 5; k++) p.shape(x, y, turn, 1.4 + k * 0.6, c => c.ellipse(0, 0.6, 12.6, 10.8, 0, 0.75, 2.75), css(mix(shade, fur, k / 5)), { line: 4 - k * 0.6 })
  p.shape(x, y, turn, 4.4, c => c.ellipse(0, 0.6, 12.6, 10.8, 0, 0.7, 0.98), '#f7e6cf', { line: 2.6 })
  // Paws, then the head at the edge of the circle with the ears standing clear of it.
  lump(9.6, 4.4, 0.4, 1.9, 3.2, 1, 3.8, 0.3)
  const [u, v, face] = [8.6, -5.2, 1.75], ink = '#6b3a20'
  lump(u, v, face, 5.4, 5, 2, 9)
  for (const k of [-1, 1]) {
    p.shape(...at(u, v), turn + face, 9.4, c => { c.moveTo(0.4, k * 1.7); c.quadraticCurveTo(-3.4, k * 3.4, -5.8, k * 6.6); c.quadraticCurveTo(-0.6, k * 6.4, 2, k * 4.5); c.closePath() }, '#c67c43')
    p.shape(...at(u, v), turn + face, 9.5, c => { c.moveTo(-0.6, k * 3); c.lineTo(-4.4, k * 5.8); c.lineTo(0.2, k * 4.9); c.closePath() }, '#f3b9a6', { paint: true })
  }
  p.shape(...at(u, v), turn + face, 8.6, c => c.ellipse(3.3, 0, 1.9, 2.3, 0, 0, TAU), '#fff3e0', { paint: true })
  p.shape(...at(u, v), turn + face, 8.7, c => c.ellipse(4.6, 0, 0.5, 0.7, 0, 0, TAU), '#d9786c', { paint: true })
  for (const k of [-1, 1]) p.shape(...at(u, v), turn + face, 9, c => { c.moveTo(0.7, k * 3.4); c.quadraticCurveTo(2.4, k * 3.1, 2.5, k * 1.7) }, ink, { line: 0.5, paint: true })
  for (const k of [-1.1, 0, 1.1]) p.shape(...at(u, v), turn + face, 9.1, c => { c.moveTo(-3.4, k * 1.2); c.lineTo(-0.6, k) }, 'rgba(140,80,40,0.8)', { line: 0.6, paint: true })
}

function spectacles(p, x, y, turn) {
  const c0 = Math.cos(turn), s0 = Math.sin(turn), at = (u, v) => [x + c0 * u - s0 * v, y + s0 * u + c0 * v]
  for (const k of [-1, 1]) {
    p.shape(...at(k * 3, 0), turn, 1.6, c => c.ellipse(0, 0, 2.4, 2, 0, 0, TAU), 'rgba(205,222,235,0.18)', { ghost: true, through: '#dfe6ea' })
    p.shape(...at(k * 3, 0), turn, 1.7, c => c.ellipse(0, 0, 2.4, 2, 0, 0, TAU), '#4a2c20', { line: 0.42 })
    p.line([at(k * 5.3, 0), at(k * 5.6, 6), at(k * 2.4, 11.4)], 1.4, 0.4, '#5a3626')
  }
  p.line([at(-0.7, -0.3), at(0.7, -0.3)], 1.8, 0.4, '#4a2c20')
}

function candle(p, x, y) {
  p.shape(x, y, -0.6, 1.4, c => c.ellipse(-8, 0, 2.3, 1.7, 0, 0, TAU), '#b98f3f', { line: 0.8 })
  p.disc(x, y, 1.6, 6.6, '#c39a48'); p.disc(x, y, 0.8, 5.9, '#86662c')
  p.ring(x, y, 1.7, 6.5, 0.35, '#f0d48c', { paint: true })
  stack(p, x, y, [[0.9, 2.1, '#a47c35'], [6, 1.7, '#dcb560'], [6.4, 1.35, '#d8cbb0'], [17, 1.35, '#fffaf0']])
  p.disc(x, y, 17.2, 0.35, '#3a2a22', { paint: true })
}

function salt(p, s) {
  const r = rng(s.key + 31), size = s.kind === 'coffee' ? 2.6 : s.r * 0.66
  for (let k = 0; k < 7; k++) {
    const t = k / 7, wob = r() * 6
    p.shape(s.x, s.y, wob, 0.25 + t * 1.9, c => {
      for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, d = size * (1 - t * 0.86) * (1 + 0.16 * Math.sin(a * 2 + wob) + 0.06 * Math.sin(a * 5 + wob * 2) + 0.04 * Math.sin(a * 11)); c.lineTo(Math.cos(a) * d, Math.sin(a) * d) }
    }, css(mix('#e2a9b4', '#fffdf6', Math.min(1, t * 1.8))))
  }
  for (let k = 0; k < 150; k++) {
    const a = r() * TAU, d = size * (0.85 + r() * r() * 1.3)
    p.disc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 0.2, 0.12 + r() * 0.16, '#fffaf2')
  }
}

function tipped(p, s) {
  // The glass lies where it fell, mouth toward the stain.
  const a = -2.45, x = s.x + Math.cos(a) * (s.r + 5.2), y = s.y + Math.sin(a) * (s.r + 5.2)
  const body = c => { c.moveTo(-5, -2.7); c.lineTo(5, -3.6); c.lineTo(5, 3.6); c.lineTo(-5, 2.7); c.closePath() }
  p.shape(x, y, a + Math.PI, 6, body, 'rgba(196,212,226,0.42)', { ghost: true, through: '#a08a9c' })
  p.shape(x, y, a + Math.PI, 6, c => { c.moveTo(-1, 1.2); c.quadraticCurveTo(2, 3.6, 5, 3.4); c.lineTo(5, 0.4); c.closePath() }, s.kind === 'berry' ? 'rgba(106,36,104,0.75)' : 'rgba(122,12,44,0.8)', { ghost: true, paint: true })
  p.shape(x, y, a + Math.PI, 6, body, 'rgba(84,94,124,0.9)', { line: 0.42, ghost: true, paint: true })
  p.shape(x, y, a + Math.PI, 6, c => { c.moveTo(-4.2, -1.4); c.lineTo(4.6, -2) }, '#ffffff', { line: 0.5, ghost: true, paint: true })
  p.shape(x, y, a + Math.PI, 6, c => c.ellipse(5, 0, 1, 3.6, 0, 0, TAU), 'rgba(250,252,250,1)', { line: 0.5, ghost: true, paint: true })
}

function soup(p, x, y, left, key) {
  const r = rng(key), size = 7 * (0.35 + 0.65 * left)
  p.disc(x, y, 0.7, 6.9, 'rgba(150,158,96,0.35)', { paint: true })
  if (left <= 0.04) return
  p.disc(x, y, 1, size, '#7f8f45', { paint: true })
  for (let i = 0; i < 26; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * size * 0.88, t = r() * 3
    p.shape(x + Math.cos(a) * d, y + Math.sin(a) * d, t, 1.05, c => { c.moveTo(-0.9, 0); c.lineTo(0.9, 0.3) }, i % 3 ? '#4f6a30' : '#a9b566', { line: 0.32, paint: true })
  }
  for (let i = 0; i < 3 * left; i++) p.disc(x + (r() - 0.5) * size, y + (r() - 0.5) * size, 1.4, 1.15, i % 2 ? '#a8402c' : '#bd5a35', { paint: true })
}

function cup(p, x, y, turn, left) {
  p.disc(x, y, 0.8, 6.6, '#eef0ea'); p.ring(x, y, 0.9, 6.3, 0.35, '#5f82b8', { paint: true }); p.disc(x, y, 0.6, 3.6, '#d9dcd8', { paint: true })
  p.shape(x, y, turn, 4.4, c => c.ellipse(4.6, 0, 1.6, 1.3, 0, 0, TAU), '#e6e9e4', { line: 0.7 })
  stack(p, x, y, [[0.9, 2.4, '#c9d0d2'], [3, 3.3, '#e3e7e4'], [6, 3.7, '#f7f6ef']])
  p.disc(x, y, 5.8, 3.3, '#cfd2cc', { paint: true })
  p.disc(x, y, 1.6 + left * 3.4, 2.2 + left * 0.95, left > 0.05 ? '#4a2a18' : '#c9b8a2', { paint: true })
  if (left > 0.3) p.shape(x, y, 0, 5, c => c.arc(0.2, 0.2, 2.1, 3.4, 4.8), '#9a6a42', { line: 0.4, paint: true })
}

function toast(p, x, y, left) {
  p.disc(x, y, 0.8, 7.6, '#f1f0e8'); p.ring(x, y, 0.9, 7.2, 0.3, '#d9a441', { paint: true })
  for (let i = 0; i < Math.ceil(left * 2); i++) p.shape(x - 1.6 + i * 3, y - 0.4 + i, 0.3 + i * 0.5, 1.8 + i * 0.4, c => c.ellipse(0, 0, 2, 4.6, 0, 0, TAU), i ? '#e2b877' : '#d6a35f')
  const r = rng(x * 7 + y)
  for (let i = 0; i < 12 * (1.2 - left); i++) p.disc(x + (r() - 0.5) * 9, y + (r() - 0.5) * 9, 1, 0.22, '#b07a42', { paint: true })
}

function moka(p, x, y) {
  p.shape(x, y, 0.4, 9, c => { c.moveTo(3, 0); c.lineTo(9, 0) }, '#2a201e', { line: 1.6 })
  stack(p, x, y, [[0, 4.6, '#7d8088'], [8, 3.6, '#a5a9b0'], [9, 3.4, '#8a8d95'], [17, 4.4, '#c4c8cc']])
  p.disc(x, y, 17.4, 3.9, '#d9dcde', { paint: true }); p.disc(x, y, 18.6, 0.9, '#2a201e')
}

// Everything that belongs to somebody slides away from a spill or from the hoop.
function clearOf(x, y, size, things) {
  for (const t of things) {
    const dx = x - t.x, dy = y - t.y, d = Math.hypot(dx, dy) || 1, over = t.r + size - d
    if (over > 0) { x += dx / d * over; y += dy / d * over }
  }
  return [x, y]
}

export const hoopSize = s => s.r + 4.2

export function hoopFits(s, table, years) {
  if (table === 'bare') return true
  return seats.every(t => t.id === 'visitor' || !present(t, years) || Math.hypot(t.x - s.x, 60 + t.side * 35.5 - s.y) > hoopSize(s) + 10.5)
}

// Where steam rises this moment: [x, y, height]
export function hotSpots(table, years) {
  const here = seats.filter(s => s.id !== 'visitor' && present(s, years))
  return here.map(s => table === 'breakfast' ? [s.x + 9, 60 + s.side * 33, 6] : [s.x, 60 + s.side * 35.5, 1.2])
}

export function drawWare(p, scene) {
  const { table, laid, served, eaten, years, current, stitched, lift, upset, upsetSize, salted, astray, cat, breath } = scene
  const here = seats.filter(s => s.id !== 'visitor' && present(s, years))
  for (const [x, side, pull] of [[50, -1, 0], [104, -1, 3], [160, -1, -1], [50, 1, 0], [108, 1, 1]]) {
    const y = side < 0 ? 0.5 - pull : 119.5 + pull
    p.shape(x, y, 0, 8, c => { c.moveTo(-19, side * -1.2); c.quadraticCurveTo(0, side * 3.4, 19, side * -1.2) }, '#7b4a31', { line: 2.6 })
    p.shape(x, y, 0, 8.4, c => { c.moveTo(-18, side * -1.4); c.quadraticCurveTo(0, side * 3, 18, side * -1.4) }, '#b5764c', { line: 0.6, paint: true })
  }
  candle(p, 155, 35)
  lemons(p, 138, 57)
  const hoop = current && hoopFits(current, table, years)
  const things = []
  if (upset) things.push({ x: upset.x, y: upset.y, r: upsetSize })
  if (hoop && !(upset && upset.day === current.day)) {
    const R = hoopSize(current)
    things.push({ x: current.x, y: current.y, r: R }, { x: current.x + R + 9, y: current.y + 9.5, r: 2.6 }, { x: current.x + R + 8, y: current.y - 6, r: 5 })
  }
  // The glass that went over is somebody's, so it is missing from its place.
  const fell = upset && (upset.kind === 'wine' || upset.kind === 'berry') ? (upset.seat === 'feast' ? 'mother' : upset.seat) : null
  // The table is laid a piece at a time, from one end to the other, and cleared the same way.
  const pieces = []
  if (table === 'dinner') {
    pieces.push(() => loaf(p, 40, 55, -0.3))
    here.forEach(s => {
      const y = 60 + s.side * 35.5, child = !['mother', 'father', 'grandmother'].includes(s.id)
      pieces.push(() => {
        napkin(p, ...clearOf(s.x - 20, y + 1, 5, things), 0.06 * s.side, s.x + s.side)
        const [px, py] = clearOf(s.x, y, 10.6, things)
        plate(p, px, py, 11.4, s.x * 3 + s.side)
        if (served > 0) soup(p, px, py, 1 - eaten, s.x + s.side)
        cutlery(p, px, py, s.side)
      }, () => fell === s.id || glass(p, ...clearOf(s.x + 14.5, y - s.side * 13.5, 3.8, things), child ? 9 : 10.5, child ? 3.3 : 3.6, child ? 0 : 0.55 - eaten * 0.35))
    })
    pieces.push(() => bottle(p, 125, 75), () => jug(p, 23, 75, 2.6))
  } else if (table === 'breakfast') {
    here.forEach(s => pieces.push(
      () => toast(p, ...clearOf(s.x - 8, 60 + s.side * 36, 7.6, things), served ? 1 - eaten : 1),
      () => cup(p, ...clearOf(s.x + 9, 60 + s.side * 33, 6.6, things), 0.5 * s.side, served ? 1 - eaten : 0)
    ))
    pieces.push(() => moka(p, 124, 74), () => jug(p, 23, 75, 2.6))
  }
  pieces.slice(0, Math.ceil(laid * pieces.length)).forEach(draw => draw())
  if (cat) {
    const r = rng(cat), [x, y] = [[190, 66], [178, 48], [200, 50]][Math.floor(r() * 3)]
    curled(p, x, y, 2.2 + r() * 2.4, breath)
  }
  if (upset && table !== 'bare') {
    if (upset.kind === 'wine' || upset.kind === 'berry') tipped(p, upset)
    if (salted) salt(p, upset)
  }
  if (hoop && !(upset && upset.day === current.day)) {
    mending(p, current, stitched, lift, astray)
    if (current.r > 6) spectacles(p, current.x - current.r - 17, current.y - 4, 0.42)
  }
}
