// Static plates: sky, distance, meadow ground, buildings, foreground willow and sty.
import { GROUPS, ditchAt, fenceZ } from './layout.js'
import { clamp, lerp, mix, poly, ramp, rng, smooth } from './paint.js'

export function camera(w, h) {
  const tall = h > w * 1.05
  const v = tall
    ? { u: h / 844, hy: h * 0.2, f: 0.62 * h, H: 27.5, cx: w * 0.55, camX: -2.6, fig: 1.6 }
    : { u: Math.max(w / 1600, h / 900), hy: h * 0.245, f: 1000 * Math.max(w / 1600, h / 900), H: 14.2, cx: w * 0.58, camX: 0, fig: 1.42 }
  const lift = (x, z) => (0.55 * Math.sin(z * 0.05 + 0.9) + 0.35 * Math.sin(x * 0.11 + z * 0.025)) * clamp(z / 45) * v.H / 14.2
  const bow = z => 3.4 * Math.sin((z - 27) / 36) * clamp((z - 27) / 40) * clamp((420 - z) / 200)
  const at = (x, z, up = 0) => [v.cx + v.f * (x + bow(z) - v.camX) / z, v.hy + v.f * (v.H - lift(x, z) - up) / z]
  const depth = y => v.f * v.H / Math.max(1, y - v.hy)
  const px = z => v.f / z
  const [wx, wy] = at(25.8, 52), ws = px(52) * 5.4
  const wash = { x: wx + px(52) * 2.6, y: wy, s: ws }
  const [fx, fy] = at(-43, 92), fs = px(92) * 6.4, u = v.u
  return {
    ...v, w, h, tall, at, depth, px, wash, chimney: [wash.x + ws * 0.42, wash.y - ws * 1.6],
    farm: { x: fx, y: fy, s: fs, chimney: [fx + fs * 0.42, fy - fs * 1.6] },
    mill: { x: v.cx - (tall ? 118 : 250) * u, y: v.hy + 26 * u, s: 30 * u },
    sty: tall ? [w * 0.5, h * 0.988, 92 * u] : [w * 0.262, h * 0.992, 158 * u],
    willow: tall ? { x: w * 0.075, y: h + 14 * u, s: 0.46 * u } : { x: w * 0.078, y: h + 14 * u, s: u }
  }
}

const INK = 'rgba(32,24,18,.7)'

// Soft blotches: a tiny random image stretched until it reads as glaze.
function glaze(c, w, h, cols, rows, seed, alpha, mode, tint) {
  const p = document.createElement('canvas'), r = rng(seed)
  p.width = cols; p.height = rows
  const q = p.getContext('2d'), d = q.createImageData(cols, rows)
  for (let i = 0; i < cols * rows; i++) {
    const n = r()
    d.data[i * 4] = tint ? tint[0] : n * 255; d.data[i * 4 + 1] = tint ? tint[1] : n * 255; d.data[i * 4 + 2] = tint ? tint[2] : n * 255
    d.data[i * 4 + 3] = tint ? 255 * Math.max(0, n * 1.7 - 0.7) : 255
  }
  q.putImageData(d, 0, 0)
  c.save(); c.globalAlpha = alpha; c.globalCompositeOperation = mode; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'
  c.drawImage(p, 0.5, 0.5, cols - 1, rows - 1, 0, 0, w, h); c.restore()
  p.width = 0
}

function sky(c, v) {
  const { w, hy, u } = v, r = rng(11), H = hy + 12 * u
  const g = c.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#6f8f92'); g.addColorStop(0.42, '#9db1a8'); g.addColorStop(0.78, '#d5d0b2'); g.addColorStop(1, '#eee1bb')
  c.fillStyle = g; c.fillRect(0, 0, w, hy + 60 * u)
  c.save(); c.beginPath(); c.rect(0, 0, w, H); c.clip()
  const cols = Math.max(5, Math.round(w / (230 * u)))
  glaze(c, w, H, cols, 8, 41, 0.5, 'source-over', [240, 230, 200])
  glaze(c, w, H, cols + 2, 11, 42, 0.26, 'source-over', [70, 100, 108])
  c.restore()
  for (let i = 0; i < 520; i++) {
    const y = r() * hy, x = r() * w * 1.1 - w * 0.05, l = (14 + r() * 60) * u
    c.strokeStyle = r() < 0.5 ? 'rgba(246,238,210,.05)' : 'rgba(70,98,104,.035)'; c.lineWidth = (0.7 + r() * 2.2) * u; c.lineCap = 'round'
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y - l * 0.07); c.stroke()
  }
}

function ridge(c, v, { base, height, color, foot, seed, bump = 1, x0 = 0, x1 = 1, notch = 0 }) {
  const { w, hy, u, cx } = v, r = rng(seed), ph = [r() * 6, r() * 6, r() * 6, r() * 6]
  const pts = [[x0 * w, hy + foot * u]]
  for (let i = 0; i <= 150; i++) {
    const x = lerp(x0, x1, i / 150) * w, k = (x - cx) / u
    let y = 0.5 + 0.28 * Math.sin(k * 0.006 * bump + ph[0]) + 0.16 * Math.sin(k * 0.017 * bump + ph[1]) + 0.07 * Math.sin(k * 0.05 * bump + ph[2]) + 0.03 * Math.sin(k * 0.21 + ph[3])
    y *= 1 - notch * Math.exp(-((k / 210) ** 2))
    y *= smooth(0, 0.12, i / 150 + (x0 === 0 ? 1 : 0)) * smooth(0, 0.12, 1 - i / 150 + (x1 === 1 ? 1 : 0))
    pts.push([x, hy + (base - y * height) * u])
  }
  pts.push([x1 * w, hy + foot * u])
  poly(c, pts, color)
}

function crag(c, v, x, y, s, seed) {
  const r = rng(seed), top = [], n = 34
  for (let i = 0; i <= n; i++) {
    const t = i / n * 2 - 1, env = Math.pow(1 - Math.abs(t), 0.75)
    top.push([x + t * s * 1.15, y - s * env * (0.74 + 0.26 * Math.sin(i * 0.42 + seed) + 0.12 * Math.sin(i * 1.15 + seed) + r() * 0.13)])
  }
  c.save(); c.beginPath(); top.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath()
  const g = c.createLinearGradient(0, y - s * 1.3, 0, y); g.addColorStop(0, '#7f9ca2'); g.addColorStop(1, '#b4c1b2')
  c.fillStyle = g; c.fill(); c.clip()
  for (let i = 0; i < 150; i++) {
    const a = x + (r() * 2 - 1) * s, b = y - r() * s * 1.2, l = s * (0.06 + r() * 0.2)
    c.strokeStyle = r() < 0.45 ? 'rgba(232,230,206,.32)' : 'rgba(66,92,102,.26)'; c.lineWidth = (0.6 + r() * 1.3) * v.u
    c.beginPath(); c.moveTo(a, b); c.lineTo(a - l * 0.22, b + l); c.stroke()
  }
  c.restore()
}

export function tree(c, x, y, s, color, seed, trunk = '#2e251b') {
  const r = rng(seed), big = s > 26
  c.strokeStyle = trunk; c.lineCap = 'round'
  c.lineWidth = Math.max(0.7, s * 0.055)
  const bend = (r() - 0.5) * s * 0.14
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + bend, y - s * 0.2, x + bend * 0.6, y - s * 0.5); c.stroke()
  if (big) for (const a of [-0.5, 0.42]) { c.lineWidth = s * 0.028; c.beginPath(); c.moveTo(x + bend * 0.8, y - s * 0.26); c.lineTo(x + a * s * 0.5, y - s * 0.56); c.stroke() }
  const wide = 0.32 + r() * 0.14, tall = 0.36 + r() * 0.16, clumps = []
  for (let i = 0; i < (big ? 8 : 5); i++) { const a = r() * 6.28, d = 0.35 + r() * 0.45; clumps.push([x + Math.cos(a) * wide * d * s, y - s * (0.32 + tall) + Math.sin(a) * tall * d * s, s * (0.13 + r() * 0.11)]) }
  clumps.push([x, y - s * (0.32 + tall), s * 0.24])
  c.fillStyle = mix(color, '#18200f', 0.5)
  for (const [a, b, q] of clumps) { c.beginPath(); c.ellipse(a, b, q * 1.12, q, 0, 0, 7); c.fill() }
  const n = big ? 330 : s > 13 ? 90 : 26
  for (let i = 0; i < n; i++) {
    const [a, b, q] = clumps[Math.floor(r() * clumps.length)], t = r() * 6.28, d = Math.sqrt(r()) * 1.22
    const px = a + Math.cos(t) * d * q, py = b + Math.sin(t) * d * q * 0.92
    const light = clamp(0.5 - Math.cos(t - 0.75) * 0.0 - (Math.sin(t) * 0.42 + Math.cos(t) * 0.24) * d + (r() - 0.5) * 0.5)
    c.fillStyle = ramp([mix(color, '#121a0c', 0.62), mix(color, '#20290f', 0.25), color, mix(color, '#d9cf84', 0.42)], light)
    const m = Math.max(0.6, s * (big ? 0.017 : 0.032))
    c.beginPath(); c.ellipse(px, py, m * (1 + r()), m * (0.7 + r() * 0.5), r() * 3, 0, 7); c.fill()
  }
}

// A gabled house. The front gable faces us and the flank runs to one side.
export function house(c, x, y, s, o) {
  const { wall = '#b98f58', roof = '#8b6b43', side = 1, len = 1.7, hgt = 0.62, peak = 0.75, brick = false, door = true, chimney = true, loft = true, seed = 1 } = o
  const r = rng(seed), P = (a, b) => [x + a * s * side, y + b * s]
  const ink = 'rgba(32,22,16,.8)', lw = clamp(s * 0.014, 0.7, 1.8)
  poly(c, [P(0.5, 0), P(0.5 + len, -0.07), P(0.5 + len, -hgt * 0.95), P(0.5, -hgt)], mix(wall, '#2b2018', 0.3), ink, lw)
  poly(c, [P(0, -hgt - peak), P(len * 0.98, -hgt - peak * 0.96), P(0.62 + len, -hgt * 0.84), P(0.6, -hgt * 0.88)], roof, ink, lw)
  for (let i = 0; i < s * 1.1; i++) {
    const t = r(), q = r(), a = lerp(lerp(0, len * 0.98, t), lerp(0.6, 0.62 + len, t), q), b = lerp(-hgt - peak * lerp(1, 0.96, t), -hgt * 0.86, q)
    const [px, py] = P(a, b)
    c.strokeStyle = r() < 0.5 ? 'rgba(40,27,17,.3)' : 'rgba(240,215,160,.26)'; c.lineWidth = lw * 0.8
    c.beginPath(); c.moveTo(px, py); c.lineTo(px + s * 0.035 * side, py + s * 0.08); c.stroke()
  }
  poly(c, [P(-0.5, 0), P(0.5, 0), P(0.5, -hgt), P(0, -hgt - peak), P(-0.5, -hgt)], wall, ink, lw)
  if (brick) {
    c.strokeStyle = 'rgba(70,32,20,.28)'; c.lineWidth = lw * 0.6
    for (let b = 0.06; b < hgt + peak * 0.8; b += 0.075) { const half = b < hgt ? 0.48 : 0.48 * (1 - (b - hgt) / peak); c.beginPath(); c.moveTo(...P(-half, -b)); c.lineTo(...P(half, -b)); c.stroke() }
  } else {
    c.strokeStyle = 'rgba(58,38,24,.75)'; c.lineWidth = lw * 1.7
    for (const [a, b, d, e] of [[-0.5, -hgt, 0.5, -hgt], [-0.2, 0, -0.2, -hgt], [0.24, 0, 0.24, -hgt], [0, -hgt, 0, -hgt - peak * 0.8]]) { c.beginPath(); c.moveTo(...P(a, b)); c.lineTo(...P(d, e)); c.stroke() }
  }
  c.strokeStyle = mix(roof, '#1c130c', 0.35); c.lineWidth = lw * 3.4
  c.beginPath(); c.moveTo(...P(-0.6, -hgt * 0.88)); c.lineTo(...P(0, -hgt - peak)); c.lineTo(...P(0.6, -hgt * 0.88)); c.stroke()
  c.save(); c.beginPath(); for (const p of [P(-0.5, 0), P(-0.5, -hgt), P(0, -hgt - peak), P(0.5, -hgt), P(0.5 + len, -hgt), P(0.5 + len, -0.07), P(0.5, 0)]) c.lineTo(...p); c.closePath(); c.clip()
  for (let i = 0; i < s * 3; i++) {
    const [px, py] = P(-0.5 + r() * (1 + len), -r() * (hgt + peak)), m = Math.min(s, 95) * (0.008 + r() * 0.02)
    c.fillStyle = ['rgba(48,30,18,.2)', 'rgba(236,206,150,.17)', 'rgba(92,96,62,.16)'][i % 3]
    c.beginPath(); c.ellipse(px, py, m * 1.7, m, 0, 0, 7); c.fill()
  }
  c.restore()
  if (door) poly(c, [P(-0.13, 0), P(0.16, 0), P(0.16, -0.4), P(0.02, -0.46), P(-0.13, -0.4)], '#241a14', ink, lw)
  if (loft) poly(c, [P(-0.1, -hgt - 0.12), P(0.1, -hgt - 0.12), P(0.1, -hgt - 0.3), P(-0.1, -hgt - 0.3)], '#2b211b', ink, lw * 0.7)
  if (loft) for (const a of [0.8, 1.25]) if (a < len + 0.3) poly(c, [P(a, -0.2), P(a + 0.2, -0.21), P(a + 0.2, -0.42), P(a, -0.42)], '#2b211b', ink, lw * 0.6)
  if (chimney) poly(c, [P(0.34, -hgt - peak * 0.93), P(0.5, -hgt - peak * 0.93), P(0.5, -hgt - peak - 0.24), P(0.34, -hgt - peak - 0.24)], '#7a4634', ink, lw)

}

function town(c, v) {
  const { cx, hy, u } = v, r = rng(77), k = u * (v.tall ? 0.72 : 1)
  const X = a => cx + (a + 22) * k, Y = b => hy + 25 * u - b * k
  const ink = 'rgba(52,56,58,.55)'
  poly(c, [[X(-150), Y(-6)], [X(-90), Y(3)], [X(80), Y(4)], [X(150), Y(-6)]], '#8e9f7a')
  for (let i = 0; i < 34; i++) {
    const a = -108 + i * 6.3 + r() * 4, s = 8 + r() * 6, b = 9 + r() * 5
    const wall = mix(['#bfa684', '#a98468', '#cbbc9c'][i % 3], '#a9b7ad', 0.3), roof = mix(['#8d5d4b', '#6f6a62', '#7c5546'][i % 3], '#8fa3a3', 0.36)
    poly(c, [[X(a), Y(2)], [X(a + s), Y(2)], [X(a + s), Y(b + 3)], [X(a + s / 2), Y(b + 12 + r() * 4)], [X(a), Y(b + 3)]], wall, ink, 0.6)
    poly(c, [[X(a + s / 2), Y(b + 13)], [X(a + s * 1.35), Y(b + 12)], [X(a + s * 1.5), Y(b + 2)], [X(a + s), Y(b + 2)]], roof, ink, 0.5)
  }
  // Great church with one spire.
  poly(c, [[X(-12), Y(4)], [X(44), Y(4)], [X(44), Y(27)], [X(-12), Y(27)]], '#a9a690', ink, 0.7)
  poly(c, [[X(-12), Y(27)], [X(44), Y(27)], [X(39), Y(44)], [X(-8), Y(44)]], '#748488', ink, 0.7)
  poly(c, [[X(-28), Y(4)], [X(-11), Y(4)], [X(-11), Y(56)], [X(-28), Y(56)]], '#b0aa90', ink, 0.8)
  poly(c, [[X(-19.5), Y(56)], [X(-11), Y(56)], [X(-11), Y(4)], [X(-19.5), Y(4)]], 'rgba(80,88,88,.35)')
  poly(c, [[X(-30), Y(56)], [X(-19.5), Y(116)], [X(-9), Y(56)]], '#5f757c', ink, 0.8)
  c.fillStyle = '#4b5557'
  for (const b of [18, 34, 46]) { c.fillRect(X(-23.5), Y(b + 6), 2 * k, 6 * k); c.fillRect(X(-17), Y(b + 6), 2 * k, 6 * k) }
  for (let i = 0; i < 6; i++) c.fillRect(X(-6 + i * 8), Y(21), 2.4 * k, 11 * k)
  for (const [a, b, q, m] of [[-88, 34, 13, 14], [74, 42, 11, 22], [-52, 25, 9, 10], [98, 24, 10, 9]]) {
    poly(c, [[X(a), Y(2)], [X(a + q), Y(2)], [X(a + q), Y(b)], [X(a), Y(b)]], '#a89d86', ink, 0.7)
    poly(c, [[X(a - 1.5), Y(b)], [X(a + q / 2), Y(b + m)], [X(a + q + 1.5), Y(b)]], '#6b7a7c', ink, 0.7)
  }
  // Wall and gate towers.
  poly(c, [[X(-122), Y(-3)], [X(118), Y(-3)], [X(118), Y(8)], [X(-122), Y(8)]], '#ad9b7c', ink, 0.8)
  c.fillStyle = 'rgba(70,66,56,.35)'; for (let a = -120; a < 116; a += 5) c.fillRect(X(a), Y(10), 2.4 * k, 3 * k)
  for (const a of [-122, -66, -8, 14, 66, 108]) {
    poly(c, [[X(a), Y(-4)], [X(a + 11), Y(-4)], [X(a + 11), Y(16)], [X(a), Y(16)]], '#b5a283', ink, 0.8)
    poly(c, [[X(a - 1), Y(16)], [X(a + 5.5), Y(28)], [X(a + 12), Y(16)]], '#7d6358', ink, 0.7)
  }
  poly(c, [[X(3), Y(-4)], [X(14), Y(-4)], [X(14), Y(6)], [X(3), Y(6)]], '#3f3a34')
  for (const [a, s] of [[-140, 15], [-104, 11], [-92, 14], [-47, 10], [40, 11], [52, 13], [96, 12], [132, 16]]) tree(c, X(a), Y(-7), s * k, '#6f8566', a + 400)
  c.save(); c.translate(X(0), Y(18)); c.scale(1, 0.42)
  const haze = c.createRadialGradient(0, 0, 0, 0, 0, 190 * k)
  haze.addColorStop(0, 'rgba(206,210,186,.27)'); haze.addColorStop(0.6, 'rgba(206,210,186,.2)'); haze.addColorStop(1, 'rgba(206,210,186,0)')
  c.fillStyle = haze; c.fillRect(-190 * k, -190 * k, 380 * k, 380 * k); c.restore()
}

function windmill(c, x, y, s) {
  poly(c, [[x - s * 0.9, y], [x - s * 0.3, y - s * 0.3], [x + s * 0.35, y - s * 0.3], [x + s, y]], '#7f9370')
  poly(c, [[x - s * 0.2, y - s * 0.3], [x + s * 0.2, y - s * 0.3], [x + s * 0.16, y - s * 0.95], [x, y - s * 1.12], [x - s * 0.16, y - s * 0.95]], '#75614e', INK, 0.7)
}

export function sails(c, v, secs, wind) {
  const { x, y, s } = v.mill, turn = secs * 0.22 + 0.5 + wind * 0.4
  c.strokeStyle = '#4c4238'; c.lineWidth = Math.max(0.8, s * 0.045)
  for (const a of [turn, turn + Math.PI / 2]) { c.beginPath(); c.moveTo(x - Math.cos(a) * s * 0.75, y - s * 0.85 - Math.sin(a) * s * 0.75); c.lineTo(x + Math.cos(a) * s * 0.75, y - s * 0.85 + Math.sin(a) * s * 0.75); c.stroke() }
  c.fillStyle = 'rgba(236,226,196,.75)'
  for (let i = 0; i < 4; i++) { c.save(); c.translate(x, y - s * 0.85); c.rotate(turn + i * Math.PI / 2); c.fillRect(s * 0.2, 0, s * 0.52, s * 0.11); c.restore() }
}

export function paintBase(c, v) {
  const { w, h, hy, u, at } = v, r = rng(5)
  sky(c, v)
  crag(c, v, w * (v.tall ? 0.9 : 0.865), hy + 6 * u, 62 * u, 4)
  crag(c, v, w * (v.tall ? 1.06 : 0.955), hy + 8 * u, 86 * u, 9)
  ridge(c, v, { base: 9, height: 40, color: '#9fb3ae', foot: 60, seed: 21, notch: 0.85 })
  // Estuary with sails.
  const est = c.createLinearGradient(0, hy + 2 * u, 0, hy + 16 * u)
  est.addColorStop(0, '#e6e2c8'); est.addColorStop(1, '#a9c0b9')
  c.fillStyle = est; c.fillRect(0, hy + 2 * u, w * 0.62, 15 * u)
  for (let i = 0; i < 7; i++) { const x = w * (0.2 + r() * 0.3), y = hy + (6 + r() * 7) * u; poly(c, [[x, y], [x + 4 * u, y], [x + 1.4 * u, y - 7 * u]], '#f3ecd4', 'rgba(70,80,80,.4)', 0.5) }
  ridge(c, v, { base: 21, height: 30, color: '#89a193', foot: 70, seed: 31, notch: 0.75, bump: 1.6 })
  // Fields between the far hedge and the town walls.
  const far = at(0, 212)[1], top = hy + 20 * u
  const field = c.createLinearGradient(0, top, 0, far)
  field.addColorStop(0, '#93a583'); field.addColorStop(1, '#8b9a5e')
  c.fillStyle = field; c.fillRect(0, top, w, far - top + 6 * u)
  for (let i = 0; i < 44; i++) {
    const t = r(), y = lerp(top + 2 * u, far, t), x = r() * w * 1.1 - w * 0.05, l = (50 + r() * 130) * u * (0.6 + t), d = (2 + 6 * t) * u
    poly(c, [[x, y], [x + l, y - d * 0.4], [x + l * 1.1, y + d], [x + l * 0.06, y + d * 1.4]], ['#c9b566', '#a8ab62', '#7f9562', '#d6c684', '#94a56b'][i % 5])
  }
  town(c, v)
  windmill(c, v.mill.x, v.mill.y, v.mill.s)
  for (let i = 0; i < 120; i++) {
    const t = Math.pow(r(), 0.8), y = lerp(top + 4 * u, far + 4 * u, t), x = r() * w
    if (Math.abs(x - v.cx) < 150 * u * (1.1 - t) && t < 0.6) continue
    tree(c, x, y, (7 + 17 * t) * u, mix('#7c9484', '#5f7440', t), i + 300)
  }

  // Meadow.
  const g = c.createLinearGradient(0, far, 0, h)
  g.addColorStop(0, '#92a06c'); g.addColorStop(0.14, '#7c8a48'); g.addColorStop(0.45, '#5f6e34'); g.addColorStop(1, '#454f25')
  const edge = []; for (let i = 0; i <= 40; i++) { const x = i / 40 * w; edge.push([x, far + Math.sin(i * 0.9) * 1.5 * u]) }
  poly(c, [...edge, [w, h], [0, h]], g)
  for (let i = 0; i < 300; i++) {
    const y = lerp(far + 3, h, Math.pow(r(), 1.3)), z = v.depth(y), x = r() * w, s = v.px(z)
    c.fillStyle = r() < 0.5 ? 'rgba(178,178,84,.1)' : 'rgba(42,58,28,.1)'
    c.beginPath(); c.ellipse(x, y, s * (1.5 + r() * 5), s * (0.4 + r()) * v.H / z * 1.6, 0, 0, 7); c.fill()
  }
  const dabs = Math.round(15000 * Math.min(1.2, w * h / 1.44e6 + 0.25))
  c.lineCap = 'round'
  for (let i = 0; i < dabs; i++) {
    const y = lerp(far + 2, h, r()), z = v.depth(y), x = r() * w, s = v.px(z), l = clamp(s * (0.16 + r() * 0.26), 1.2, 15 * u)
    c.strokeStyle = ['rgba(52,66,28,.42)', 'rgba(150,158,76,.4)', 'rgba(104,120,50,.5)', 'rgba(192,188,104,.28)', 'rgba(40,54,30,.35)'][i % 5]
    c.lineWidth = clamp(s * 0.035, 0.6, 1.8 * u)
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.4) * l * 0.5, y - l); c.stroke()
  }
  for (let i = 0; i < 420; i++) {
    const y = lerp(far + 40 * u, h, r()), z = v.depth(y), s = clamp(v.px(z) * 0.05, 0.6, 2.4 * u)
    c.fillStyle = ['#e8dfb0', '#d9c24f', '#f0ead2', '#b86a48'][i % 9 < 4 ? i % 4 : i % 3]
    c.fillRect(r() * w, y, s, s)
  }
  ditches(c, v)
  // Far hedge with a gap for the road.
  for (let i = 0; i < 64; i++) {
    const x = -190 + i * 6 + r() * 4
    if (x > -8 && x < 9) continue
    const [sx, sy] = at(x, 214 - r() * 6)
    tree(c, sx, sy + 3 * u, (17 + r() * 15) * u * (v.tall ? 0.72 : 1), '#59703f', i + 500)
  }
  road(c, v)
  sides(c, v)
  c.save(); c.beginPath(); c.rect(0, hy + 18 * u, w, h); c.clip()
  const cells = k => [Math.ceil(w / (k * u)), Math.ceil(h / (k * u))]
  glaze(c, w, h, ...cells(120), 51, 0.34, 'soft-light')
  glaze(c, w, h, ...cells(13), 52, 0.2, 'soft-light')
  glaze(c, w, h, ...cells(2.6), 53, 0.2, 'soft-light')
  c.restore()
}

function ribbon(v, x0, x1, z0, z1, n, wob) {
  const L = [], R = []
  for (let i = 0; i <= n; i++) { const z = 1 / lerp(1 / z0, 1 / z1, i / n), k = wob ? wob(z) : 0; L.push(v.at(x0 + k, z)); R.push(v.at(x1 + k * 0.7, z)) }
  return { L, R, all: [...L, ...R.slice().reverse()] }
}

function ditches(c, v) {
  const { u } = v
  for (let g = 0; g <= GROUPS; g++) {
    const d = ditchAt(g), wob = z => 0.13 * Math.sin(z * 0.4 + g * 2), r = rng(700 + g)
    for (const [a, b] of [[d.x0 - 0.6, d.x0], [d.x1, d.x1 + 0.6]]) poly(c, ribbon(v, a, b, d.z0, d.z1, 40, wob).all, 'rgba(176,160,98,.38)')
    const q = ribbon(v, d.x0, d.x1, d.z0, d.z1, 60, wob)
    const [, y0] = v.at(0, d.z0), [, y1] = v.at(0, d.z1), grad = c.createLinearGradient(0, y1, 0, y0)
    grad.addColorStop(0, '#b4c4b2'); grad.addColorStop(0.35, '#86a097'); grad.addColorStop(0.75, '#567570'); grad.addColorStop(1, '#3d5a55')
    poly(c, q.all, grad)
    c.lineJoin = 'round'
    c.strokeStyle = 'rgba(28,38,22,.75)'; c.lineWidth = 2.2 * u; c.beginPath(); q.L.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke()
    c.strokeStyle = 'rgba(28,38,22,.5)'; c.lineWidth = 1.2 * u; c.beginPath(); q.R.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke()
    c.strokeStyle = 'rgba(226,228,202,.5)'; c.lineWidth = 1.3 * u
    for (let i = 0; i < 16; i++) { const z = 28 + r() * r() * 90, p = v.at(lerp(d.x0, d.x1, 0.3 + r() * 0.5), z), p2 = v.at(lerp(d.x0, d.x1, 0.5), z * 1.03); c.beginPath(); c.moveTo(...p); c.lineTo(p[0] + (p2[0] - p[0]) * 0.4, p2[1]); c.stroke() }
    c.strokeStyle = '#3d4f25'
    for (let i = 0; i < 70; i++) {
      const z = 28 + Math.pow(r(), 1.6) * 80, side = r() < 0.5 ? d.x0 : d.x1, [x, y] = v.at(side + wob(z), z), l = v.px(z) * (0.25 + r() * 0.35)
      c.lineWidth = clamp(v.px(z) * 0.04, 0.6, 2 * u); c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * l * 0.5, y - l); c.stroke()
    }
    for (const z of [37 + (g * 13) % 9, 72 + (g * 7) % 15]) {
      const a = v.at(d.x0 - 0.35, z), b = v.at(d.x1 + 0.35, z), a2 = v.at(d.x0 - 0.35, z + 0.8), b2 = v.at(d.x1 + 0.35, z + 0.8)
      poly(c, [a, b, b2, a2], '#a58c63', INK, 0.9)
    }
  }
}

export const ROAD = [[23.4, 43], [23.2, 60], [25, 85], [24, 120], [15, 165], [4, 212], [3, 300], [9, 430], [10, 640]]
export function roadAt(t) {
  const k = clamp(t) * (ROAD.length - 1), i = Math.min(ROAD.length - 2, Math.floor(k)), q = k - i
  const p = ROAD[Math.max(0, i - 1)], a = ROAD[i], b = ROAD[i + 1], n = ROAD[Math.min(ROAD.length - 1, i + 2)]
  const h = j => 0.5 * (2 * a[j] + (b[j] - p[j]) * q + (2 * p[j] - 5 * a[j] + 4 * b[j] - n[j]) * q * q + (3 * a[j] - p[j] - 3 * b[j] + n[j]) * q ** 3)
  return [h(0), h(1)]
}
function road(c, v) {
  const L = [], R = []
  for (let i = 0; i <= 90; i++) { const [x, z] = roadAt(i / 90), k = 1 + z / 260; L.push(v.at(x - k, z)); R.push(v.at(x + k, z)) }
  poly(c, [...L, ...R.reverse()], '#cdb888', 'rgba(84,68,40,.5)', 1)
}

function poplar(c, x, y, s, color, seed) {
  const r = rng(seed)
  c.strokeStyle = '#2e251b'; c.lineWidth = s * 0.03; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - s * 0.4); c.stroke()
  for (let i = 0; i < 300; i++) {
    const t = i < 90 ? r() : Math.pow(r(), 0.85), half = s * 0.13 * Math.sin(Math.PI * Math.pow(0.06 + 0.92 * t, 0.72)), k = r() * 2 - 1
    c.fillStyle = i < 90 ? mix(color, '#141b0d', 0.55) : ramp([mix(color, '#141b0d', 0.45), color, mix(color, '#d9cf84', 0.36)], 0.5 - k * 0.42 + (r() - 0.5) * 0.4)
    const m = s * (i < 90 ? 0.036 : 0.014); c.beginPath(); c.ellipse(x + k * half, y - s * (0.12 + 0.88 * t), m * 0.8, m * 1.7, k * 0.25, 0, 7); c.fill()
  }
}

function sides(c, v) {
  const { at, px } = v, r = rng(61), put = []
  for (let i = 0; i < 46; i++) put.push({ x: -31 - r() * 46, z: 97 + r() * 90, k: 't' })
  for (const [x, z] of [[-61, 66], [-57, 74], [-53, 88], [-49, 99], [-34.5, 97], [-31.5, 104], [-66, 78], [-60, 92]]) put.push({ x, z, k: 't' })
  for (let i = 0; i < 40; i++) put.push({ x: 36 + r() * 52, z: 104 + r() * 90, k: 't' })
  for (const [x, z] of [[54, 78], [59, 84], [52, 92], [63, 90], [57, 99]]) put.push({ x, z, k: 't' })
  for (const [x, z] of [[-39, 118], [-36.8, 121], [-34.6, 124], [-32.4, 127], [30, 128], [32.6, 125], [-70, 100]]) put.push({ x, z, k: 'p' })
  put.push({ x: -43, z: 92, k: 'farm' }, { x: 25.8, z: 52, k: 'wash' }, { x: 45, z: 100, k: 'barn' })
  put.sort((a, b) => b.z - a.z)
  put.forEach((p, i) => {
    const [x, y] = at(p.x, p.z), tone = mix('#46592c', '#76906a', clamp((p.z - 55) / 140))
    if (p.k === 't') tree(c, x, y, px(p.z) * (5.6 + r() * 3.6) * (v.tall ? 0.8 : 1), tone, i + 900)
    if (p.k === 'p') poplar(c, x, y, px(p.z) * (12 + r() * 3) * (v.tall ? 0.7 : 1), tone, i + 60)
    if (p.k === 'farm') house(c, x, y, px(p.z) * 6.4, { wall: '#b8965f', roof: '#8f7243', len: 1.6, seed: 3 })
    if (p.k === 'barn') house(c, x, y, px(p.z) * 5.6, { wall: '#836250', roof: '#69543f', len: 1.9, side: 1, seed: 5, brick: true })
    if (p.k === 'wash') house(c, v.wash.x, v.wash.y, v.wash.s, { wall: '#92684f', roof: '#82693f', len: 1.7, seed: 8, brick: true })
  })
}

// Lane, sty and willow stand nearer than the fence.
export function paintLane(c, v) {
  const { w, h, u, at, px } = v, r = rng(91)
  const lane = []
  for (let i = 0; i <= 40; i++) { const x = -34 + i * 1.7; lane.push(at(x, fenceZ(x) - 0.9 + 0.2 * Math.sin(i * 1.3))) }
  const g = c.createLinearGradient(0, lane[20][1], 0, h)
  g.addColorStop(0, '#8b7345'); g.addColorStop(1, '#58452b')
  poly(c, [[-9, lane[0][1]], ...lane, [w + 9, lane[40][1]], [w + 9, h + 9], [-9, h + 9]], g)
  c.lineCap = 'round'
  for (let i = 0; i < 1700; i++) {
    const y = lerp(lane[20][1] - 4 * u, h, r()), x = r() * w, l = (4 + r() * 22) * u
    c.strokeStyle = ['rgba(50,36,20,.28)', 'rgba(196,168,108,.22)', 'rgba(94,94,44,.3)'][i % 3]; c.lineWidth = (0.8 + r() * 1.8) * u
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y - l * 0.03); c.stroke()
  }
  for (const k of [0.36, 0.62]) {
    c.strokeStyle = 'rgba(48,34,20,.5)'; c.lineWidth = 5 * u
    c.beginPath(); for (let i = 0; i <= 30; i++) { const x = i / 30 * w, y = lerp(lane[20][1], h, k) + Math.sin(i * 0.5 + k * 9) * 3 * u; i ? c.lineTo(x, y) : c.moveTo(x, y) } c.stroke()
  }
  for (let i = 0; i < 520; i++) {
    const t = r(), x = t * w, base = lerp(lane[8][1], lane[32][1], t), edge = r() < 0.7, y = edge ? base + r() * 7 * u : h - r() * 14 * u, l = (6 + r() * (edge ? 9 : 22)) * u
    c.strokeStyle = ['#4d5a28', '#7e8440', '#38431f', '#a09a52'][i % 4]; c.lineWidth = (1 + r()) * u
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x, y - l * 0.6, x + (r() - 0.5) * l, y - l); c.stroke()
  }
}

export function paintFront(c, v, behind, before) {
  sty(c, v)
  willow(c, v, behind, before)
  bramble(c, v)
}

// A dark briar closes the near corner.
function bramble(c, v) {
  const { w, h, u } = v, r = rng(133), k = v.tall ? 0.5 : 1
  c.lineCap = 'round'
  for (let i = 0; i < 26; i++) {
    const x0 = w - (r() * 150 - 20) * u * k, l = (70 + r() * 130) * u * k, a = -0.95 + r() * 1.3
    const x1 = x0 + Math.sin(a) * l * 0.7, y1 = h - l * 0.95, x2 = x0 + Math.sin(a) * l * 1.5, y2 = h - l * (0.35 + r() * 0.4)
    c.strokeStyle = i % 3 ? '#2a1d14' : '#4a2f20'; c.lineWidth = (1.2 + r() * 1.8) * u * k
    c.beginPath(); c.moveTo(x0, h + 6); c.quadraticCurveTo(x1, y1, x2, y2); c.stroke()
    for (let j = 0; j < 13; j++) {
      const t = 0.25 + r() * 0.75, px = lerp(lerp(x0, x1, t), lerp(x1, x2, t), t), py = lerp(lerp(h + 6, y1, t), lerp(y1, y2, t), t), q = (3 + r() * 4.5) * u * k
      c.fillStyle = ['#38451f', '#59652e', '#242f16', '#7c7a3c'][j % 4]
      c.beginPath(); c.ellipse(px + (r() - 0.5) * q * 2, py + (r() - 0.5) * q * 2, q * 1.25, q * 0.62, r() * 3, 0, 7); c.fill()
    }
    if (i % 2) { c.fillStyle = '#e9dcc4'; for (let j = 0; j < 5; j++) { const b = j * 1.257; c.beginPath(); c.arc(x2 + Math.cos(b) * 2.6 * u * k, y2 + Math.sin(b) * 2.6 * u * k, 1.8 * u * k, 0, 7); c.fill() } }
  }
}


function sty(c, v) {
  const [x, y, s] = v.sty, u = v.u
  house(c, x, y, s, { wall: '#7a6042', roof: '#8d7040', len: 0.95, side: v.tall ? 1 : -1, hgt: 0.3, peak: 0.36, chimney: false, loft: false, seed: 12 })
  // Wallow and puddles that hold a little sky.
  c.fillStyle = 'rgba(38,26,15,.75)'; c.beginPath(); c.ellipse(x + s * 0.35, y + 3 * u, s * 0.75, 11 * u, 0, 0, 7); c.fill()
  for (const [a, b, q] of [[0.72, 0.02, 0.2], [3.1, -0.2, 0.34], [4.9, -0.05, 0.26]]) {
    if (v.tall && a > 1) continue
    const px = x + a * s, py = y + b * s
    c.fillStyle = '#3a2b1b'; c.beginPath(); c.ellipse(px, py, q * s * 1.12, q * s * 0.2, 0, 0, 7); c.fill()
    c.fillStyle = '#8f9c8c'; c.beginPath(); c.ellipse(px, py + u, q * s, q * s * 0.145, 0, 0, 7); c.fill()
    c.fillStyle = 'rgba(222,216,186,.6)'; c.beginPath(); c.ellipse(px - q * s * 0.2, py, q * s * 0.55, q * s * 0.05, 0, 0, 7); c.fill()
  }
}

function willow(trunk, v, behind, before) {
  const { x, y, s } = v.willow, r = rng(23), top = y - 478 * s
  let c = behind
  const leaf = ['#333c1c', '#4b5427', '#222a13', '#7b7f45', '#2b3418']
  const shoot = (count, front) => {
    for (let i = 0; i < count; i++) {
      const a = (r() * 2 - 1) * 1.55, l = (120 + r() * 215) * s * (1 - Math.abs(a) * 0.16)
      const x0 = x + a * 38 * s, y0 = top + (r() * 26 - 10 + Math.abs(a) * 12) * s
      const x1 = x0 + Math.sin(a * 0.62) * l * 0.6, y1 = y0 - Math.cos(a * 0.62) * l * 0.72
      const x2 = x0 + Math.sin(a * 0.95) * l * 0.98, y2 = y0 - Math.cos(a * 0.85) * l * 0.93 + Math.pow(Math.abs(a), 2) * 34 * s
      c.strokeStyle = front ? '#2a2016' : '#1f1a10'; c.lineWidth = (1.3 + r() * 2) * s
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x1, y1, x2, y2); c.stroke()
      for (let k = 0; k < 62; k++) {
        const t = 0.16 + 0.86 * Math.pow(r(), 0.8), px = lerp(lerp(x0, x1, t), lerp(x1, x2, t), t), py = lerp(lerp(y0, y1, t), lerp(y1, y2, t), t)
        const dir = Math.atan2(lerp(y1 - y0, y2 - y1, t), lerp(x1 - x0, x2 - x1, t)) + (r() - 0.5) * 1.5, m = (8 + r() * 12) * s
        c.strokeStyle = leaf[Math.floor(r() * (front ? 5 : 3))]; c.lineWidth = (1.5 + r() * 1.3) * s
        c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px + Math.cos(dir) * m * 0.6, py + Math.sin(dir) * m * 0.6, px + Math.cos(dir) * m, py + Math.sin(dir) * m + m * 0.25); c.stroke()
      }
    }
  }
  c.lineCap = 'round'
  shoot(58, false)
  c = trunk; c.lineCap = 'round'
  const pts = [[-72, 6], [-47, -70], [-36, -180], [-38, -290], [-52, -372], [-72, -428], [-64, -482], [-36, -508], [-8, -496], [18, -514], [48, -498], [68, -456], [50, -402], [33, -320], [30, -215], [40, -110], [74, 6]]
  c.fillStyle = '#3f3122'; c.strokeStyle = '#17110c'; c.lineWidth = 2.4 * s; c.beginPath()
  pts.forEach(([a, b], i) => { const n = pts[(i + 1) % pts.length], mx = x + (a + n[0]) / 2 * s, my = y + (b + n[1]) / 2 * s; i ? c.quadraticCurveTo(x + a * s, y + b * s, mx, my) : c.moveTo(mx, my) })
  c.closePath(); c.fill(); c.save(); c.clip()
  for (let i = 0; i < 620; i++) {
    const a = -66 + r() * 134, b = -r() * 505, l = 10 + r() * 40
    c.strokeStyle = a < -4 ? ['rgba(158,130,86,.42)', 'rgba(108,86,56,.55)', 'rgba(28,20,13,.5)'][i % 3] : ['rgba(20,14,9,.55)', 'rgba(70,56,38,.5)', 'rgba(14,10,7,.5)'][i % 3]
    c.lineWidth = (1 + r() * 2.4) * s
    c.beginPath(); c.moveTo(x + a * s, y + b * s); c.quadraticCurveTo(x + (a + 6) * s, y + (b - l / 2) * s, x + (a + (r() - 0.5) * 12) * s, y + (b - l) * s); c.stroke()
  }
  c.fillStyle = '#120d09'; c.beginPath(); c.ellipse(x + 6 * s, y - 330 * s, 11 * s, 25 * s, 0.12, 0, 7); c.fill()
  c.restore()
  for (const [a, b, q] of [[-48, -455, 20], [-16, -480, 23], [22, -476, 21], [48, -450, 18], [6, -440, 16]]) {
    c.fillStyle = '#33271a'; c.beginPath(); c.arc(x + a * s, y + b * s, q * s, 0, 7); c.fill()
    c.strokeStyle = 'rgba(158,130,86,.4)'; c.lineWidth = 2 * s; c.beginPath(); c.arc(x + a * s, y + b * s, q * 0.7 * s, 2.8, 4.7); c.stroke()
  }
  c = before; c.lineCap = 'round'
  shoot(30, true)
}

// By day the watchman sleeps off his shift, his lantern hung on the trunk.
export function drowse(c, v, secs, alpha) {
  if (alpha < 0.02) return
  const { u, h } = v, { x, y, s } = v.willow
  c.save(); c.globalAlpha = alpha; c.lineCap = 'round'
  const my = h - (v.tall ? 6 : 8) * u
  c.save(); c.translate(0, my); c.scale(1, 1 + 0.008 * Math.sin(secs * 1.1)); watchman(c, x + 78 * s, 0, (v.tall ? 40 : 74) * u); c.restore()
  const lx = x + 34 * s, ly = y - 178 * s
  c.strokeStyle = '#17110c'; c.lineWidth = 2 * u; c.beginPath(); c.moveTo(lx - 6 * u, ly - 15 * u); c.lineTo(lx + 9 * u, ly - 17 * u); c.lineTo(lx + 9 * u, ly - 8 * u); c.stroke()
  c.fillStyle = '#4c4436'; c.fillRect(lx + 2 * u, ly - 8 * u, 14 * u, 20 * u); c.strokeRect(lx + 2 * u, ly - 8 * u, 14 * u, 20 * u)
  c.fillStyle = '#b9a873'; c.fillRect(lx + 5.5 * u, ly - 4 * u, 7 * u, 12 * u)
  c.restore()
}

function watchman(c, x, y, k) {
  c.save(); c.translate(x, y); c.scale(k, k); c.lineCap = c.lineJoin = 'round'
  const ink = 'rgba(24,17,12,.9)'
  const limb = (pts, w, col) => { for (const [lw, q] of [[w + 0.05, ink], [w, col]]) { c.strokeStyle = q; c.lineWidth = lw; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke() } }
  limb([[0.1, -0.16], [0.62, -0.42], [0.98, -0.06]], 0.17, '#4b5358')
  limb([[0.05, -0.14], [0.6, -0.12], [1.12, -0.07]], 0.17, '#59636a')
  c.fillStyle = '#241a13'; for (const [a, b] of [[1.03, -0.1], [1.18, -0.12]]) { c.beginPath(); c.ellipse(a, b, 0.07, 0.13, 0.1, 0, 7); c.fill() }
  c.fillStyle = '#8a7142'; c.strokeStyle = ink; c.lineWidth = 0.035
  c.beginPath(); c.moveTo(0.22, 0); c.quadraticCurveTo(0.28, -0.5, -0.02, -0.78); c.quadraticCurveTo(-0.3, -0.76, -0.34, -0.4); c.lineTo(-0.3, 0); c.closePath(); c.fill(); c.stroke()
  limb([[-0.12, -0.6], [0.12, -0.32], [0.34, -0.36]], 0.12, '#967c4a')
  c.fillStyle = '#d2a077'; c.beginPath(); c.ellipse(0.04, -0.88, 0.12, 0.14, 0.3, 0, 7); c.fill(); c.stroke()
  c.fillStyle = '#2b2520'; c.beginPath(); c.ellipse(0.1, -0.93, 0.27, 0.09, 0.5, 0, 7); c.fill(); c.beginPath(); c.ellipse(0.04, -1.01, 0.14, 0.12, 0.4, 0, 7); c.fill()
  c.restore()
}

// Panel grain and a thin varnish, fixed to the picture.
export function paintGrain(c, v) {
  const { w, h, u } = v, r = rng(3)
  c.lineCap = 'butt'
  for (let i = 0; i < 260; i++) {
    const y = r() * h, x = r() * w, l = (40 + r() * 240) * u * (v.tall ? 0.4 : 1)
    c.strokeStyle = r() < 0.5 ? 'rgba(255,240,200,.035)' : 'rgba(40,26,14,.045)'; c.lineWidth = (0.6 + r() * 1.4) * u
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y + (r() - 0.5) * 2 * u); c.stroke()
  }
  const g = c.createRadialGradient(w * 0.56, h * 0.46, h * 0.3, w * 0.52, h * 0.5, Math.max(w, h) * 0.72)
  g.addColorStop(0, 'rgba(90,56,20,0)'); g.addColorStop(1, 'rgba(48,30,12,.2)')
  c.fillStyle = g; c.fillRect(0, 0, w, h)
  // Hairline craquelure, barely there.
  c.lineWidth = 0.5 * u
  for (let i = 0; i < 150; i++) {
    let x = r() * w, y = r() * h, a = r() < 0.7 ? r() * 0.5 - 0.25 : 1.57 + r() * 0.5 - 0.25
    c.strokeStyle = r() < 0.6 ? 'rgba(34,22,12,.085)' : 'rgba(255,244,214,.06)'; c.beginPath(); c.moveTo(x, y)
    for (let j = 0; j < 9; j++) { a += (r() - 0.5) * 0.7; x += Math.cos(a) * 11 * u; y += Math.sin(a) * 11 * u; c.lineTo(x, y) }
    c.stroke()
  }
  const f = c.createLinearGradient(0, h * 0.74, 0, h); f.addColorStop(0, 'rgba(30,20,8,0)'); f.addColorStop(1, 'rgba(30,20,8,.34)')
  c.fillStyle = f; c.fillRect(0, h * 0.74, w, h * 0.26)
  glaze(c, w, h, Math.ceil(w / (3 * u)), Math.ceil(h / (3 * u)), 61, 0.045, 'source-over', [250, 236, 196]); glaze(c, w, h, Math.ceil(w / (3.4 * u)), Math.ceil(h / (3.4 * u)), 62, 0.042, 'source-over', [36, 26, 14])
  c.fillStyle = 'rgba(214,166,84,.055)'; c.fillRect(0, 0, w, h)
}
