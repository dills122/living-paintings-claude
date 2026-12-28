// Shared drawing helpers. World units are centimetres on the cloth plane.
export const REGION = { x: -10, y: -12, w: 256, h: 144 }
export const EYE = { x: 108, y: 60, z: 230 } // the lamp hook, above the middle of the table
export const TABLE = { x: 150, y: 60, a: 138, b: 51, n: 2.7 }

export function rng(seed) {
  let a = (Math.floor(seed) * 2654435761) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
export function mix(a, b, t) {
  const p = Array.isArray(a) ? a : hex(a), q = Array.isArray(b) ? b : hex(b)
  return p.map((v, i) => v + (q[i] - v) * t)
}
export const css = (c, alpha = 1) => {
  const [r, g, b] = Array.isArray(c) ? c : hex(c)
  return `rgba(${r | 0},${g | 0},${b | 0},${alpha})`
}
export const grey = v => { const g = Math.max(0, Math.min(255, Math.round(v))); return `rgb(${g},${g},${g})` }

export function layer(scale, alpha = false, region = REGION) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(region.w * scale)
  canvas.height = Math.round(region.h * scale)
  const ctx = canvas.getContext('2d', { alpha })
  const reset = () => { ctx.setTransform(scale, 0, 0, scale, -region.x * scale, -region.y * scale); ctx.lineCap = 'round'; ctx.lineJoin = 'round' }
  reset()
  return { canvas, ctx, reset, region, wipe(fill) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(0, 0, canvas.width, canvas.height) }
    reset()
  } }
}

export function tablePath(ctx, grow = 0, wave = 0) {
  const { x, y, a, b, n } = TABLE
  ctx.beginPath()
  for (let i = 0; i <= 720; i++) {
    const t = i / 720 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t)
    const g = grow + wave * Math.sin(t * 150)
    ctx.lineTo(x + Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * (a + g), y + Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * (b + g))
  }
  ctx.closePath()
}
