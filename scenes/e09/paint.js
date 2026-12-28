// Small drawing helpers. Everything is seeded so the paint never shimmers.
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function mix(a, b, t) {
  const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
  const A = p(a), B = p(b)
  return '#' + A.map((v, i) => Math.round(lerp(v, B[i], clamp(t))).toString(16).padStart(2, '0')).join('')
}
export function ramp(stops, t) {
  const v = clamp(t) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(v))
  return mix(stops[i], stops[i + 1], v - i)
}

export function poly(c, pts, fill, stroke, width = 1) {
  c.beginPath()
  pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y))
  c.closePath()
  if (fill) { c.fillStyle = fill; c.fill() }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke() }
}

const INK = 'rgba(36,25,17,.72)'

// Turning on the spot: narrow a little, then face the other way. Never edge-on.
export const turn = (from, to, t) => { const q = lerp(from, to, clamp(t)); return Math.abs(q) < 0.62 ? (q < 0 ? -0.62 : 0.62) : q }
// A gait that can fade to standing still: animals read only the sine of it.
export const gait = (phase, amount) => Math.asin(clamp(amount) * Math.sin(phase))
// Ease one pose into another.
export function blend(p, q, t) {
  if (t <= 0) return p
  if (t >= 1) return q
  const pair = (k, d) => [0, 1].map(i => lerp((p[k] ?? d)[i], (q[k] ?? d)[i], t)), one = k => lerp(p[k] ?? 0, q[k] ?? 0, t)
  return {
    lean: one('lean'), bob: one('bob'), a: pair('a', [0.25, 0.1]), b: pair('b', [-0.25, -0.1]), l: pair('l', [0.5, 0.3]), r: pair('r', [-0.4, -0.2]),
    face: turn(p.face ?? 1, q.face ?? 1, t), tool: t < 0.5 ? p.tool : q.tool
  }
}

// A jointed peasant. Feet stand at 0,0 and one unit is one metre.
export function person(c, x, y, scale, look, pose) {
  const { top, legs = '#3b3128', skirt, apron, hat = '#2a221c', hatStyle = 'cap', skin = '#d9a77c' } = look
  const { lean = 0, a = [0.25, 0.1], b = [-0.25, -0.1], l = [0.5, 0.3], r = [-0.4, -0.2], face = 1, bob = 0, tool } = pose
  c.save()
  c.translate(x, y - bob * scale)
  c.scale(scale * face, scale)
  c.lineJoin = c.lineCap = 'round'
  const edge = clamp(1.15 / scale, 0.014, 0.045)
  const limb = (x0, y0, a1, a2, l1, l2, w, color, end) => {
    const x1 = x0 + Math.sin(a1) * l1, y1 = y0 + Math.cos(a1) * l1
    const x2 = x1 + Math.sin(a2) * l2, y2 = y1 + Math.cos(a2) * l2
    for (const [width, ink] of [[w + edge * 2, INK], [w, color]]) {
      c.strokeStyle = ink; c.lineWidth = width
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x2, y2); c.stroke()
    }
    if (end) { c.fillStyle = end; c.beginPath(); c.arc(x2, y2, w * 0.62, 0, 7); c.fill() }
    return [x2, y2]
  }
  const shape = (draw, fill) => {
    c.beginPath(); draw(); c.closePath()
    c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = edge; c.stroke()
  }
  const hx = Math.sin(lean) * 0.62, hipY = -0.82, shY = hipY - Math.cos(lean) * 0.6
  const boot = '#231b16'
  if (skirt) {
    for (const [p, q] of [a, b]) limb(0, -0.4, p * 0.8, q, 0.2, 0.17, 0.11, boot)
    const k = (a[0] - b[0]) * 0.17
    shape(() => {
      c.moveTo(-0.17, hipY - 0.06); c.quadraticCurveTo(-0.3, -0.5, -0.31 - Math.max(0, k), -0.16)
      c.quadraticCurveTo(0, -0.07, 0.31 + Math.max(0, k), -0.17); c.quadraticCurveTo(0.29, -0.5, 0.17, hipY - 0.06)
    }, skirt)
    c.strokeStyle = 'rgba(24,17,12,.32)'; c.lineWidth = 0.03
    for (const q of [-0.16, -0.07, 0.03]) { c.beginPath(); c.moveTo(q * 0.6, hipY + 0.04); c.quadraticCurveTo(q * 1.5, -0.5, q * 1.55, -0.16); c.stroke() }
    if (apron) shape(() => { c.moveTo(0.0, hipY); c.lineTo(0.2, hipY); c.quadraticCurveTo(0.3, -0.5, 0.29, -0.27); c.lineTo(0.05, -0.23) }, apron)
  } else {
    for (const [p, q] of [b, a]) {
      const [fx, fy] = limb(0, hipY, p, q, 0.4, 0.4, 0.17, legs)
      c.fillStyle = boot; c.beginPath(); c.ellipse(fx + 0.06, fy + 0.02, 0.14, 0.07, 0, 0, 7); c.fill()
    }
  }
  const armY = shY + 0.12
  limb(hx, armY, r[0], r[1], 0.3, 0.29, 0.12, mix(top, '#1c1510', 0.25), skin)
  shape(() => {
    c.moveTo(-0.2, hipY + (skirt ? 0 : 0.2)); c.quadraticCurveTo(hx - 0.3, (hipY + shY) / 2, hx - 0.17, shY)
    c.quadraticCurveTo(hx, shY - 0.08, hx + 0.17, shY)
    c.quadraticCurveTo(hx + 0.27, (hipY + shY) / 2, 0.21, hipY + (skirt ? 0 : 0.2))
  }, top)
  if (!skirt) { c.strokeStyle = INK; c.lineWidth = 0.05; c.beginPath(); c.moveTo(-0.2, hipY + 0.02); c.lineTo(0.2, hipY + 0.02); c.stroke() }
  c.fillStyle = 'rgba(24,16,11,.26)'; c.beginPath(); c.moveTo(hx + 0.04, shY - 0.02); c.quadraticCurveTo(hx + 0.27, (hipY + shY) / 2, 0.2, hipY); c.lineTo(0.05, hipY); c.closePath(); c.fill()
  c.strokeStyle = 'rgba(255,240,205,.33)'; c.lineWidth = 0.05
  c.beginPath(); c.moveTo(hx - 0.13, shY + 0.05); c.quadraticCurveTo(hx - 0.22, (hipY + shY) / 2, -0.14, hipY); c.stroke()
  const headX = hx + Math.sin(lean) * 0.2 + 0.02, headY = shY - 0.17
  shape(() => c.ellipse(headX, headY, 0.125, 0.15, 0, 0, 7), skin)
  if (scale > 38) {
    c.fillStyle = 'rgba(176,84,58,.5)'; c.beginPath(); c.arc(headX + 0.055, headY + 0.04, 0.036, 0, 7); c.fill()
    c.fillStyle = skin; c.strokeStyle = INK; c.lineWidth = edge * 0.8; c.beginPath(); c.moveTo(headX + 0.115, headY - 0.02); c.lineTo(headX + 0.165, headY + 0.03); c.lineTo(headX + 0.11, headY + 0.04); c.fill(); c.stroke()
    c.fillStyle = '#1d1510'; c.beginPath(); c.arc(headX + 0.068, headY - 0.025, 0.017, 0, 7); c.fill()
    c.beginPath(); c.ellipse(headX + 0.08, headY + 0.085, 0.024, 0.02, 0, 0, 7); c.fill()
  }
  if (hatStyle === 'scarf') shape(() => {
    c.moveTo(headX + 0.09, headY - 0.15); c.quadraticCurveTo(headX - 0.24, headY - 0.26, headX - 0.19, headY + 0.17)
    c.lineTo(headX - 0.01, headY + 0.13); c.quadraticCurveTo(headX - 0.02, headY - 0.05, headX + 0.12, headY - 0.06)
  }, hat)
  else if (hatStyle === 'brim') shape(() => {
    c.moveTo(headX - 0.3, headY - 0.04); c.quadraticCurveTo(headX - 0.13, headY - 0.09, headX - 0.12, headY - 0.23)
    c.lineTo(headX + 0.12, headY - 0.23); c.quadraticCurveTo(headX + 0.13, headY - 0.09, headX + 0.3, headY - 0.04)
  }, hat)
  else shape(() => {
    c.moveTo(headX - 0.16, headY - 0.01); c.quadraticCurveTo(headX - 0.16, headY - 0.23, headX + 0.03, headY - 0.2)
    c.quadraticCurveTo(headX + 0.17, headY - 0.17, headX + 0.15, headY - 0.04)
  }, hat)
  const hand = limb(hx, armY, l[0], l[1], 0.3, 0.29, 0.12, top, skin)
  tool?.(c, hand, edge)
  c.restore()
}

// stand runs from 1 on her feet to 0 with her legs tucked under.
export function sow(c, x, y, scale, face, gallop, stand = 1) {
  c.save(); c.translate(x, y); c.scale(scale * face, scale)
  c.lineJoin = c.lineCap = 'round'
  const hide = '#3d2a20', g = Math.sin(gallop)
  c.translate(0, -0.06 - Math.abs(g) * 0.1 + 0.2 * (1 - stand)); c.rotate(-0.06 * stand + g * 0.05)
  c.strokeStyle = '#211610'; c.lineWidth = 0.13
  for (const [px, k] of [[-0.5, 1], [-0.38, -1], [0.42, -1], [0.54, 1]]) {
    c.beginPath(); c.moveTo(px, -0.3); c.lineTo(px + k * (0.14 + g * 0.16), lerp(-0.3, -0.1, stand)); c.lineTo(px + k * (0.2 + g * 0.3), lerp(-0.26, 0.12, stand)); c.stroke()
  }
  c.fillStyle = hide; c.strokeStyle = '#1b120d'; c.lineWidth = 0.045
  c.beginPath()
  c.moveTo(-0.78, -0.6); c.bezierCurveTo(-0.72, -1.05, 0.05, -1.1, 0.48, -0.9)
  c.quadraticCurveTo(0.72, -0.86, 0.86, -0.62); c.lineTo(1.16, -0.44); c.lineTo(1.13, -0.27)
  c.lineTo(0.8, -0.27); c.bezierCurveTo(0.45, -0.14, -0.4, -0.12, -0.62, -0.3); c.closePath(); c.fill(); c.stroke()
  c.fillStyle = '#5b3c2b'
  c.beginPath(); c.ellipse(-0.1, -0.8, 0.52, 0.11, -0.05, 0, 7); c.fill()
  c.strokeStyle = 'rgba(206,160,116,.5)'; c.lineWidth = 0.03
  for (let i = 0; i < 13; i++) { const q = -0.6 + i * 0.09; c.beginPath(); c.moveTo(q, -0.88 - 0.1 * Math.cos(q * 1.6)); c.lineTo(q - 0.06, -0.97 - 0.1 * Math.cos(q * 1.6)); c.stroke() }
  c.fillStyle = '#b07a62'; c.strokeStyle = '#1b120d'; c.beginPath(); c.ellipse(1.14, -0.355, 0.055, 0.095, 0.1, 0, 7); c.fill(); c.stroke()
  c.fillStyle = 'rgba(18,11,7,.4)'; c.beginPath(); c.ellipse(-0.1, -0.29, 0.55, 0.09, 0.02, 0, 7); c.fill()
  c.fillStyle = '#271911'
  c.beginPath(); c.moveTo(0.6, -0.88); c.lineTo(0.5, -1.08); c.lineTo(0.83, -0.78); c.closePath(); c.fill()
  c.lineWidth = 0.05; c.beginPath(); c.moveTo(-0.77, -0.7); c.quadraticCurveTo(-0.98, -0.9, -0.9, -0.72); c.stroke()
  c.fillStyle = '#e9d3b4'; c.beginPath(); c.arc(0.86, -0.55, 0.028, 0, 7); c.fill()
  c.restore()
}

export function dog(c, x, y, scale, face, gallop, color = '#b98247') {
  c.save(); c.translate(x, y); c.scale(scale * face, scale); c.lineCap = c.lineJoin = 'round'
  const g = Math.sin(gallop), dark = mix(color, '#2a1a0e', 0.35)
  c.translate(0, -0.05 - Math.abs(g) * 0.08); c.rotate(-g * 0.07)
  const leg = (px, reach, col) => {
    for (const [w, q] of [[0.13, INK], [0.075, col]]) {
      c.strokeStyle = q; c.lineWidth = w; c.beginPath(); c.moveTo(px, -0.42)
      c.quadraticCurveTo(px + reach * 0.35, -0.2, px + reach, -0.02 + Math.abs(reach) * 0.12); c.stroke()
    }
  }
  leg(-0.3, -0.42 * g - 0.08, dark); leg(0.3, 0.42 * g + 0.02, dark)
  c.strokeStyle = INK; c.lineWidth = 0.09; c.beginPath(); c.moveTo(-0.36, -0.56); c.quadraticCurveTo(-0.62, -0.58, -0.74, -0.82); c.stroke()
  c.strokeStyle = color; c.lineWidth = 0.045; c.stroke()
  c.fillStyle = color; c.strokeStyle = INK; c.lineWidth = 0.035
  c.beginPath(); c.moveTo(-0.42, -0.6); c.quadraticCurveTo(-0.05, -0.68, 0.3, -0.68); c.lineTo(0.5, -0.88); c.quadraticCurveTo(0.62, -0.94, 0.68, -0.84)
  c.lineTo(0.88, -0.76); c.lineTo(0.85, -0.68); c.lineTo(0.62, -0.67); c.quadraticCurveTo(0.52, -0.4, 0.34, -0.33)
  c.quadraticCurveTo(0.02, -0.5, -0.24, -0.36); c.quadraticCurveTo(-0.44, -0.36, -0.42, -0.6); c.closePath(); c.fill(); c.stroke()
  c.fillStyle = dark; c.beginPath(); c.ellipse(0.53, -0.82, 0.05, 0.11, 0.5, 0, 7); c.fill()
  leg(-0.34, -0.3 * g + 0.16, color); leg(0.34, 0.3 * g - 0.14, color)
  c.restore()
}
