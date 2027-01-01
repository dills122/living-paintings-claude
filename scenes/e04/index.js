import { layout, hash, HOUSES, LEVELS, VIEW } from './land.js'
import { YEAR, almanac, clamp, smooth, crop, snowAt } from './season.js'
import { catAt, drawCat } from './cat.js'

// A fixed table of chance for marks that are drawn every frame.
const CHANCE = Float64Array.from({ length: 2048 }, (_, i) => hash('chance', i))
const rnd = (a, b = 0, c = 0) => CHANCE[(a * 131 + b * 37 + c * 577 + 11) & 2047]
const lerp = (a, b, t) => a + (b - a) * t
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(lerp(v, q[i], clamp(t))).toString(16).padStart(2, '0')).join('') }
const alpha = (h, a) => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${clamp(a)})` }

// Night and day plates. Every colour in the print comes from this table.
const NIGHT = {
  paper: '#e9dfc6', key: '#0b1522', skyHigh: '#1d3550', skyLow: '#bcc3a9', ridge: '#101d2c',
  hillFar: '#33525f', hillNear: '#1a3341', treeFar: '#27434f', treeNear: '#0c1c27',
  bankFar: '#22394a', bankNear: '#13232f', lip: '#8a9c94', mist: '#93aaae',
  waterFar: '#8fabb1', waterNear: '#3b6078', waterDeep: '#25475f', waterGreen: '#4f7f7f', dullFar: '#5a5f58', dullNear: '#46443d',
  fallow: '#5b6450', reed: '#a3a27c', cedar: '#0d2024', cedarFar: '#1e3b41',
  wall: '#17191d', roof: '#4a5254', roofLit: '#6b716a', dead: '#2a3a44', moon: '#f8efcf', moonWarm: '#f1dca0', amber: '#ffb648', ember: '#e8792b',
  rice: '#2f5a50', sprout: '#5f8a72', gold: '#8c7a46', stone: '#a9b1aa', mud: '#3a2f29', silt: '#5b5850', coat: '#141d2b', straw: '#8d8a72', maple: '#4a3236'
}
const DAY = {
  paper: '#e9dfc6', key: '#2b3a44', skyHigh: '#6f9db4', skyLow: '#f0e2c4', ridge: '#4f7078',
  hillFar: '#84a39c', hillNear: '#3f6358', treeFar: '#6f9189', treeNear: '#2c4c43',
  bankFar: '#8a9378', bankNear: '#4d5a41', lip: '#c9c08f', mist: '#dfe3d4',
  waterFar: '#dbe5da', waterNear: '#9fc0c2', waterDeep: '#7ea9b1', waterGreen: '#a9c6b0', dullFar: '#a89a7c', dullNear: '#7d6c52',
  fallow: '#8b9260', reed: '#cfc38b', cedar: '#274a3c', cedarFar: '#5b8070',
  wall: '#5a4a3a', roof: '#8a7a5e', roofLit: '#a39272', dead: '#6b6a5e', moon: '#f8efcf', moonWarm: '#f1dca0', amber: '#ffcf80', ember: '#d98a4a',
  rice: '#6b9a55', sprout: '#93b870', gold: '#d8b04e', stone: '#e4dfcf', mud: '#7a5a40', silt: '#a39a80', coat: '#34495c', straw: '#ecd9a2', maple: '#b5593a'
}
// Snow replaces the ground plates and leaves water, walls and light alone.
const SNOW = {
  hillFar: ['#dfe5e1', '#7f97a1'], hillNear: ['#e9ece6', '#6d8794'], bankFar: ['#eef0ea', '#93a8ae'], bankNear: ['#f3f3ec', '#8ba1a9'],
  lip: ['#ffffff', '#c9d5d4'], roof: ['#f1f1ea', '#aebdc0'], roofLit: ['#ffffff', '#c9d5d4'], dead: ['#e3e7e2', '#93a5ab'], ridge: ['#8fa7ae', '#33495a'],
  dullFar: ['#f4f4ee', '#a3b4b8'], dullNear: ['#eceee9', '#90a4ab'], fallow: ['#e2e6df', '#7d9299'], mist: ['#f3f3ec', '#a9babd'], skyHigh: ['#a9bcc2', '#2b4254'], treeFar: ['#93aaa9', '#3d5662']
}
const memo = new Map()
function inks(dark, snow) {
  dark = Math.round(dark * 60) / 60; snow = Math.round(snow * 20) / 20
  const id = dark * 1000 + snow
  let out = memo.get(id)
  if (out) return out
  if (memo.size > 200) memo.clear()
  out = {}
  for (const k in NIGHT) {
    out[k] = mix(DAY[k], NIGHT[k], dark)
    if (snow && SNOW[k]) out[k] = mix(out[k], mix(SNOW[k][0], SNOW[k][1], dark), snow * (k === 'treeFar' ? 0.6 : 0.92))
  }
  memo.set(id, out)
  return out
}

function trace(ctx, points, close) {
  ctx.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1])
  if (close) ctx.closePath()
}

// Still wood grain, pressed into every plate.
function woodgrain(w, h) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d'), img = g.createImageData(w, h)
  const row = Array.from({ length: h + 8 }, (_, i) => hash('row', i))
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const bend = y + 3.2 * Math.sin(x / 97 + y / 61) + 2 * Math.sin(x / 41 - y / 23)
    const i = Math.floor(bend), f = bend - i
    const a = row[(i + h) % h], b = row[(i + 1 + h) % h]
    let n = Math.imul(x * 374761393 + y * 668265263 ^ 0x5bd1e995, 1274126177); n ^= n >>> 15
    const v = (lerp(a, b, f) - 0.5) * 0.75 + ((n >>> 0) / 2 ** 32 - 0.5) * 0.55
    const p = 4 * (y * w + x)
    img.data[p] = img.data[p + 1] = img.data[p + 2] = v > 0 ? 255 : 0
    img.data[p + 3] = Math.abs(v) * 46
  }
  g.putImageData(img, 0, 0)
  return c
}

function cedar(ctx, x, y, h, color, key, seed, cap) {
  const w = h * (0.17 + 0.07 * hash(seed, 'w')), n = h > 46 ? 9 : h > 18 ? 6 : 4
  ctx.beginPath()
  ctx.moveTo(x, y - h)
  for (let i = 1; i <= n; i++) {
    const u = i / n, r = w * u ** 0.72 * (0.8 + 0.4 * hash(seed, i))
    ctx.lineTo(x + r, y - h * (1 - u * 0.94)); ctx.lineTo(x + r * 0.62, y - h * (1 - u * 0.94) - h * 0.012)
  }
  ctx.lineTo(x + w * 0.12, y); ctx.lineTo(x - w * 0.12, y)
  for (let i = n; i >= 1; i--) {
    const u = i / n, r = w * u ** 0.72 * (0.8 + 0.4 * hash(seed, -i))
    ctx.lineTo(x - r * 0.62, y - h * (1 - u * 0.94) - h * 0.012); ctx.lineTo(x - r, y - h * (1 - u * 0.94))
  }
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  if (key && h > 22) { ctx.strokeStyle = key; ctx.lineWidth = 0.8; ctx.stroke() }
  if (cap && h > 9) {
    // Snow lies along one side of each branch.
    ctx.fillStyle = cap; ctx.beginPath()
    for (let i = 1; i <= n; i++) {
      const u = i / n, r = w * u ** 0.72 * 0.78, yy = y - h * (1 - u * 0.94)
      ctx.moveTo(x - r, yy); ctx.quadraticCurveTo(x - r * 0.4, yy - h * 0.09, x + r * 0.25, yy - h * 0.075); ctx.quadraticCurveTo(x - r * 0.3, yy - h * 0.02, x - r, yy)
    }
    ctx.fill()
  }
}

// A thatched farmhouse in four plates: wall, roof, lit roof edge, ridge cap.
function farmhouse(ctx, x, y, w, ink, lit, flip, seed) {
  const h = w * 0.62
  ctx.save(); ctx.translate(x, y); ctx.scale(flip, 1)
  // A yard of dark earth, and warm light lying on it if anyone is home.
  for (const [rx, ry, a] of [[0.72, 0.15, 0.30], [0.60, 0.10, 0.45]]) { ctx.fillStyle = alpha(ink.bankNear, a); ctx.beginPath(); ctx.ellipse(0, 0, w * rx, h * ry, 0, 0, 7); ctx.fill() }
  ctx.fillStyle = ink.wall
  ctx.fillRect(-w * 0.4, -h * 0.42, w * 0.8, h * 0.42)
  const roof = [[-w * 0.58, -h * 0.34], [-w * 0.44, -h * 0.55], [-w * 0.27, -h * 0.95], [w * 0.22, -h * 0.95], [w * 0.42, -h * 0.55], [w * 0.58, -h * 0.34]]
  if (!lit) roof[2][1] += h * 0.09, roof.splice(3, 0, [-w * 0.02, -h * 0.82])
  ctx.beginPath(); trace(ctx, roof, true)
  ctx.fillStyle = lit ? ink.roof : ink.dead; ctx.fill()
  ctx.strokeStyle = alpha(ink.key, 0.55); ctx.lineWidth = Math.max(0.5, w * 0.007); ctx.stroke()
  ctx.beginPath(); trace(ctx, [[w * 0.22, -h * 0.95], [w * 0.42, -h * 0.55], [w * 0.58, -h * 0.34], [w * 0.24, -h * 0.34]], true)
  ctx.fillStyle = lit ? ink.wall : ink.dead; ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1
  if (lit) {
    ctx.beginPath(); trace(ctx, [[-w * 0.31, -h * 0.94], [-w * 0.25, -h * 1.05], [w * 0.21, -h * 1.05], [w * 0.27, -h * 0.94]], true)
    ctx.fillStyle = ink.wall; ctx.fill()
    ctx.strokeStyle = ink.roofLit; ctx.lineWidth = Math.max(0.6, w * 0.009)
    ctx.beginPath(); ctx.moveTo(-w * 0.57, -h * 0.345); ctx.lineTo(w * 0.57, -h * 0.345); ctx.stroke()
  }
  // Thatch cuts, and a hedge that is clipped only while somebody lives here.
  ctx.strokeStyle = alpha(ink.key, 0.4); ctx.lineWidth = Math.max(0.4, w * 0.005); ctx.beginPath()
  for (let i = 0; i < 9; i++) { const u = (i + hash(seed, i)) / 9; ctx.moveTo(lerp(-w * 0.27, w * 0.2, u), -h * 0.9); ctx.quadraticCurveTo(lerp(-w * 0.36, w * 0.21, u), -h * 0.6, lerp(-w * 0.54, w * 0.23, u), -h * 0.36) }
  ctx.stroke()
  ctx.fillStyle = ink.treeNear
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(w * (0.36 + (lit ? 0.09 : 0.07) * i), -h * 0.03, w * (lit ? 0.075 : 0.10), h * (lit ? 0.11 : 0.15 + 0.11 * Math.sin(i * 1.1 + 0.6) ** 2), 0, 0, 7); ctx.fill() }
  ctx.restore()
}

// Paper windows and the light they throw, drawn live so they can be lit and put out.
function windows(ctx, x, y, w, ink, glow, flip) {
  const h = w * 0.62
  ctx.save(); ctx.translate(x, y); ctx.scale(flip, 1)
  ctx.fillStyle = alpha(ink.amber, 0.30 * glow); ctx.beginPath(); trace(ctx, [[-w * 0.31, 0], [w * 0.03, 0], [0, h * 0.13], [-w * 0.42, h * 0.13]], true); ctx.fill()
  ctx.fillStyle = mix(ink.straw, ink.amber, glow)
  ctx.globalAlpha = 0.45 + 0.55 * glow
  ctx.fillRect(-w * 0.30, -h * 0.33, w * 0.17, h * 0.21); ctx.fillRect(-w * 0.08, -h * 0.33, w * 0.10, h * 0.21)
  ctx.globalAlpha = 1; ctx.fillStyle = ink.wall
  for (let i = 1; i < 4; i++) ctx.fillRect(-w * 0.30 + w * 0.17 * i / 4 - 0.5, -h * 0.33, Math.max(0.6, w * 0.008), h * 0.21)
  ctx.fillRect(-w * 0.30, -h * 0.235, w * 0.32, Math.max(0.6, h * 0.014))
  ctx.restore()
}

// A moon cut as a stack of slits. phase: 0 new, 0.5 full. stir: 0 still, 1 scattered.
function slitMoon(ctx, x, y, r, phase, stir, ink, seed, tick, strength, broken) {
  const pitch = Math.max(1.15, r * 0.115), cos = Math.min(0.80, Math.cos(2 * Math.PI * phase)), waxing = phase < 0.5
  const rows = Math.ceil(r / pitch), tail = Math.abs(phase - 0.5) > 0.3 ? 0 : r > 5 ? Math.round(rows * 1.15) : 1
  // A thin moon is too narrow to hold together as slits alone, so one curved cut lies under them.
  const slim = smooth(0.45, 0.75, cos) * (1 - clamp(stir * 1.6))
  if (slim > 0.02 && r > 2) {
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, Math.PI / 2, !waxing); ctx.ellipse(x, y, r * cos, r, 0, Math.PI / 2, -Math.PI / 2, waxing)
    ctx.globalAlpha = strength * slim * (broken ? 0.45 : 0.9); ctx.fillStyle = ink.moon; ctx.fill()
  }
  for (let i = -rows; i <= rows + tail; i++) {
    const dy = i * pitch, u = (dy + r) / (2 * r)
    let half = dy < r ? Math.sqrt(Math.max(0, r * r - dy * dy)) : r * (0.50 - 0.40 * (dy - r) / (tail * pitch)) * (0.4 + rnd(seed, i + 60))
    if (half < r * 0.05 || (broken && rnd(seed, i + 60, 3) < broken)) continue
    const wob = Math.sin(tick * 1.7 + i * 1.9 + rnd(seed) * 9)
    const shift = r * (0.02 + 0.08 * Math.max(0, u - 0.35)) * (rnd(seed, i + 60, 1) - 0.5) * 2 + r * wob * (0.015 + 0.5 * stir) * clamp(u + stir)
    let a = -half, b = half
    if (dy < r) { if (waxing) a = half * cos; else b = -half * cos }
    if (b - a < 0.4) continue
    const thin = dy < r ? lerp(0.97, 0.52, clamp((u - 0.15) / 0.85) ** 1.3) : 0.36
    ctx.fillStyle = u > 0.62 ? ink.moonWarm : ink.moon
    ctx.globalAlpha = strength * (dy < r ? 1 : 0.85) * (1 - 0.35 * stir)
    const h = pitch * thin * (1 - 0.4 * stir), cx = x + shift
    ctx.beginPath()
    ctx.moveTo(cx + a, y + dy); ctx.quadraticCurveTo(cx + a + h, y + dy - h * 0.55, cx + a + Math.min(2 * h, (b - a) / 2), y + dy - h / 2)
    ctx.lineTo(cx + b - Math.min(2 * h, (b - a) / 2), y + dy - h / 2)
    ctx.quadraticCurveTo(cx + b - h, y + dy - h * 0.55, cx + b, y + dy)
    ctx.lineTo(cx + b - Math.min(2 * h, (b - a) / 2), y + dy + h / 2); ctx.lineTo(cx + a + Math.min(2 * h, (b - a) / 2), y + dy + h / 2)
    ctx.closePath(); ctx.fill()
  }
  ctx.globalAlpha = 1
}

export function mount(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false })
  let land, scale = 1, still = false, sheets = {}, cutting = {}, grain, openWater, notWater
  const sheet = () => {
    const c = document.createElement('canvas')
    c.width = canvas.width; c.height = canvas.height
    const g = c.getContext('2d'); g.setTransform(scale, 0, 0, scale, 0, 0)
    return { c, g }
  }
  const houseWidth = h => (land.t(h.k) * 1.18 + 13) * lerp(0.60, 1, land.q)
  const houseX = h => { const m = houseWidth(h) * 0.6 + 14; return clamp(land.xAt(h.k, h.s), m, land.W - m) }

  // Everything that only changes with season and history. One pair of sheets for day, one for night,
  // each cut from a fixed almanac moment so a fresh visit prints the same picture as a long one.
  // It is a generator so the next pair can be cut in slices while it is still out of sight.
  function* bake(state, day, dark) {
    const date = almanac(day), snow = Math.round(snowAt(day) * 8) / 8, ink = inks(dark, snow)
    const { W, t, lip, centre, half, xAt, fields } = land
    const under = sheet(), over = sheet(), g = under.g
    const top = lip(LEVELS, centre(LEVELS)) - 6
    const autumn = smooth(285, 305, date) * (1 - smooth(330, 345, date)), cap = snow > 0.35 ? mix(ink.treeNear, ink.lip, 0.35 + 0.5 * snow) : null

    const sky = g.createLinearGradient(0, 18, 0, top + 12)
    sky.addColorStop(0, ink.skyHigh); sky.addColorStop(0.35, mix(ink.skyHigh, ink.skyLow, 0.25)); sky.addColorStop(1, ink.skyLow)
    g.fillStyle = sky; g.fillRect(0, 0, W, 300)

    // The ridge: one flat black plate with a cedar-toothed edge.
    const ridge = x => top - 10 + 13 * Math.sin(x / W * 5.2 + 0.9) + 5 * Math.sin(x / W * 13 + 2)
    g.beginPath(); g.moveTo(0, 500)
    for (let x = 0; x <= W; x += 3.2) g.lineTo(x, ridge(x) - 7 * rnd(Math.round(x / 3.2), 5) - (Math.round(x / 3.2) % 2 ? 3 : 0))
    g.lineTo(W, 500); g.closePath(); g.fillStyle = ink.ridge; g.fill()

    // Hillside, terraces and trees, painted from the top down so near things cover far ones.
    for (let k = LEVELS - 1; k >= 0; k--) {
      const far = k / (LEVELS - 1), T = t(k)
      const hill = mix(ink.hillNear, ink.hillFar, far ** 0.8)
      const edge = []
      for (let i = 0; i <= 90; i++) edge.push([W * i / 90, lip(k + 1, W * i / 90)])
      const strip = g.createLinearGradient(0, land.Y(k + 1) - T * 0.3, 0, land.Y(k))
      strip.addColorStop(0, mix(hill, ink.mist, 0.04 + 0.12 * far)); strip.addColorStop(1, hill)
      g.beginPath(); trace(g, edge); g.lineTo(W, VIEW); g.lineTo(0, VIEW); g.closePath()
      g.fillStyle = strip; g.fill()

      // Earth banks between the fields, hatched like a cut block.
      const bank = mix(ink.bankNear, ink.bankFar, far), n = 80
      const upper = [], lower = []
      for (let i = 0; i <= n; i++) {
        const s = lerp(-1.05, 1.05, i / n), x = xAt(k, s), e = Math.sqrt(Math.max(0, 1 - Math.abs(s / 1.05) ** 5))
        const y0 = lip(k, x) + 0.24 * T / 0.8, y1 = lip(k + 1, x)
        upper.push([x, lerp(y0, y1, e)]); lower.push([x, y0])
      }
      g.beginPath(); trace(g, upper.concat(lower.reverse()), true); g.fillStyle = bank; g.fill()
      g.save(); g.clip()
      g.lineWidth = Math.max(0.5, T * 0.008)
      g.strokeStyle = snow > 0.5 ? alpha(ink.key, 0.30) : alpha(ink.lip, 0.20 + 0.14 * far)
      g.beginPath()
      const cut = Math.max(3.2, T * 0.052)
      for (let x = xAt(k, -0.97), i = 0; x < xAt(k, 0.97); x += cut, i++) {
        const y = lip(k + 1, x), v = rnd(i, k, 7)
        if (snow > 0.5 && v < 0.6) continue
        g.moveTo(x + v * cut, y + 1.5); g.lineTo(x + v * cut - T * 0.012, y + T * (0.05 + 0.13 * v))
      }
      g.stroke(); g.restore()

      // Forest on both flanks.
      const gap = Math.max(4.2, T * 0.21)
      if (k < LEVELS - 1) for (let row = 0; row < 2; row++) for (let x = -gap; x < W + gap; x += gap) {
        const i = Math.round(x / gap) + 1, v = rnd(i, k, row + 20)
        const px = x + (v - 0.5) * gap * 1.4, s = Math.abs((px - centre(k)) / half(k))
        const keep = k < 1 ? 9 : 1.1 + 0.10 * v
        if (s < keep) continue
        if (HOUSES.some(h => Math.abs(h.k - k - 0.4) < 1.1 && Math.abs(px - houseX(h)) < 0.72 * houseWidth(h))) continue
        const h = T * (0.75 + 0.75 * rnd(i, k, row + 30)) + 5
        let tint = mix(ink.treeNear, ink.treeFar, far ** 0.7 * 0.95 + (row ? 0 : 0.10) + 0.10 * v)
        if (autumn && rnd(i, k, row + 40) < 0.22) tint = mix(tint, ink.maple, autumn * (0.75 - 0.4 * far))
        cedar(g, px, lip(k, px) - T * (row ? 0.05 : 0.55), h, tint, null, 'c' + k + row + i, cap && mix(cap, tint, 0.34 + 0.3 * far))
      }
      // Valley mist pools on the left, thin between the far rows, then one quiet bank in front of them.
      const veil = (x, y, rx, ry, a) => {
        g.save(); g.translate(x, y); g.scale(rx, ry)
        const v = g.createRadialGradient(0, 0, 0, 0, 0, 1)
        v.addColorStop(0, alpha(ink.mist, a)); v.addColorStop(0.45, alpha(ink.mist, a * 0.84)); v.addColorStop(0.75, alpha(ink.mist, a * 0.34)); v.addColorStop(1, alpha(ink.mist, 0))
        g.fillStyle = v; g.fillRect(-1, -1, 2, 2); g.restore()
      }
      const shore = (centre(k) - half(k)) / W
      if (k > 3 && k < 15) veil(-0.05 * W, land.Y(k) - T * 0.35, clamp(shore + 0.10, 0.17, 0.65) * W, T * 1.2, 0.44 * Math.sin(Math.PI * (k - 1) / 14))
      if (k % 2) yield
      if (k === 3) { veil(0.02 * W, 392, 0.34 * W, 74, 0.80); veil(0.16 * W, 436, 0.26 * W, 46, 0.62); veil(-0.02 * W, 330, 0.24 * W, 40, 0.42) }
    }
    // A wiped gradation down the right flank keeps the weight of the hill there.
    const wipe = g.createLinearGradient(W * 0.72, 0, W, 0)
    wipe.addColorStop(0, alpha(ink.key, 0)); wipe.addColorStop(1, alpha(ink.key, 0.42 * (1 - 0.6 * snow)))
    g.fillStyle = wipe; g.fillRect(W * 0.72, top + 4, W * 0.28, VIEW)

    // What has grown where nobody works any more, and the houses.
    const o = over.g
    const homes = below => HOUSES.forEach((h, i) => { if (h.k >= below && h.k < below + 1) farmhouse(o, houseX(h), lip(h.k, houseX(h)), houseWidth(h), ink, state.houses[i].lit, h.s > 0 ? 1 : -1, 'h' + i) })
    let level = LEVELS
    for (const f of fields.slice().sort((a, b) => b.k - a.k)) {
      if (level > f.k) yield
      while (level > f.k) homes(--level)
      const mine = state.fields[f.id], far = f.k / (LEVELS - 1), years = (day - mine.since) / YEAR, n = f.front.length - 1
      const wide = f.box.x1 - f.box.x0
      const at = (u, d) => { const c = clamp(Math.round(Math.acos(1 - 2 * clamp(u, 0.02, 0.98)) / Math.PI * n), 1, n - 1); return [f.front[c][0], lerp(f.front[c][1], f.back[c][1], d)] }
      if (mine.kept) {
        if (mine.stumps && years < 5) for (let i = 0; i < 9; i++) {
          const [x, y] = at((i + rnd(f.id, i, 50)) / 9, 0.2 + 0.6 * rnd(f.id, i, 51)), r = f.t * 0.045 + 0.6
          o.fillStyle = ink.key; o.fillRect(x - r, y - r, r * 2, r * 1.2); o.fillStyle = ink.straw; o.beginPath(); o.ellipse(x, y - r, r, r * 0.42, 0, 0, 7); o.fill()
        }
        continue
      }
      // The ground under old trees goes nearly black: the gap has to read from across a room.
      const shade = smooth(3, 11, years)
      if (shade > 0) { o.globalAlpha = 0.72 * shade * (1 - 0.6 * snow); o.fillStyle = ink.cedar; o.fill(f.path); o.globalAlpha = 1 }
      const reeds = Math.round(wide / Math.max(1.8, f.t * 0.042))
      o.lineWidth = Math.max(0.6, f.t * 0.014)
      o.strokeStyle = alpha(ink.reed, clamp(years * 1.6) * lerp(0.95, 0.25, smooth(5, 12, years)) * (1 - 0.6 * snow))
      o.beginPath()
      for (let i = 0; i < reeds; i++) {
        const [x, y] = at(rnd(f.id, i, 52), 0.85 * rnd(f.id, i, 53)), h = f.t * (0.13 + 0.16 * rnd(f.id, i, 54))
        o.moveTo(x, y); o.quadraticCurveTo(x + h * 0.1, y - h * 0.7, x + h * 0.45, y - h)
      }
      o.stroke()
      const trees = Math.round(clamp(wide / (f.t * 0.24), 4, 36)), spots = []
      for (let i = 0; i < trees; i++) {
        const age = years - 0.8 - 3 * rnd(f.id, i, 55)
        if (age <= 0) continue
        const [x, y] = at((i + rnd(f.id, i, 56)) / trees, 0.10 + 0.74 * rnd(f.id, i, 57))
        spots.push([x, y, (f.t * 1.45 + 6) * (1 - Math.exp(-age / 8)) * (0.7 + 0.5 * rnd(f.id, i, 58)), i])
      }
      spots.sort((a, b) => a[1] - b[1])
      for (const [x, y, h, i] of spots) cedar(o, x, y, h, mix(ink.cedar, ink.cedarFar, far * 0.55 + 0.30 * rnd(f.id, i, 59)), alpha(ink.key, 0.6), 'f' + f.id + '/' + i, cap)
    }
    while (level > 0) homes(--level)

    // Foreground grass, so the picture has a near edge.
    o.fillStyle = snow > 0.4 ? ink.bankNear : ink.key
    o.beginPath(); o.moveTo(0, VIEW)
    for (let x = 0; x <= W; x += 4) o.lineTo(x, lip(0, x) + 6)
    o.lineTo(W, VIEW); o.closePath(); o.fill()
    o.strokeStyle = ink.key; o.lineWidth = 1.5; o.beginPath()
    for (let i = 0; i < W / 5; i++) {
      const x = i * 5 + 4 * hash('g', i), clump = Math.max(0, Math.sin(x / 71 + 0.6) * Math.sin(x / 27 + 1) + 0.25), h = 5 + 46 * clump * hash('gh', i)
      if (hash('gk', i) > 0.35 + clump) continue
      o.moveTo(x, lip(0, x) + 8); o.quadraticCurveTo(x + 1, lip(0, x) - h * 0.6, x + (hash('gl', i) - 0.35) * h * 0.7, lip(0, x) - h)
    }
    o.stroke()
    return { under: under.c, over: over.c }
  }

  // Which pair this moment needs. Changes of history land at noon, season moves in three-day steps.
  // Unseen pairs are cut one slice a frame: tonight's from noon, tomorrow's from midnight.
  function sheetFor(frame, dark, seen) {
    const { state, day, dayProgress } = frame
    const index = Math.floor((dark ? day + dayProgress - 0.5 : day) / 3), name = dark ? 'night' : 'day'
    const key = [index, state.houses.map(h => +h.lit).join(''), state.fields.map(f => +f.kept).join('')].join()
    if (sheets[name]?.key === key) return sheets[name]
    if (cutting[name]?.key !== key) cutting[name] = { key, work: bake(structuredClone(state), index * 3 + 1.5, dark) }
    let step
    do step = cutting[name].work.next(); while (seen && !step.done)
    if (step.done) { sheets[name] = { key, ...step.value }; cutting[name] = null }
    return sheets[name]
  }
  function lay(layer, day, night, dark) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    if (day) ctx.drawImage(day[layer], 0, 0)
    if (night) { ctx.globalAlpha = day ? dark : 1; ctx.drawImage(night[layer], 0, 0); ctx.globalAlpha = 1 }
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
  }

  const column = (f, x) => {
    // Front and back of a field at a given x.
    const { front, back } = f
    let i = 0
    while (i < front.length - 2 && front[i + 1][0] < x) i++
    const u = clamp((x - front[i][0]) / (front[i + 1][0] - front[i][0] || 1))
    return [lerp(front[i][1], front[i + 1][1], u), lerp(back[i][1], back[i + 1][1], u)]
  }

  function drawField(f, frame, ink, sec) {
    const { state, signals } = frame, mine = state.fields[f.id], far = f.k / (LEVELS - 1)
    const wet = signals.water[f.id], { box } = f, tone = f.tone, wide = box.x1 - box.x0, snow = signals.snow
    const grows = crop(f, signals.date), job = signals.work?.field === f.id ? signals.work : null
    const reach = job ? lerp(box.x0, box.x1, job.done) : 0
    const burst = state.breach?.field === f.id

    if (mine.kept) {
      const base = burst ? mix(ink.mud, ink.key, 0.15) : mix(mix(ink.dullNear, ink.dullFar, far), ink.key, 0.14 * tone * (1 - snow)), earth = ctx.createLinearGradient(0, box.y0, 0, box.y1)
      earth.addColorStop(0, mix(base, ink.waterFar, 0.16)); earth.addColorStop(0.5, base); earth.addColorStop(1, mix(base, ink.key, 0.38 * (1 - 0.8 * snow)))
      ctx.fillStyle = earth
    } else ctx.fillStyle = mix(mix(ink.fallow, ink.bankFar, far * 0.6), ink.key, (0.12 + 0.2 * tone) * (1 - 0.8 * snow))
    ctx.fill(f.path)
    if (wet > 0) {
      const sheen = ctx.createLinearGradient(0, box.y0, 0, box.y1)
      const near = mix(mix(mix(ink.waterNear, ink.waterFar, far * 0.9), ink.waterGreen, 0.55 * f.hue), ink.key, 0.22 * signals.cloud + 0.25 * snow * signals.dark), glowing = mix(ink.waterFar, '#e9a98c', 0.62 * frame.twilight)
      sheen.addColorStop(0, mix(near, glowing, 0.35 + 0.3 * tone + 0.3 * frame.twilight)); sheen.addColorStop(0.55, mix(near, ink.waterDeep, 0.15 * tone)); sheen.addColorStop(1, mix(near, ink.waterDeep, 0.75 * (1 - 0.6 * far)))
      ctx.globalAlpha = wet; ctx.fillStyle = sheen; ctx.fill(f.path); ctx.globalAlpha = 1
    }
    if (mine.kept) {
      ctx.save(); ctx.clip(f.path)
      if (wet < 1 && f.t > 14 && (burst || !grows.rice) && snow < 0.8) {
        // Rows of last year's stubble in dull earth.
        ctx.globalAlpha = (1 - wet) * 0.55 * (1 - snow); ctx.strokeStyle = ink.key; ctx.lineWidth = Math.max(0.7, f.t * 0.034); ctx.setLineDash([Math.max(0.6, f.t * 0.016), f.t * 0.085])
        for (let i = 1; i < 8; i++) { ctx.lineDashOffset = f.t * 0.05 * (i % 2); ctx.stroke(f.rows[i - 1]) }
        // The furrows between them stay wet and keep a little of the sky.
        ctx.globalAlpha = (1 - wet) * (burst ? 0.2 : 0.42 - 0.12 * signals.dark) * (1 - snow); ctx.strokeStyle = mix(ink.waterFar, '#e9a98c', 0.7 * frame.twilight); ctx.lineWidth = Math.max(0.6, f.t * 0.016)
        for (let i = 0; i < 6; i++) { ctx.setLineDash([f.t * (0.10 + 0.5 * rnd(f.id, i, 40)), f.t * (0.5 + 0.9 * rnd(f.id, i, 41))]); ctx.lineDashOffset = f.t * 3 * rnd(f.id, i, 42); ctx.stroke(f.furrows[i]) }
        ctx.setLineDash([]); ctx.globalAlpha = 1
      }
      const night = signals.dark * (1 - signals.cloud), full = Math.sin(Math.PI * signals.moon) ** 1.4, { x, y, r } = f.moon
      if (wet > 0.02) {
        const light = 0.42 * wet * night * full
        if (light > 0.01) {
          const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 4.2)
          glow.addColorStop(0, alpha(ink.moon, light)); glow.addColorStop(0.4, alpha(ink.moon, light * 0.31)); glow.addColorStop(1, alpha(ink.moon, 0))
          ctx.fillStyle = glow; ctx.fillRect(x - r * 4.2, box.y0, r * 8.4, box.y1 - box.y0)
        }
        // Ruled ripples travel with the wind and quicken in rain.
        if (f.t > 12) {
          ctx.strokeStyle = alpha(ink.waterFar, 0.34 * wet); ctx.lineWidth = Math.max(0.6, f.t * 0.009); ctx.beginPath()
          const drift = sec * f.t * (0.055 + 0.10 * signals.rain)
          for (const [u, v, l] of f.ripples) {
            const px = box.x0 + (u * wide + drift * (0.6 + v)) % wide, py = lerp(box.y0, box.y1, v)
            ctx.moveTo(px - l, py); ctx.lineTo(px + l, py)
          }
          ctx.stroke()
        }
        // Harrowed silt clouds the water behind the ox and settles by dusk.
        if (job?.task === 'harrow') {
          ctx.globalAlpha = 0.66 * wet; ctx.fillStyle = ink.silt; ctx.fillRect(box.x0, box.y0, reach - box.x0, box.y1 - box.y0)
          ctx.globalAlpha = 0.34; ctx.strokeStyle = ink.mud; ctx.lineWidth = Math.max(0.6, f.t * 0.02)
          ctx.save(); ctx.beginPath(); ctx.rect(box.x0, box.y0, reach - box.x0, box.y1 - box.y0); ctx.clip()
          for (let i = 0; i < 7; i++) ctx.stroke(f.rows[i])
          ctx.restore(); ctx.globalAlpha = 1
        }
        // On moonless nights the water still has a few stars in it.
        const stars = wet * night * (1 - full) ** 2
        if (stars > 0.05) {
          ctx.fillStyle = alpha(ink.moon, 0.85 * stars)
          for (let i = 0; i < Math.min(14, f.ripples.length); i++) { const [u, v] = f.ripples[i], e = clamp(f.t * (0.014 + 0.012 * rnd(f.id, i, 43)), 0.7, 1.9); ctx.fillRect(box.x0 + u * wide, lerp(box.y0, box.y1, v), e * 2.2, e) }
        }
      }
      if (grows.rice && !burst) {
        // Seedlings let the moon through whole; tall rice leaves only glints.
        ctx.save()
        if (job?.task === 'plant') { ctx.beginPath(); ctx.rect(box.x0, box.y0, reach - box.x0, box.y1 - box.y0); ctx.clip() }
        if (job?.task === 'reap') { ctx.beginPath(); ctx.rect(reach, box.y0, box.x1 - reach, box.y1 - box.y0); ctx.clip() }
        const leaf = mix(mix(ink.sprout, ink.rice, smooth(0.2, 0.8, grows.rice)), ink.gold, grows.gold)
        ctx.globalAlpha = 0.80 * smooth(0.15, 0.9, grows.rice); ctx.fillStyle = leaf; ctx.fill(f.path); ctx.globalAlpha = 1
        ctx.restore()
      }
      if (wet > 0.35 && night > 0.02 && full > 0.03) slitMoon(ctx, x, y, r, signals.moon, (1 - wet) * 1.2 + 0.25 * signals.rain, ink, f.id, sec, clamp(night * 1.2) * smooth(0.03, 0.09, full) * (1 - 0.35 * grows.rice), 0.66 * smooth(0.2, 0.9, grows.rice))
      if (grows.rice && !burst && f.t > 9) {
        ctx.save()
        if (job?.task === 'plant') { ctx.beginPath(); ctx.rect(box.x0, box.y0, reach - box.x0, box.y1 - box.y0); ctx.clip() }
        if (job?.task === 'reap') { ctx.beginPath(); ctx.rect(reach, box.y0, box.x1 - reach, box.y1 - box.y0); ctx.clip() }
        const leaf = mix(mix(ink.sprout, ink.rice, smooth(0.2, 0.8, grows.rice)), ink.gold, grows.gold), tall = smooth(0.12, 0.9, grows.rice)
        for (let i = 6; i >= 0; i--) {
          ctx.lineWidth = f.t * (0.035 + 0.05 * tall); ctx.setLineDash([Math.max(0.7, f.t * (0.018 + 0.014 * tall)), f.t * lerp(0.06, 0.028, tall)]); ctx.lineDashOffset = f.t * 0.04 * (i % 2)
          ctx.strokeStyle = mix(leaf, i % 2 ? ink.key : ink.moon, i % 2 ? 0.28 : 0.10); ctx.stroke(f.rows[i])
        }
        ctx.setLineDash([]); ctx.restore()
      }
      if (signals.rain > 0.05 && f.t > 14 && snow < 0.3 && wet > 0.1) {
        // Rings where drops land.
        ctx.strokeStyle = alpha(ink.waterFar, 0.55 * signals.rain * wet); ctx.lineWidth = Math.max(0.5, f.t * 0.008); ctx.beginPath()
        for (let i = 0; i < f.ripples.length; i++) {
          const beat = sec * 0.7 + rnd(f.id, i, 70) * 5, n = Math.floor(beat), u = beat - n, e = f.t * 0.11 * u
          const px = box.x0 + rnd(n, i, 71) * wide, py = lerp(box.y0, box.y1, 0.1 + 0.85 * rnd(n, i, 72))
          ctx.moveTo(px + e, py); ctx.ellipse(px, py, e, e * 0.4, 0, 0, 7)
        }
        ctx.stroke()
      }
      ctx.restore()
      if (grows.racks > 0) {
        // Sheaves hung to dry along the bank.
        ctx.globalAlpha = grows.racks; ctx.fillStyle = mix(ink.gold, ink.straw, 0.35)
        const step = f.t * 0.078, h = f.t * 0.15
        for (let x = box.x0 + wide * 0.16, i = 0; x < box.x1 - wide * 0.18; x += step, i++) {
          const y1 = column(f, x)[0] - f.t * 0.05
          ctx.beginPath(); ctx.moveTo(x, y1 - h); ctx.lineTo(x + step * 0.5, y1 - h * 0.05 * rnd(i, 80)); ctx.lineTo(x - step * 0.5, y1); ctx.closePath(); ctx.fill()
        }
        ctx.globalAlpha = 1
      }
    }
    ctx.strokeStyle = mix(ink.lip, ink.bankNear, 0.25 + 0.3 * (1 - wet)); ctx.lineWidth = Math.max(0.9, f.t * 0.028); ctx.stroke(f.edge)
    ctx.strokeStyle = alpha(ink.key, 0.85); ctx.lineWidth = Math.max(0.55, f.t * 0.011); ctx.stroke(f.path)
  }

  // Where a bank burst: mud across the field below. Afterwards, a stretch of pale stone for good.
  function drawBreaks(state, ink) {
    const spot = f => { const x = lerp(f.box.x0, f.box.x1, 0.5 + 0.22 * (f.tone - 0.5)); return [x, column(f, x)[0]] }
    for (const id in state.walls) {
      const f = land.fields[id], [x, y] = spot(f), T = f.t, sw = T * 0.17 * lerp(0.6, 1, land.q), sh = Math.max(1.1, T * 0.075)
      ctx.lineWidth = Math.max(0.4, T * 0.01); ctx.strokeStyle = ink.key
      for (let row = 0; row < 3; row++) for (let i = -3; i < 3; i++) {
        const px = x + (i + (row % 2) * 0.5) * sw, py = column(f, clamp(px + sw / 2, f.box.x0, f.box.x1))[0] + T * 0.025 + row * sh
        ctx.fillStyle = mix(ink.stone, ink.bankNear, 0.42 + 0.38 * rnd(+id, row, i + 90)); ctx.beginPath(); ctx.roundRect(px, py, sw * 0.94, sh * 0.92, sh * 0.35); ctx.fill(); if (T > 25) ctx.stroke()
      }
    }
    if (!state.breach) return
    const f = land.fields[state.breach.field], [x, y] = spot(f), T = f.t, drop = land.t(f.k - 1)
    ctx.fillStyle = ink.mud; ctx.beginPath(); ctx.moveTo(x - T * 0.55, y - T * 0.14); ctx.quadraticCurveTo(x, y + T * 0.02, x + T * 0.55, y - T * 0.12)
    ctx.quadraticCurveTo(x + T * 0.42, y + drop * 0.30, x + T * 1.25, y + drop * 0.62); ctx.quadraticCurveTo(x + T * 0.2, y + drop * 0.86, x - T * 1.05, y + drop * 0.66)
    ctx.quadraticCurveTo(x - T * 0.40, y + drop * 0.30, x - T * 0.55, y - T * 0.14); ctx.fill()
    ctx.strokeStyle = alpha(ink.key, 0.45); ctx.lineWidth = Math.max(0.6, T * 0.012); ctx.stroke()
    // Runnels where the water went.
    ctx.beginPath(); for (let i = -3; i < 4; i++) { ctx.moveTo(x + i * T * 0.11, y - T * 0.04); ctx.quadraticCurveTo(x + i * T * 0.12, y + drop * 0.35, x + i * T * (0.24 + 0.06 * rnd(i + 9, 98)), y + drop * (0.62 + 0.12 * rnd(i + 9, 99))) } ctx.stroke()
    ctx.fillStyle = ink.stone
    for (let i = 0; i < 16; i++) { ctx.beginPath(); ctx.ellipse(x + (rnd(i, 95) - 0.5) * T * 1.6, y + drop * (0.30 + 0.42 * rnd(i, 96)), T * (0.02 + 0.04 * rnd(i, 97)), T * 0.022, 0, 0, 7); ctx.fill() }
  }

  // The channels the neighbours cut round a gap: a single line of water down the side of the trees.
  function drawDitches(state, ink, frame) {
    const { fields, xAt, lip, t } = land, chains = []
    for (let k = LEVELS - 1; k > 0; k--) {
      // Runs of given-up fields on this level that have been bypassed.
      const row = fields.filter(f => f.k === k), runs = []
      for (const f of row) {
        const gone = !state.fields[f.id].kept && f.id in state.ditches, last = runs.at(-1)
        if (gone && last?.open) last.b = f.s1
        else if (gone) runs.push({ a: f.s0, b: f.s1, open: true })
        else if (last) last.open = false
      }
      for (const { a, b } of runs) {
        const near = chains.find(c => c.k === k + 1 && c.a < b && c.b > a)
        // Run on the side that still has fields to water; round the outside if the whole level is gone.
        let s = 1, side = -1
        if (b < 0.99 || a > -0.99) {
          const left = a > -0.99 && (b > 0.99 || (near && Math.abs(near.s - a) < Math.abs(near.s - b)))
          s = left ? a : b; side = left ? -1 : 1
        }
        if (near) { near.k = k; near.a = a; near.b = b; near.s = s; near.steps.push([k, s, side]) } else chains.push({ k, a, b, s, steps: [[k, s, side]] })
      }
    }
    ctx.lineJoin = ctx.lineCap = 'round'
    for (const { steps } of chains) {
      const [k0, s0, side0] = steps[0], T0 = t(k0), path = [], start = xAt(k0, s0)
      path.push([start + side0 * T0 * 0.8, lip(k0 + 1, start + side0 * T0 * 0.8) + T0 * 0.03])
      for (const [k, s] of steps) {
        const T = t(k), x = xAt(k, s) + (s > 0.99 ? T * 0.08 : 0)
        path.push([x, lip(k + 1, x) + T * 0.17], [x, lip(k, x) - T * 0.02])
      }
      const [k1, , side1] = steps.at(-1), T = t(k1 - 1), end = path.at(-1)
      path.push([end[0] + side1 * T * 0.10, end[1] + T * 0.18], [end[0] + side1 * T * 0.34, end[1] + T * 0.27])
      const width = i => Math.max(1.7, 0.078 * lerp(0.8, 1, land.q) * t(lerp(k0, k1, i / path.length)))
      const run = (w, c, short = 0) => {
        ctx.strokeStyle = c
        let from = path[0]
        for (let i = 1; i < path.length - short; i++) {
          const to = i < path.length - 1 ? [(path[i][0] + path[i + 1][0]) / 2, (path[i][1] + path[i + 1][1]) / 2] : path[i]
          ctx.lineWidth = w * width(i); ctx.beginPath(); ctx.moveTo(...from); ctx.quadraticCurveTo(path[i][0], path[i][1], ...to); ctx.stroke(); from = to
        }
      }
      const { dark, cloud } = frame.signals
      ctx.lineCap = 'butt'; run(1.7, ink.key, 1); ctx.lineCap = 'round'; run(0.95, mix(mix(ink.waterNear, ink.waterFar, 0.75), ink.moon, 0.10 + 0.22 * dark * (1 - cloud)))
      // Broken light sliding down the channel.
      // The channel has no lip where it opens into the field; it just spreads.
      const [mx, my] = path.at(-1), spread = t(k1 - 1)
      ctx.strokeStyle = alpha(mix(ink.waterFar, ink.moon, 0.4), 0.75); ctx.lineWidth = Math.max(0.6, spread * 0.013); ctx.beginPath()
      for (let i = 0; i < 4; i++) { const w = spread * (0.10 + 0.09 * i), cx = mx + side1 * spread * 0.09 * i, cy = my + spread * 0.045 * i; ctx.moveTo(cx - w, cy); ctx.lineTo(cx + w, cy) }
      ctx.stroke()
      ctx.setLineDash([5, 13]); ctx.lineDashOffset = -frame.sec * 14; run(0.42, mix(ink.waterFar, ink.moon, 0.9 - 0.4 * cloud)); ctx.setLineDash([])
    }
  }

  // Water dropping through an open gate into the field below.
  function drawSpill(signals, ink, sec) {
    const { xAt, lip, t } = land, { gates } = signals
    if (signals.walk === null) return
    for (let k = 1; k < LEVELS; k++) {
      const into = land.fields.find(f => f.k === k - 1 && f.s0 <= gates[k] && f.s1 >= gates[k]), wet = into ? signals.water[into.id] : 0
      const on = LEVELS - 1 - k, open = smooth(on + 0.05, on + 0.15, signals.walk) * (1 - smooth(on + 0.75, on + 1.15, signals.walk))
      if (open < 0.02 || !wet) continue
      const x = xAt(k, gates[k]), y = lip(k, x), T = t(k)
      ctx.globalAlpha = open; ctx.strokeStyle = mix(ink.waterFar, ink.moon, 0.6); ctx.lineWidth = Math.max(0.7, T * 0.016); ctx.beginPath()
      for (let i = 0; i < 6; i++) { const u = (i - 2.5) * T * 0.026; ctx.moveTo(x + u, y - T * 0.02); ctx.lineTo(x + u * 1.35, y + T * (0.24 + 0.05 * Math.sin(sec * 9 + i * 2.3))) }
      ctx.stroke()
      // Rings spreading from where it lands.
      ctx.save(); ctx.clip(into.path); ctx.beginPath()
      for (let i = 0; i < 3; i++) { const u = (sec * 0.45 + i / 3) % 1, e = T * (0.12 + 0.75 * u); ctx.moveTo(x + e, y + T * 0.32); ctx.ellipse(x, y + T * 0.32, e, e * 0.24, 0, 0, 7) }
      ctx.lineWidth = Math.max(0.6, T * 0.013); ctx.stroke(); ctx.restore(); ctx.globalAlpha = 1
    }
  }

  // Hearth smoke and windows, only where someone is home.
  function drawHomes(state, signals, ink, sec) {
    const { hour, dark, gale } = signals
    const up = Math.max(smooth(16.8, 18, hour), 1 - smooth(5.8, 7, hour))
    HOUSES.forEach((h, i) => {
      if (!state.houses[i].lit) return
      const w = houseWidth(h), x = houseX(h), y = land.lip(h.k, x) - w * 0.64, sway = still ? 0 : sec * 0.33
      windows(ctx, x, land.lip(h.k, x), w, ink, up, h.s > 0 ? 1 : -1)
      const left = [], right = []
      for (let j = 0; j <= 18; j++) {
        const u = j / 18, cx = x + w * ((0.34 + 1.2 * gale) * u * u + 0.05 * Math.sin(6 * u + i * 2 - sway) * u), cy = y - w * 1.05 * u * (1 - 0.5 * gale), r = w * (0.012 + 0.055 * u)
        left.push([cx - r, cy]); right.unshift([cx + r, cy])
      }
      const fade = ctx.createLinearGradient(0, y, 0, y - w * 1.05), a = 0.5 + 0.2 * (1 - dark)
      fade.addColorStop(0, alpha(ink.mist, a)); fade.addColorStop(0.5, alpha(ink.mist, a * 0.45)); fade.addColorStop(1, alpha(ink.mist, 0))
      ctx.beginPath(); trace(ctx, left.concat(right), true); ctx.fillStyle = fade; ctx.fill()
    })
  }

  // One small figure in a straw hat. bend: 0 upright, 1 stooped over the work.
  function figure(x, y, h, d, bend, ink, coat) {
    const hx = x + d * h * 0.34 * bend, hy = y - h * (1 - 0.34 * bend)
    ctx.strokeStyle = coat; ctx.lineWidth = Math.max(0.8, h * 0.07); ctx.beginPath(); ctx.moveTo(x - h * 0.08, y - h * 0.2); ctx.lineTo(x - h * 0.10, y + h * 0.10); ctx.moveTo(x + h * 0.08, y - h * 0.2); ctx.lineTo(x + h * 0.11, y + h * 0.10); ctx.stroke()
    ctx.fillStyle = coat
    ctx.beginPath(); trace(ctx, [[x - h * 0.13, y], [x - h * 0.2, y - h * 0.6], [hx - h * 0.02, hy + h * 0.2], [hx + h * 0.15, hy + h * 0.36], [x + h * 0.14, y]], true); ctx.fill()
    ctx.fillStyle = signalsDark > 0.5 ? ink.key : ink.straw
    ctx.beginPath(); trace(ctx, [[hx - h * 0.3, hy + h * 0.26], [hx, hy], [hx + h * 0.3, hy + h * 0.26]], true); ctx.fill()
    if (signalsDark <= 0.5) { ctx.strokeStyle = ink.key; ctx.lineWidth = Math.max(0.5, h * 0.025); ctx.stroke() }
  }
  let signalsDark = 0

  // The day's job: two people cross one field, and the field changes behind them.
  function drawWork(signals, ink, sec) {
    const job = signals.work
    if (!job) return
    const f = land.fields[job.field], h = f.t * 0.44 + 4, { box } = f, mend = job.task === 'mend'
    const x = lerp(box.x0 + h * 0.4, box.x1 - h * 0.4, still ? Math.round(job.done * 8) / 8 : job.done), swing = still ? 0 : Math.sin(sec * 2.6)
    ctx.globalAlpha = smooth(6.5, 7, signals.hour) * (1 - smooth(17, 17.5, signals.hour))
    if (job.task === 'wall') {
      const wx = lerp(box.x0, box.x1, 0.5 + 0.22 * (f.tone - 0.5)), y = column(f, wx)[0]
      figure(wx - f.t * 0.5, y + f.t * 0.12, h, 1, 0.5 + 0.35 * swing, ink, ink.coat); figure(wx + f.t * 0.45, y + f.t * 0.02, h, -1, 0.5 - 0.35 * swing, ink, ink.coat)
    } else if (mend) {
      // Walking the bank, leaving a trodden line behind: dark in snow, pale in grass.
      ctx.save(); ctx.beginPath(); ctx.rect(box.x0, box.y0 - 9, x - box.x0, box.y1 - box.y0 + 18); ctx.clip()
      ctx.strokeStyle = signals.snow > 0.4 ? ink.key : ink.straw; ctx.setLineDash([f.t * 0.05, f.t * 0.06]); ctx.lineWidth = Math.max(0.9, f.t * 0.032); ctx.stroke(f.edge); ctx.restore(); ctx.setLineDash([])
      figure(x, column(f, x)[0], h, 1, 0.12 + 0.1 * swing, ink, ink.coat)
    } else {
      const [y1, y0] = column(f, x), [z1, z0] = column(f, x - h * 0.5)
      figure(x, lerp(y1, y0, 0.52), h * 0.92, 1, 0.75 + 0.2 * swing, ink, ink.coat); figure(x - h * 0.5, lerp(z1, z0, 0.16), h, 1, 0.75 - 0.2 * swing, ink, ink.coat)
    }
    ctx.globalAlpha = 1
  }

  function drawBirds(signals, ink, sec) {
    const b = signals.birds
    if (!b) return
    const spot = (id, i, n) => { const f = land.fields[id], x = lerp(f.box.x0, f.box.x1, 0.22 + 0.5 * rnd(n, id, 120) + 0.045 * (i - 2) + 0.02 * rnd(i, n, 121)), [y1, y0] = column(f, x); return [x, lerp(y1, y0, 0.2 + 0.55 * rnd(i, n, 122)), f.t] }
    ctx.globalAlpha = smooth(6, 6.5, signals.hour) * (1 - smooth(17, 17.6, signals.hour))
    for (let i = 0; i < 5; i++) {
      const [x0, y0, t0] = spot(b.from, i, b.n - 1), [x1, y1, t1] = spot(b.to, i, b.n), u = still ? 1 : clamp(b.flight * 1.25 - i * 0.05), e = smooth(0, 1, u)
      const x = lerp(x0, x1, e), size = lerp(t0, t1, e) * 0.26 + 2.5, up = Math.sin(Math.PI * u), y = lerp(y0, y1, e) - up * (50 + 0.25 * Math.abs(x1 - x0)), d = x1 >= x0 ? 1 : -1
      ctx.fillStyle = '#fdfaf0'; ctx.strokeStyle = ink.key; ctx.lineWidth = Math.max(0.6, size * 0.05); ctx.beginPath()
      if (u > 0.02 && u < 0.98) {
        // Two broad wings, a tucked neck and trailing legs.
        const flap = 0.25 + 0.75 * Math.sin(sec * 10 + i * 2), wing = (tip, back) => { ctx.beginPath(); ctx.moveTo(x + d * size * 0.18, y - size * 0.04); ctx.quadraticCurveTo(x + d * size * 0.10, y - size * 0.55 * flap, x + d * size * tip, y - size * 0.85 * flap); ctx.quadraticCurveTo(x - d * size * 0.20, y - size * 0.30 * flap, x - d * size * back, y); ctx.closePath(); ctx.fill(); ctx.stroke() }
        ctx.beginPath(); ctx.moveTo(x - d * size * 0.3, y + size * 0.03); ctx.lineTo(x - d * size * 0.85, y + size * 0.08); ctx.stroke()
        wing(0.02, 0.22)
        ctx.beginPath(); ctx.ellipse(x, y, size * 0.36, size * 0.10, 0, 0, 7); ctx.fill(); ctx.stroke()
        ctx.beginPath(); trace(ctx, [[x + d * size * 0.28, y - size * 0.08], [x + d * size * 0.70, y - size * 0.07], [x + d * size * 0.28, y + size * 0.05]], true); ctx.fill(); ctx.stroke()
        wing(-0.22, 0.34)
        ctx.globalAlpha *= 0.5; ctx.fillRect(x - size * 0.4, lerp(y0, y1, e) + 2, size * 0.8, Math.max(0.7, size * 0.07)); ctx.globalAlpha *= 2
      } else {
        ctx.moveTo(x, y - size * 0.3); ctx.lineTo(x, y); ctx.stroke(); ctx.beginPath()
        ctx.ellipse(x - d * size * 0.1, y - size * 0.46, size * 0.33, size * 0.17, -0.3 * d, 0, 7); ctx.fill(); ctx.stroke()
        ctx.beginPath(); trace(ctx, [[x + d * size * 0.12, y - size * 0.5], [x + d * size * 0.16, y - size * 0.92], [x + d * size * 0.46, y - size * 0.86], [x + d * size * 0.25, y - size * 0.80], [x + d * size * 0.24, y - size * 0.42]], true); ctx.fill(); ctx.stroke()
        const ring = clamp(b.flight * 1.25 - 1 + (b.flight >= 1 ? 1 : 0)), r = size * (0.3 + 0.12 * Math.sin(sec * 1.3 + i))
        ctx.beginPath(); ctx.ellipse(x, y, r * (1 + ring * 0.2), r * 0.3, 0, 0, 7); ctx.strokeStyle = ink.waterFar; ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
  }

  function keeperAt(walk, gates) {
    const { lip, xAt } = land
    const u = clamp(walk, 0, LEVELS - 1.001), k = LEVELS - 1 - Math.floor(u), f = u % 1
    // The last gate feeds the pool. From there the way home is along the bank to the right.
    const gate = j => j ? xAt(j, gates[j]) : Math.min(land.W * 0.94, xAt(1, 0.9)), x0 = gate(k), x1 = gate(k - 1), turn = Math.sign(x1 - x0) || 1
    if (k === 1 && f >= 0.42) { const x = lerp(x0, x1, (f - 0.42) / 0.58); return { x, y: lip(1, x), k, side: 1, rise: 0 } }
    const next = k > 2 ? Math.sign(gate(k - 2) - x1) || 1 : 1, side = lerp(turn, next, smooth(0.80, 1, f))
    if (f < 0.42) return { x: x0, y: lip(k, x0), k, side, rise: 0 }
    if (f < 0.86) { const x = lerp(x0, x1, smooth(0, 1, (f - 0.42) / 0.44) * 0.5 + (f - 0.42) / 0.88); return { x, y: lip(k, x), k, side, rise: 0 } }
    const d = (f - 0.86) / 0.14
    return { x: x1, y: lerp(lip(k, x1), lip(Math.max(0, k - 1), x1), d), k: Math.max(0, k - d), side, rise: d }
  }
  function drawKeeper(signals, ink, sec) {
    const walk = still ? Math.floor(signals.walk) + 0.38 : signals.walk
    const p = keeperAt(walk, signals.gates), h = 0.50 * land.t(p.k) + 5
    const lx = p.x, ly = p.y - h * 0.42 + (still ? 0 : h * 0.02 * Math.sin(sec * 5)), x = lx - p.side * h * 0.66, y = p.rise ? p.y : land.lip(p.k, x)
    // Lit at the top gate, put out at the bottom one.
    const lit = smooth(0, 0.12, walk) * (1 - smooth(LEVELS - 1.25, LEVELS - 1.02, walk))
    ctx.globalAlpha = lit
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, h * 4.2)
    glow.addColorStop(0, alpha(ink.amber, 0.85)); glow.addColorStop(0.16, alpha(ink.amber, 0.42)); glow.addColorStop(0.5, alpha(ink.ember, 0.15)); glow.addColorStop(1, alpha(ink.ember, 0))
    ctx.fillStyle = glow; ctx.fillRect(lx - h * 4.2, ly - h * 4.2, h * 8.4, h * 8.4)
    figure(x, y, h, Math.sign(p.side) || 1, 0, ink, ink.key)
    ctx.strokeStyle = ink.key; ctx.lineWidth = Math.max(0.8, h * 0.045)
    ctx.beginPath(); ctx.moveTo(x, y - h * 0.55); ctx.lineTo(lx, ly - h * 0.2); ctx.stroke()
    ctx.fillStyle = ink.amber; ctx.beginPath(); ctx.ellipse(lx, ly, h * 0.15, h * 0.20, 0, 0, 7); ctx.fill()
    ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.ellipse(lx, ly, h * 0.075, h * 0.12, 0, 0, 7); ctx.fill()
    // Broken amber, only once there is water below to hold it.
    const pool = land.fields.find(f => f.k === Math.max(0, Math.ceil(p.k) - 1) && lx >= f.box.x0 && lx <= f.box.x1)
    const wet = pool ? signals.water[pool.id] : 0
    ctx.fillStyle = ink.amber
    for (let i = 0; i < 8; i++) { ctx.globalAlpha = lit * wet * (0.85 - i * 0.09); const w = h * (0.36 - i * 0.022) * (0.5 + rnd(i, 100)); ctx.fillRect(lx - w / 2 + (rnd(i, 101) - 0.5) * h * 0.18 + h * 0.03 * Math.sin(sec * 3 + i), y + h * (0.62 + i * 0.13), w, Math.max(0.8, h * 0.05)) }
    ctx.globalAlpha = 1
  }

  // The cat, cut in the same flat plates and key line as the people. Night tones her down with everything else.
  function drawPuss(frame, ink) {
    const q = catAt(frame, land, still)
    if (!q || q.shown <= 0) return
    const { dark, cloud } = frame.signals, tone = (day, night) => mix(mix(day, night, dark), ink.key, 0.14 * cloud)
    if (q.ring > 0) {
      // Where she touched the moon, the water closes again.
      const x = q.x + Math.cos(q.face) * q.s * 0.3, y = q.y - q.s * 0.19
      ctx.strokeStyle = alpha(mix(ink.waterFar, ink.moon, 0.5), 0.75 * (1 - q.ring)); ctx.lineWidth = Math.max(0.7, q.s * 0.014); ctx.beginPath()
      for (const late of [0, 0.3]) { const e = q.s * 0.5 * (q.ring - late); if (e > 0) { ctx.moveTo(x + e, y); ctx.ellipse(x, y, e, e * 0.26, 0, 0, 7) } }
      ctx.stroke()
    }
    ctx.globalAlpha = q.shown
    drawCat(ctx, q, { fur: tone('#c9813f', '#8f6038'), far: tone('#96592c', '#5d4130'), white: tone('#efe6d2', '#bcc2b2'), key: ink.key, line: 0.85 / q.s + 0.004, eye: ink.key })
    ctx.globalAlpha = 1
  }

  // Weather is ruled over each plate in the ink that shows on it, and stops at the roofs.
  function drawWeather(signals, ink, sec) {
    const { rain, gale, snow, dark } = signals, { W } = land
    if (rain < 0.03) return
    if (snow > 0.15) {
      ctx.fillStyle = alpha('#fbfaf3', 0.9)
      ctx.beginPath()
      for (let i = 0; i < 420 * rain * lerp(0.4, 1, land.q); i++) {
        const v = rnd(i, 110), r = 0.9 + 2.1 * v * v, y = (rnd(i, 111) * VIEW + sec * (26 + 40 * v)) % VIEW, x = (rnd(i, 112) * W + sec * (6 + 30 * gale) + 14 * Math.sin(sec * 0.6 + i)) % W
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7)
      }
      ctx.fill(); return
    }
    const lines = Math.round((300 + 260 * gale) * lerp(0.36, 1, land.q) * rain), slant = 0.05 + 0.42 * gale, path = new Path2D()
    for (let i = 0; i < lines; i++) {
      const v = rnd(i, 113), l = 46 + 110 * v, y = (rnd(i, 114) * (VIEW + l) + sec * (300 + 160 * v)) % (VIEW + 160) - 160, x = rnd(i, 115) * W * 1.45 - (y + l) * slant
      path.moveTo(x, y); path.lineTo(x - l * slant, y + l)
    }
    ctx.lineWidth = 1.1
    ctx.save(); ctx.clip(openWater); ctx.strokeStyle = alpha(ink.key, lerp(0.34, 0.62, dark)); ctx.stroke(path); ctx.restore()
    ctx.save(); ctx.clip(notWater, 'evenodd'); ctx.strokeStyle = alpha(mix(ink.mist, ink.moon, 0.3), 0.42); ctx.stroke(path); ctx.restore()
  }

  return {
    resize({ widthCss, heightCss, dpr }, { renderScale, motion }) {
      const s = Math.min(2, dpr) * renderScale, w = Math.max(1, Math.round(widthCss * s)), h = Math.max(1, Math.round(heightCss * s))
      still = motion === 'reduced'
      // A tab coming back at the same size keeps its sheets.
      if (land && canvas.width === w && canvas.height === h) return
      canvas.width = w; canvas.height = h
      scale = canvas.height / VIEW
      land = layout(widthCss / heightCss)
      grain ??= woodgrain(512, 512)
      sheets = {}; cutting = {}
      openWater = new Path2D(); notWater = new Path2D()
      const top = land.lip(LEVELS, land.centre(LEVELS)) - 14
      openWater.rect(0, 0, land.W, top); notWater.rect(0, top, land.W, VIEW)
      for (const f of land.fields) {
        const outline = f.front.concat(f.back.slice().reverse())
        f.path = new Path2D(); trace(f.path, outline, true)
        f.edge = new Path2D(); trace(f.edge, f.front)
        f.rows = Array.from({ length: 7 }, (_, i) => { const p = new Path2D(); trace(p, f.front.map((q, c) => [q[0], lerp(q[1], f.back[c][1], (i + 1) / 8)])); return p })
        f.furrows = f.rows.slice(1).map((_, i) => { const p = new Path2D(); trace(p, f.front.map((q, c) => [q[0], lerp(q[1], f.back[c][1], (i + 1.5) / 8)])); return p })
        f.tone = hash('tone', f.id); f.hue = hash('hue', f.id) ** 2
        f.ripples = Array.from({ length: Math.round((f.box.x1 - f.box.x0) / 34) }, (_, i) => [rnd(f.id, i, 1), 0.15 + 0.8 * rnd(f.id, i, 2), f.t * (0.08 + 0.22 * rnd(f.id, i, 3))])
        openWater.addPath(f.path); notWater.addPath(f.path)
      }
      for (const h of HOUSES) {
        const w = houseWidth(h), x = houseX(h), y = land.lip(h.k, x)
        trace(notWater, [[x - w * 0.58, y - w * 0.2], [x - w * 0.27, y - w * 0.6], [x + w * 0.27, y - w * 0.6], [x + w * 0.58, y - w * 0.2], [x + w * 0.4, y], [x - w * 0.4, y]], true)
      }
    },
    draw(base) {
      const { signals, state } = base, { dark, snow } = signals
      const frame = { ...base, twilight: 4 * dark * (1 - dark) * (1 - 0.7 * signals.cloud) }
      // One real second of weather and ripple per real second, whatever the hour in the hamlet.
      const sec = still ? 0 : (base.time / 365000) % 86400, ink = inks(dark, snow)
      signalsDark = dark; frame.sec = sec
      const day = dark < 1 ? sheetFor(frame, 0, true) : null, night = dark > 0 ? sheetFor(frame, 1, true) : null
      if (day && !night && signals.hour > 12) sheetFor(frame, 1, false)
      if (night && !day && signals.hour < 12) sheetFor(frame, 0, false)
      lay('under', day, night, dark)
      if (frame.twilight > 0.01) {
        const top = land.lip(LEVELS, land.centre(LEVELS)), warm = ctx.createLinearGradient(0, 20, 0, top)
        warm.addColorStop(0, 'rgba(232,150,120,0)'); warm.addColorStop(0.45, `rgba(232,150,120,${0.28 * frame.twilight})`); warm.addColorStop(1, `rgba(244,178,120,${0.75 * frame.twilight})`)
        ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = warm; ctx.fillRect(0, 0, land.W, top + 4); ctx.restore()
        ctx.globalAlpha = 0.45; ctx.fillStyle = warm; ctx.fillRect(0, 0, land.W, top - 14); ctx.globalAlpha = 1
      }
      if (signals.cloud > 0.02) { ctx.fillStyle = alpha(mix(ink.ridge, ink.mist, 0.25), 0.55 * signals.cloud); ctx.fillRect(0, 0, land.W, land.lip(LEVELS, land.centre(LEVELS)) - 12) }
      for (let i = land.fields.length - 1; i >= 0; i--) drawField(land.fields[i], frame, ink, sec)
      drawSpill(signals, ink, sec); drawBreaks(state, ink)
      lay('over', day, night, dark)
      drawDitches(state, ink, frame); drawHomes(state, signals, ink, sec); drawWork(signals, ink, sec); drawBirds(signals, ink, sec); drawPuss(frame, ink)
      if (signals.walk !== null) drawKeeper(signals, ink, sec)
      if (signals.gale > 0.02) { ctx.fillStyle = alpha(ink.key, 0.22 * signals.gale); ctx.fillRect(0, 0, land.W, VIEW) }
      drawWeather(signals, ink, sec)
      // Grain and a narrow paper margin hold still over everything.
      ctx.fillStyle = ctx.createPattern(grain, 'repeat')
      ctx.globalAlpha = 0.55; ctx.fillRect(0, 0, land.W, VIEW); ctx.globalAlpha = 1
      const m = lerp(11, 20, land.q)
      ctx.fillStyle = NIGHT.paper
      ctx.beginPath(); ctx.rect(0, 0, land.W, VIEW); ctx.rect(m, m, land.W - 2 * m, VIEW - 2 * m); ctx.fill('evenodd')
      ctx.strokeStyle = ink.key; ctx.lineWidth = 1.3; ctx.strokeRect(m, m, land.W - 2 * m, VIEW - 2 * m)
    },
    dispose() { sheets = {}; cutting = {}; grain = land = openWater = notWater = null; memo.clear(); canvas.width = canvas.height = 1 }
  }
}
