// Dusk, moonlight, lamps and dawn. Lamps cut holes in the dark, so true colour returns inside their light.
import { clamp, lerp, rng, smooth } from './paint.js'

export const darkness = h => 1 - smooth(3.6, 5.7, h) + smooth(20.4, 22.3, h)

export function makeNight(v) {
  const tint = document.createElement('canvas'), k = 420 / Math.max(v.w, v.h)
  tint.width = Math.ceil(v.w * k); tint.height = Math.ceil(v.h * k)
  const t = tint.getContext('2d'), r = rng(808), stars = []
  while (stars.length < (v.tall ? 60 : 110)) {
    const x = r() * v.w, y = Math.pow(r(), 1.2) * v.hy * 0.86
    if (!v.tall && x < v.w * 0.27) continue
    if (Math.abs(x - v.cx) < 60 * v.u && y > v.hy * 0.45) continue
    stars.push([x, y, 0.5 + r() * 1.1, r() * 6])
  }
  const farm = v.farm, w = v.wash
  const windows = [
    [farm.x + farm.s * 0.9, farm.y - farm.s * 0.31, farm.s * 0.2, 20.2, 23.2], [farm.x, farm.y - farm.s * 0.2, farm.s * 0.27, 20.2, 21.6],
    [w.x + w.s * 0.01, w.y - w.s * 0.2, w.s * 0.28, 19.8, 22.8], [w.x + w.s * 0.9, w.y - w.s * 0.31, w.s * 0.2, 20.4, 29.6]
  ]
  for (let i = 0; i < 9; i++) windows.push([v.cx + (-95 + i * 25 + r() * 12) * v.u * (v.tall ? 0.72 : 1), v.hy + (12 + r() * 8) * v.u, 2.6 * v.u, 20.3 + r(), 22.4 + r() * 3])

  function glow(c, x, y, rad, flat, stops) {
    c.save(); c.translate(x, y); c.scale(1, flat)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rad)
    stops.forEach((q, i) => g.addColorStop(i / (stops.length - 1), q))
    c.fillStyle = g; c.fillRect(-rad, -rad, rad * 2, rad * 2); c.restore()
  }

  function paint(c, { hour, secs, lantern, linen }) {
    const night = darkness(hour)
    if (night < 0.01) return
    const flicker = 1 + 0.05 * Math.sin(secs * 9) * Math.sin(secs * 5.3)
    let spot = null
    if (lantern && lantern.alpha > 0.02) { const [x, y] = v.at(lantern.x, lantern.z, 0.4), s = v.px(lantern.z) * v.fig; spot = { x, y, s, a: lantern.alpha } }
    const lit = windows.map(([x, y, s, a, b]) => { const h = hour < 12 ? hour + 24 : hour; return { x, y, s, a: smooth(a, a + 0.15, h) * (1 - smooth(b - 0.1, b, h)) } }).filter(q => q.a > 0.02)

    t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'copy'
    const g = t.createLinearGradient(0, 0, 0, tint.height)
    g.addColorStop(0, `rgba(24,36,66,${0.9 * night})`); g.addColorStop(v.hy / v.h, `rgba(66,88,118,${0.84 * night})`); g.addColorStop(1, `rgba(38,50,76,${0.82 * night})`)
    t.fillStyle = g; t.fillRect(0, 0, tint.width, tint.height)
    t.globalCompositeOperation = 'destination-out'; t.scale(k, k)
    if (spot) glow(t, spot.x, spot.y, spot.s * 6.4 * flicker, 0.42, [`rgba(0,0,0,${0.95 * spot.a})`, `rgba(0,0,0,${0.62 * spot.a})`, `rgba(0,0,0,${0.2 * spot.a})`, 'rgba(0,0,0,0)'])
    for (const q of lit) glow(t, q.x, q.y + q.s * 0.6, q.s * 3, 0.6, [`rgba(0,0,0,${0.75 * q.a})`, 'rgba(0,0,0,0)'])
    c.globalCompositeOperation = 'multiply'; c.drawImage(tint, 0, 0, v.w, v.h)
    // Pale cloth keeps the last light.
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.17 * night; c.drawImage(linen, 0, 0, v.w, v.h); c.globalAlpha = 1

    for (const [x, y, s, p] of stars) { c.fillStyle = `rgba(240,238,214,${night * night * (0.5 + 0.3 * Math.sin(secs * 1.1 + p))})`; c.beginPath(); c.arc(x, y, s * v.u, 0, 7); c.fill() }
    const m = clamp(((hour < 12 ? hour + 24 : hour) - 20.6) / 8.6), mx = v.w * lerp(v.tall ? 0.2 : 0.34, 0.9, m), my = v.hy * (0.62 - 0.42 * Math.sin(m * Math.PI)), R = 13 * v.u
    glow(c, mx, my, R * 7, 1, [`rgba(226,232,214,${0.42 * night})`, `rgba(200,214,214,${0.1 * night})`, 'rgba(200,214,214,0)'])
    c.fillStyle = `rgba(244,240,216,${night})`; c.beginPath(); c.arc(mx, my, R, 0, 7); c.fill()
    c.fillStyle = `rgba(196,198,180,${0.5 * night})`; for (const [a, b, q] of [[-0.3, -0.2, 0.24], [0.25, 0.2, 0.3], [0.1, -0.45, 0.16]]) { c.beginPath(); c.arc(mx + a * R, my + b * R, q * R, 0, 7); c.fill() }

    c.globalCompositeOperation = 'lighter'
    for (const q of lit) glow(c, q.x, q.y, q.s * 2.6, 0.9, [`rgba(255,186,84,${0.55 * q.a})`, `rgba(210,120,40,${0.14 * q.a})`, 'rgba(210,120,40,0)'])
    if (spot) {
      glow(c, spot.x, spot.y, spot.s * 5.2 * flicker, 0.42, [`rgba(255,190,96,${0.34 * spot.a})`, `rgba(220,130,50,${0.1 * spot.a})`, 'rgba(220,130,50,0)'])
      glow(c, spot.x, spot.y - spot.s * 0.35, spot.s * 0.8, 1, [`rgba(255,224,150,${0.95 * spot.a})`, `rgba(255,170,70,${0.25 * spot.a})`, 'rgba(255,170,70,0)'])
    }
    c.globalCompositeOperation = 'source-over'
    for (const q of lit) { c.fillStyle = `rgba(255,206,116,${0.85 * q.a})`; c.fillRect(q.x - q.s * 0.42, q.y - q.s * 0.45, q.s * 0.84, q.s * 0.9) }
  }

  function warmth(c, h) {
    const dawn = smooth(4.2, 5.4, h) * (1 - smooth(6, 7.6, h)), dusk = smooth(18.4, 20.2, h) * (1 - smooth(20.9, 21.9, h)), a = Math.max(dawn, dusk)
    if (a < 0.01) return
    const col = dawn > dusk ? '246,176,128' : '244,150,78'
    const g = c.createLinearGradient(0, 0, 0, v.h)
    g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(v.hy / v.h * 0.92, `rgba(${col},${0.42 * a})`); g.addColorStop(Math.min(1, v.hy / v.h * 1.6), `rgba(${col},${0.12 * a})`); g.addColorStop(1, `rgba(${col},${0.05 * a})`)
    c.fillStyle = g; c.fillRect(0, 0, v.w, v.h)
    if (dawn > 0) {
      const m = c.createLinearGradient(0, v.hy, 0, v.h * 0.72)
      m.addColorStop(0, `rgba(232,228,208,${0.34 * dawn})`); m.addColorStop(0.5, `rgba(232,228,208,${0.16 * dawn})`); m.addColorStop(1, 'rgba(232,228,208,0)')
      c.fillStyle = m; c.fillRect(0, v.hy, v.w, v.h * 0.72 - v.hy)
    }
  }
  return { paint, warmth, release() { tint.width = tint.height = 0 } }
}
