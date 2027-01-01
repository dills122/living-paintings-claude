import {
  WALL, EYE, DROP, TANK, LOFT, CHIMNEY, PIERS, LINE, LAMP, PILE, sunSlope, sheets, onWall, onRoof, hull, clipToSheet,
  ring, loftPlace, loftParts, loftWall, tankLegs, tankBraces, tankStage, stageParts, staveGone, roofGone, pileHeight,
  chimneyParts, pierParts, washing, lampArch, lampDisc, lampOnRoof, paintProgress
} from './space.js'
import { STEPS, openBleach, spared, shade, outlines } from './memory.js'
import { COATS } from './world.js'
import { LAMP_OFF, LAMP_ON, flock, keeper, man } from './life.js'
import { cat } from './cat.js'

const DAY = 864e5

// Each coat: fresh paint and the same paint after a long time in the sun.
const PAINT = {
  cobalt: [[14, 48, 128], [200, 216, 229]],
  ochre: [[222, 128, 26], [240, 222, 184]],
  viridian: [[10, 92, 80], [198, 220, 206]],
  oxide: [[150, 36, 26], [232, 204, 190]]
}
const paint = i => PAINT[COATS[i]]

// Hour, sky top, sky bottom, open shade tint, sun strength.
const HOURS = [
  [0, [10, 18, 36], [34, 50, 74], [0.19, 0.235, 0.36], 0],
  [5.2, [12, 22, 44], [58, 72, 96], [0.21, 0.255, 0.38], 0],
  [6.6, [44, 72, 104], [226, 178, 142], [0.33, 0.35, 0.45], 0],
  [7.6, [40, 78, 110], [226, 206, 176], [0.33, 0.375, 0.47], 1],
  [8.4, [38, 78, 108], [222, 212, 188], [0.33, 0.385, 0.48], 1],
  [12, [34, 78, 112], [214, 214, 198], [0.35, 0.405, 0.50], 1],
  [15.8, [40, 74, 104], [224, 202, 170], [0.33, 0.37, 0.46], 1],
  [16.9, [44, 62, 96], [236, 160, 104], [0.33, 0.33, 0.43], 0],
  [18.6, [16, 28, 54], [92, 84, 104], [0.22, 0.26, 0.39], 0],
  [20, [10, 18, 36], [36, 52, 76], [0.19, 0.235, 0.36], 0],
  [24, [10, 18, 36], [34, 50, 74], [0.19, 0.235, 0.36], 0]
]
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const css = c => `rgb(${c.map(v => Math.max(0, Math.min(255, Math.round(v)))).join()})`
const times = (c, k) => c.map((v, i) => v * (k[i] ?? k))
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const FRONT = [0, 0, 1], BACK = [0, 0, -1], UP = [0, 1, 0], LEFT = [-1, 0, 0], RIGHT = [1, 0, 0]
const SUN = [1.12, 1.05, 0.93], MOON = [0.6, 0.74, 1], HEADLAMP = [1.06, 0.92, 0.7], GLOW = [1.16, 0.98, 0.7]
const LAPS = { flockEarly: 6, flock: 4, flockNoon: 5, flockLate: 7 }
const LAMP_STEPS = [[0.72, 0.3], [0.58, 0.4], [0.44, 0.52]]

function hourLight(hour) {
  const i = HOURS.findIndex((h, k) => hour < HOURS[k + 1]?.[0])
  const a = HOURS[i], b = HOURS[i + 1], t = (hour - a[0]) / (b[0] - a[0])
  return { top: mix(a[1], b[1], t), low: mix(a[2], b[2], t), shade: mix(a[3], b[3], t), sun: a[4] + (b[4] - a[4]) * t }
}

// Rain closes the sky and takes the hard light with it.
function overcast(light, wet) {
  if (!wet) return light
  const grey = c => { const v = (c[0] + c[1] + c[2]) / 3; return [v * 0.92, v, v * 1.08] }
  return {
    top: mix(light.top, times(grey(light.top), 1.05), wet), low: mix(light.low, times(grey(light.low), 0.72), wet),
    shade: mix(light.shade, times(grey(light.shade), 1.04), wet), sun: light.sun * (1 - wet)
  }
}

const beam = (s, k, power, layer, wash, tint) => ({ s, k, power, layer, wash, tint, sheets: sheets(s) })

// Whatever is shining through the gap behind us: the sun, the moon, or a passing train.
function beamsAt(time, day, hour, light, wet, still) {
  const out = []
  if (light.sun > 0) out.push(beam(sunSlope(clamp(hour, 7.4, 16.6)), DROP, light.sun, 'lit', [1, 0.98, 0.933], SUN))
  const dark = clamp(Math.min(1, Math.max(hour - 18.4, 5.8 - hour)))
  if (dark <= 0) return out
  // The moon keeps its month: new at the epoch's sixth day, full two weeks later.
  const phase = ((time / DAY - 7.2) % 29.53) / 29.53, full = (1 - Math.cos(2 * Math.PI * phase)) / 2
  const past = ((hour - 12 - 24 * phase) % 24 + 36) % 24 - 12
  if (Math.abs(past) < 5.4 && full > 0.12) out.push(beam(sunSlope(12 + past), DROP, 0.62 * full * dark * (1 - wet) * clamp((5.4 - Math.abs(past)) * 3), 'moon', [0.5, 0.64, 0.88], MOON))
  // The elevated line bends behind us. Each headlamp sweeps the wall through the same gap.
  if (!still) {
    const minute = hour * 60, gap = 48, t = (minute % gap) / 20
    if (t < 1) out.push(beam(1.55 - 2.6 * t, 0.07, 0.72 * dark * clamp(Math.min(t, 1 - t) * 9), 'train', [1, 0.9, 0.7], HEADLAMP))
  }
  return out.filter(b => b.power > 0.01)
}

function sheetCanvas(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

export function mount(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false })
  const cache = { albedo: null, grain: null, key: '', stamp: 0, stamps: {} }
  let view, w, h

  const at = ([x, y, z]) => {
    const k = view.f / (EYE.z - z)
    return [view.cx + k * (x - EYE.x), view.cy - k * (y - EYE.y)]
  }
  function trace(points, c = ctx) {
    points.forEach((p, i) => { const [x, y] = at(p); i ? c.lineTo(x, y) : c.moveTo(x, y) })
    c.closePath()
  }
  function fill(points, color, seam = true) {
    ctx.beginPath(); trace(points)
    ctx.fillStyle = color; ctx.fill()
    if (seam) { ctx.strokeStyle = color; ctx.lineWidth = 0.6; ctx.stroke() }
  }
  function line(a, b, width, color) {
    const [x0, y0] = at(a), [x1, y1] = at(b)
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1)
    ctx.lineWidth = width * view.f / (EYE.z - (a[2] + b[2]) / 2); ctx.strokeStyle = color; ctx.stroke()
  }

  // One hard plane: a flat shaded value, then the exact part of it that each beam reaches.
  function plane(points, color, n, scene, seam = false) {
    const sky = n[1] > 0.5 ? 1 : 0.35 + 0.4 * Math.max(0, n[2])
    let base = times(scene.light.shade, 0.72 + 0.28 * sky)
    if (scene.lamp > 0) {
      const c = points[0].map((_, i) => points.reduce((a, p) => a + p[i], 0) / points.length)
      const d = [LAMP.x - c[0], LAMP.y - c[1], LAMP.z - c[2]], far = Math.hypot(...d)
      const cone = Math.hypot(d[0], d[2]) < 0.72 * d[1] ? 1 : 0.12
      const facing = Math.max(0, (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / far)
      base = mix(base, GLOW, scene.lamp * cone * facing * 0.72 / (1 + far * 0.05))
    }
    fill(points, css(times(color, base)))
    for (const beam of scene.beams) {
      const dot = (n[0] * beam.s + n[1] * beam.k + n[2]) / Math.hypot(beam.s, beam.k, 1)
      const power = beam.power * Math.min(1, Math.max(0, dot) * 1.2) ** 0.7
      if (power <= 0.01) continue
      const tone = css(times(color, mix(base, beam.tint, Math.min(1, power))))
      for (const sheet of beam.sheets) {
        const part = clipToSheet(points, sheet, beam)
        if (part.length > 2) fill(part, tone, seam)
      }
    }
  }
  // The flat colour of something too thin to be a plane, lit if a beam reaches that point.
  function tone(point, color, scene) {
    let value = scene.light.shade
    for (const beam of scene.beams) {
      const spot = [[0, 0, 0], [0.01, 0, 0], [0, 0.01, 0]].map(d => point.map((v, i) => v + d[i]))
      if (beam.sheets.some(sheet => clipToSheet(spot, sheet, beam).length > 2)) value = mix(value, beam.tint, Math.min(1, beam.power))
    }
    return css(times(color, value))
  }
  function block([x0, x1, y0, y1, z0, z1], color, scene, top = color) {
    if (EYE.x < x0) plane([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], color, LEFT, scene)
    if (EYE.x > x1) plane([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], color, RIGHT, scene)
    if (EYE.y > y1) plane([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], top, UP, scene)
    plane([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], color, FRONT, scene)
  }

  // The wall's memory. Bleached paint first, then every shaded span put back as unfaded facets.
  function paintWall(state, day, painters) {
    const { coat, tank, loft } = state
    const reach = painters && Math.round(painters.y * 20) / 20
    const key = JSON.stringify([coat, state.spans, tank, loft, day, view.pm, painters && [painters.lane, reach]])
    if (key === cache.key) return
    cache.key = key; cache.stamp++
    const pm = view.pm, H = WALL.height
    const target = cache.albedo ??= sheetCanvas(1, 1)
    target.width = Math.round(WALL.width * pm); target.height = Math.round(H * pm)
    const c = target.getContext('2d')
    const Y = y => (H - y) * pm, X = x => x * pm
    const rect = (x0, x1, y0, y1, color) => { c.fillStyle = color; c.fillRect(X(x0), Y(y1), X(x1) - X(x0), Y(y0) - Y(y1)) }

    rect(0, WALL.width, 0, H, css([112, 62, 46]))
    const [fresh, bleached] = paint(coat.color)
    rect(WALL.paintLeft, WALL.width, 0, WALL.paintTop, css(mix(fresh, bleached, openBleach(coat, day))))

    c.save()
    c.beginPath(); c.rect(X(WALL.paintLeft), Y(WALL.paintTop), target.width, target.height); c.clip()
    // Each step of shade adds an equal share of unfaded paint, so overlaps form exact facets.
    const mask = cache.mask ??= sheetCanvas(1, 1)
    for (const span of shade(state, day)) {
      const share = spared(coat, span, day)
      if (share < 0.015) continue
      mask.width = target.width; mask.height = target.height
      const m = mask.getContext('2d')
      m.globalCompositeOperation = 'lighter'
      m.globalAlpha = share / STEPS
      m.fillStyle = css(fresh)
      for (const shape of outlines(span)) {
        m.beginPath()
        for (const part of shape) {
          part.forEach(([px, py], i) => i ? m.lineTo(X(px), Y(py)) : m.moveTo(X(px), Y(py)))
          m.closePath()
        }
        m.fill()
      }
      c.drawImage(mask, 0, 0)
    }
    // Where the painters worked around the loft, the coat before is still on the brick.
    {
      const { x0, x1, top } = loftWall(coat.loftSlot), [a, b] = paint(state.under)
      rect(x0 - 0.05, x1 + 0.05, 0, top + 0.05, css(mix(fresh, bleached, 0.3)))
      rect(x0, x1, 0, top, css(mix(a, b, 0.32)))
    }
    if (painters) {
      const here = loftWall(loft.slot), wet = css(paint(state.painting)[0])
      c.beginPath(); c.rect(0, 0, target.width, target.height)
      c.rect(X(here.x0), Y(here.top), X(here.x1) - X(here.x0), here.top * pm); c.clip('evenodd')
      if (painters.lane) rect(WALL.paintLeft, painters.x0, 0, WALL.paintTop, wet)
      rect(painters.x0, painters.last ? WALL.width : painters.x1, reach, WALL.paintTop, wet)
    }
    c.restore()

    // Ruled courses, a few quiet joints, and the coping.
    c.lineWidth = Math.max(0.6, pm * 0.016)
    const course = 0.3
    for (let y = course, row = 0; y < H; y += course, row++) {
      c.strokeStyle = `rgba(8,14,30,${0.05 + 0.035 * hash(row)})`
      c.beginPath(); c.moveTo(0, Y(y)); c.lineTo(target.width, Y(y)); c.stroke()
      for (let x = (row % 2) * 0.45; x < WALL.width; x += 0.9) {
        const r = hash(row * 91 + Math.round(x * 20))
        if (r > 0.62 && y < WALL.paintTop) {
          c.fillStyle = r > 0.81 ? `rgba(255,250,235,${0.03 * r})` : `rgba(10,20,50,${0.04 * r})`
          c.fillRect(X(x), Y(y), 0.9 * pm, course * pm)
        }
      }
    }
    const damp = c.createLinearGradient(0, Y(1.1), 0, Y(0))
    damp.addColorStop(0, 'rgba(20,18,24,0)'); damp.addColorStop(1, 'rgba(20,18,24,.34)')
    c.fillStyle = damp; c.fillRect(0, Y(1.1), target.width, 1.1 * pm + 1)
    rect(0, WALL.width, H - 0.24, H, css([214, 204, 184]))
    rect(0, WALL.width, H - 0.3, H - 0.24, css([48, 30, 28]))
  }

  // The same wall under one light. Rebuilt only when the paint or that light changes.
  function layer(name, tint) {
    const { width, height } = cache.albedo, stamp = cache.stamp + tint.map(v => Math.round(v * 200)).join()
    const canvas = cache[name] ??= sheetCanvas(1, 1)
    if (cache.stamps[name] === stamp) return canvas
    cache.stamps[name] = stamp
    canvas.width = width; canvas.height = height
    const c = canvas.getContext('2d')
    c.drawImage(cache.albedo, 0, 0)
    c.globalCompositeOperation = 'multiply'
    c.fillStyle = css(times([255, 255, 255], tint)); c.fillRect(0, 0, width, height)
    let fall
    if (name === 'shade') {
      fall = c.createLinearGradient(0, 0, width, height * 0.5)
      fall.addColorStop(0, 'rgb(255,255,255)'); fall.addColorStop(1, 'rgb(178,184,204)')
    } else if (name === 'glow') {
      const x = LAMP.x * view.pm, y = (WALL.height - LAMP.y) * view.pm
      fall = c.createRadialGradient(x, y, 0, x, y, 12.5 * view.pm)
      fall.addColorStop(0, 'rgb(255,255,255)'); fall.addColorStop(0.45, 'rgb(236,226,214)'); fall.addColorStop(1, 'rgb(138,126,128)')
    } else {
      fall = c.createLinearGradient(width * 0.2, 0, width * 0.45, height)
      fall.addColorStop(0, 'rgb(255,255,255)'); fall.addColorStop(1, 'rgb(226,228,236)')
    }
    c.fillStyle = fall; c.fillRect(0, 0, width, height)
    return canvas
  }

  function drawSky(scene) {
    const { light } = scene
    const horizon = at([0, EYE.y, 0])[1]
    const g = ctx.createLinearGradient(0, 0, 0, horizon + 0.02 * h)
    g.addColorStop(0, css(light.top)); g.addColorStop(0.55, css(mix(light.top, light.low, 0.45))); g.addColorStop(1, css(light.low))
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
    const night = clamp((0.27 - light.shade[0]) * 16) * (1 - scene.wet)
    if (night > 0) {
      ctx.fillStyle = 'rgb(214,224,240)'
      for (let i = 0; i < 70; i++) {
        const size = Math.max(1, h * 0.0011 * (1 + hash(i + 300)))
        ctx.globalAlpha = night * (0.25 + 0.6 * hash(i + 400))
        ctx.fillRect(Math.round(hash(i + 500) * w), Math.round(hash(i + 600) ** 1.3 * horizon * 0.86), size, size)
      }
      ctx.globalAlpha = 1
    }
    // Long flat cloud bars, painted small and enlarged so their edges stay soft.
    const small = cache.sky ??= sheetCanvas(1, 1), k = 0.055
    small.width = Math.ceil(w * k); small.height = Math.ceil(horizon * k)
    const c = small.getContext('2d')
    for (let i = 0; i < 13; i++) {
      const y = horizon * (0.05 + 0.072 * i + 0.03 * hash(i)), span = Math.max(w, h * 0.8)
      const t = (hash(i + 20) * 1.8 + scene.time / DAY * (1.2 + hash(i + 3))) % 1.8 - 0.4
      const len = (0.3 + 0.55 * hash(i + 7)) * span, thick = h * (0.005 + 0.012 * hash(i + 5))
      const tone = i % 3 ? mix(light.top, light.low, 0.8) : times(light.top, 0.72)
      c.fillStyle = css(tone).replace('rgb', 'rgba').replace(')', `,${0.3 + 0.35 * hash(i + 9)})`)
      c.beginPath(); c.ellipse(t * span * k, y * k, len / 2 * k, Math.max(0.5, thick * k), 0, 0, 7); c.fill()
    }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(small, 0, 0, w, horizon)
  }

  // Far rooftops in the slot beside the wall. A small tank out there teaches the shape.
  function drawTown(scene) {
    const { light } = scene, u = view.S, y0 = at([0, EYE.y, 0])[1], x0 = at([0, 0, 0])[0]
    const poly = (color, ...pts) => {
      ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x0 + x * u, y0 - y * u) : ctx.moveTo(x0 + x * u, y0 - y * u))
      ctx.closePath(); ctx.fillStyle = color; ctx.fill()
    }
    const lum = k => css(mix(times([150, 160, 170], times(light.shade, 1.1)), light.low, k))
    const near = (c, k = 1) => css(times(c, times(light.shade, k)))
    poly(lum(0.62), [-30, -3], [-30, 0.5], [-7.6, 0.5], [-7.6, 0.9], [-5.2, 0.9], [-5.2, 0.35], [0, 0.35], [0, -3])
    poly(lum(0.4), [-6.9, 0], [-6.75, 3.7], [-6.35, 3.7], [-6.2, 0])
    poly(lum(0.28), [-2.35, 0.3], [-2.35, 1.25], [-2.5, 1.25], [-2.5, 2.15], [-1.95, 2.6], [-1.4, 2.15], [-1.4, 1.25], [-1.55, 1.25], [-1.55, 0.3], [-1.63, 0.3], [-1.63, 1.25], [-2.27, 1.25], [-2.27, 0.3])
    // One flat plume of smoke that swells as it leans over the wall.
    const smoke = css(mix(times([140, 140, 146], times(light.shade, 1.15)), light.low, 0.25)).replace('rgb', 'rgba')
    const haze = ctx.createLinearGradient(x0 - 6.6 * u, 0, x0 + 0.6 * u, 0)
    haze.addColorStop(0, smoke.replace(')', ',.62)')); haze.addColorStop(1, smoke.replace(')', ',0)'))
    ctx.beginPath()
    for (let i = 0; i < 22; i++) {
      const t = (i + scene.time / 3.6e5) % 22 / 22, puff = (0.13 + 0.62 * t) * (0.8 + 0.4 * hash(i + 60))
      const x = x0 + (-6.55 + 7.5 * t) * u, y = y0 - (3.78 + 1.5 * Math.sqrt(t) + 0.12 * (hash(i + 90) - 0.5)) * u
      ctx.moveTo(x + puff * 1.5 * u, y); ctx.ellipse(x, y, puff * 1.5 * u, puff * 0.55 * u, 0, 0, 2 * Math.PI)
    }
    ctx.fillStyle = haze; ctx.fill()
    // Saw-tooth mill roofs.
    for (let i = 0; i < 9; i++) {
      const x = -18 + i * 2.15
      poly(near([168, 176, 180], 0.95), [x, -1.5], [x, -0.1], [x + 2.15, -1.2], [x + 2.15, -1.5])
      poly(near([70, 84, 100], 0.8), [x, -1.5], [x, -0.1], [x + 0.26, -0.6], [x + 0.26, -1.5])
    }
    poly(near([126, 66, 50], 0.86), [-30, -1.5], [0, -1.5], [0, -5.2], [-30, -5.2])
    for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) {
      const x = -0.9 - i * 1.15, y = -2.2 - j * 1.45
      const shift = hash(i * 7 + j * 31 + scene.day * 3), late = 17 + 7.5 * shift, hour = scene.hour < 6 ? scene.hour + 24 : scene.hour
      const lit = hour > 16.7 + 1.6 * hash(i + j * 9) && hour < late + (shift > 0.86 ? 7 : 0)
      poly(lit ? css([236, 176, 92]) : near([44, 56, 72], 0.7), [x, y], [x - 0.6, y], [x - 0.6, y - 0.85], [x, y - 0.85])
    }
    poly(near([40, 40, 50], 0.55), [-30, -5.2], [0.02, -5.2], [0.02, -20], [-30, -20])
  }

  function drawWall(scene) {
    const [x, y] = at([0, WALL.height, 0]), W = WALL.width * view.S, H = WALL.height * view.S
    const dim = layer('shade', scene.light.shade)
    ctx.drawImage(dim, x, y, W, H)
    const wall = () => { ctx.save(); ctx.beginPath(); ctx.rect(x, y, W, H); ctx.clip(); ctx.beginPath() }
    if (scene.lamp > 0) {
      const glow = layer('glow', [1, 0.91, 0.72])
      for (const [spread, share] of LAMP_STEPS) {
        wall(); trace(lampArch(spread)); ctx.clip()
        ctx.globalAlpha = share * scene.lamp; ctx.drawImage(glow, x, y, W, H)
        ctx.restore()
      }
    }
    for (const beam of scene.beams) {
      wall()
      for (const s of beam.sheets) trace(s.map(([a, b]) => [a, b, 0]))
      ctx.clip()
      // Cut the shadows out of the sheet, so whatever lay under it stays.
      ctx.beginPath()
      const shadows = new Path2D()
      for (const part of scene.casters) {
        hull(part.map(p => onWall(p, beam))).forEach(([a, b], i) => { const q = at([a, b, 0]); i ? shadows.lineTo(...q) : shadows.moveTo(...q) })
        shadows.closePath()
      }
      const mask = cache.veil ??= sheetCanvas(1, 1), mw = Math.ceil(W), mh = Math.ceil(H)
      if (mask.width !== mw || mask.height !== mh) { mask.width = mw; mask.height = mh }
      const m = mask.getContext('2d')
      m.globalCompositeOperation = 'copy'
      m.drawImage(layer(beam.layer, beam.wash), 0, 0, mw, mh)
      m.globalCompositeOperation = 'destination-out'
      m.save(); m.translate(-x, -y); m.fill(shadows); m.restore()
      ctx.globalAlpha = beam.power
      ctx.drawImage(mask, x, y, W, H)
      ctx.restore()
    }
  }

  const ROOF = { x0: -0.1, x1: 34, z1: 12 }
  function drawRoof(scene) {
    const { x0, x1, z1 } = ROOF, tar = [138, 130, 125]
    const floor = [[x0, 0, 0], [x1, 0, 0], [x1, 0, z1], [x0, 0, z1]]
    const lamp = scene.lamp
    scene.lamp = 0
    const beams = scene.beams
    scene.beams = []
    plane(floor, tar, UP, scene)
    const dark = css(times(tar, times(scene.light.shade, 0.92)))
    const onFloor = (parts, project) => {
      ctx.beginPath()
      for (const part of parts) trace(hull(part.map(project)).map(([a, b]) => [a, 0, clamp(b, -14, 20)]))
      ctx.fillStyle = dark; ctx.fill()
    }
    ctx.save(); ctx.beginPath(); trace(floor); ctx.clip()
    if (lamp > 0) {
      for (const [i, [spread]] of LAMP_STEPS.entries()) fill(lampDisc(spread), css(times(tar, mix(scene.light.shade, GLOW, lamp * [0.22, 0.44, 0.66][i]))), false)
      onFloor(scene.casters.filter(p => p.some(q => q[2] > 0.3)), lampOnRoof)
    }
    for (const beam of beams) {
      const power = beam.power * Math.min(1, beam.k / Math.hypot(beam.s, beam.k, 1) * 1.2) ** 0.7
      if (power < 0.05) continue
      const lit = beam.sheets.map(sheet => clipToSheet(floor, sheet, beam)).filter(p => p.length > 2)
      const tone = css(times(tar, mix(scene.light.shade, beam.tint, power)))
      for (const part of lit) fill(part, tone, false)
      ctx.save(); ctx.beginPath(); lit.forEach(part => trace(part)); ctx.clip()
      onFloor(scene.casters, p => onRoof(p, beam))
      ctx.restore()
    }
    ctx.restore()
    scene.lamp = lamp; scene.beams = beams
    const seam = css(times([66, 60, 60], times(scene.light.shade, 0.9))).replace('rgb', 'rgba').replace(')', ',.5)')
    for (let x = 1.2; x < x1; x += 2.6) line([x, 0, 0.02], [x, 0, z1], 0.035, seam)
    // The round stain a tank leaves under itself.
    ctx.beginPath(); trace(ring(TANK.x, 0, TANK.z, 2.0, 40)); trace(ring(TANK.x, 0, TANK.z, 1.82, 40).reverse())
    ctx.fillStyle = 'rgba(34,24,22,.34)'; ctx.fill()
  }

  function drawPiers(scene, legs) {
    PIERS.forEach((p, i) => {
      block(p, [196, 188, 172], scene)
      if (i < legs) return
      const cx = (p[0] + p[1]) / 2, cz = (p[4] + p[5]) / 2
      block([cx - 0.12, cx + 0.12, p[3], p[3] + 0.2, cz - 0.12, cz + 0.12], [128, 52, 34], scene)
    })
  }

  // A tank at any point of its building or removal. Stage 0 is whole.
  function drawTank(scene, stage) {
    const { x, z, r, floor, top, tip } = TANK, steel = [70, 62, 62], wood = [142, 104, 78], n = 24
    const beam = (a, b, t, back) => line(a, b, t, css(times(steel, times(scene.light.shade, back ? 0.8 : 1.15))))
    const legs = tankLegs.slice(0, stage.legs)
    if (stage.legs > 3) tankBraces.slice(5).forEach(([a, b]) => beam(a, b, 0.07, true))
    legs.slice(0, 2).forEach(([a, b]) => beam(a, b, 0.24, true))
    legs.slice(2).forEach(([a, b]) => beam(a, b, 0.26))
    if (stage.legs > 3) tankBraces.slice(0, 5).forEach(([a, b]) => beam(a, b, 0.07))
    if (stage.platform) block([x - 1.75, x + 1.75, floor - 0.25, floor, z - 1.75, z + 1.75], [92, 78, 70], scene)
    const low = ring(x, floor, z, r, n), high = ring(x, top, z, r, n), eave = ring(x, top - 0.05, z, r + 0.18, n)
    const normal = i => { const a = 2 * Math.PI * (i + 1) / n; return [Math.sin(a), 0, Math.cos(a)] }
    const facesUs = ([nx, , nz]) => nx * (EYE.x - x - r * nx) + nz * (EYE.z - z - r * nz) > 0
    const stave = (i, color, side) => plane([low[i], low[(i + 1) % n], high[(i + 1) % n], high[i]], color, side, scene)
    if (stage.staves || stage.roof) for (let i = 0; i < n; i++) {
      const m = normal(i)
      if (!facesUs(m) && !staveGone(i, stage)) stave(i, [104, 72, 56], m.map(v => -v))
    }
    for (let i = 0; i < n; i++) if (facesUs(normal(i)) && !staveGone(i, stage)) stave(i, wood, normal(i))
    if (!stage.staves) for (const y of [6.1, 6.9, 7.8, 8.7]) {
      const hoop = ring(x, y, z, r + 0.02, 48).filter(p => p[2] > z)
      ctx.beginPath(); hoop.sort((a, b) => a[0] - b[0]).forEach((p, i) => { const [a, b] = at(p); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b) })
      ctx.strokeStyle = 'rgba(26,20,24,.6)'; ctx.lineWidth = 0.05 * view.S; ctx.stroke()
    }
    for (let i = 0; i < n; i++) {
      const m = normal(i)
      if (m[2] < -0.25 || roofGone(i, stage)) continue
      plane([eave[i], eave[(i + 1) % n], [x, tip, z]], [128, 134, 128], [m[0] * 0.7, 0.45, m[2] * 0.7], scene)
    }
  }

  // Everything the crew brings: a gin pole, the piece on the rope, and the growing pile.
  function crewKit(stage) {
    const foot = [15.75, 0, 5.1], head = [14.9, 12.3, 3.2], h = pileHeight(stage.pile), parts = []
    const top = [PILE.x0 + 1.7, h + 0.1, 6.5]
    let piece
    if (stage.swing !== null) {
      const t = clamp(stage.swing * 1.15), e = t * t * (3 - 2 * t), arc = Math.sin(Math.PI * e)
      const c = [13.6 + (top[0] - 13.6) * e, 6.4 + (top[1] - 6.4) * e + 1.6 * arc, 4.9 + 1.6 * e]
      const lean = 0.25 * arc + 1.45 * clamp((e - 0.8) / 0.2), dx = Math.sin(lean) * 3.2, dy = Math.cos(lean) * 3.2
      piece = [[c[0] - 0.24, c[1], c[2]], [c[0] + 0.24, c[1], c[2]], [c[0] + 0.24 + dx, c[1] + dy, c[2]], [c[0] - 0.24 + dx, c[1] + dy, c[2]]]
      parts.push(piece)
    }
    const working = stage.p < 0.98
    const crew = [
      man({ x: 11.75, z: 7.1, shirt: [214, 206, 182], reach: stage.swing !== null ? 0.6 + 0.4 * Math.sin(stage.swing * 6.28) : 0 }),
      man({ x: 16.6, z: 5.6, shirt: [120, 146, 160], reach: 1, tool: [-0.7, 0.35] })
    ]
    if (stage.platform) crew.push(man({ x: 14.1, y: TANK.floor, z: 4.75, shirt: [232, 226, 210], reach: 0.8 }))
    if (working) { parts.push([foot, [foot[0] + 0.14, 0, foot[2]], [head[0] + 0.14, head[1], head[2]], head]); crew.forEach(m => parts.push(...m.parts)) }
    if (h > 0) parts.push([PILE.x0, PILE.x1].flatMap(x => [0, h].flatMap(y => [PILE.z0, PILE.z1].map(z => [x, y, z]))))
    return {
      parts,
      draw(scene, tools) {
        drawPile(scene, stage.pile)
        if (!working) return
        line(foot, head, 0.17, css(times([206, 164, 108], times(scene.light.shade, 1.9))))
        const rope = css(times([226, 214, 180], times(scene.light.shade, 1.6)))
        if (piece) { line(head, piece[2], 0.03, rope); plane(piece, [164, 118, 84], FRONT, scene) }
        line(head, [16.35, 1.7, 5.4], 0.03, rope)
        crew.forEach(m => m.draw(tools))
      }
    }
  }
  function drawPile(scene, pieces) {
    const h = pileHeight(pieces)
    if (h <= 0) return
    block([PILE.x0, PILE.x1, 0, h, PILE.z0, PILE.z1], [156, 112, 80], scene)
    for (let y = 0.12; y < h; y += 0.12) line([PILE.x0, y, PILE.z1], [PILE.x1, y, PILE.z1], 0.018, 'rgba(30,16,14,.55)')
  }

  function drawLoft(scene, place) {
    const x0 = place.x, x1 = x0 + LOFT.width, z0 = place.z, z1 = z0 + LOFT.depth, { back, front } = LOFT
    const red = [186, 44, 30], trim = [236, 228, 208]
    const face = (points, color, n) => plane(points, color, n, scene)
    if (EYE.x < x0) face([[x0, 0, z0], [x0, 0, z1], [x0, front, z1], [x0, back, z0]], red, LEFT)
    else if (EYE.x > x1) face([[x1, 0, z0], [x1, 0, z1], [x1, front, z1], [x1, back, z0]], red, RIGHT)
    const front4 = (a, b, c, d, color) => face([[x0 + a, c, z1], [x0 + b, c, z1], [x0 + b, d, z1], [x0 + a, d, z1]], color, FRONT)
    front4(0, LOFT.width, 0, front, red)
    for (let x = 0.34; x < LOFT.width; x += 0.34) line([x0 + x, 0, z1], [x0 + x, front, z1], 0.018, 'rgba(40,6,10,.32)')
    front4(0.3, 2.35, 1.05, 2.2, trim)
    fill([[x0 + 0.4, 1.15, z1], [x0 + 2.25, 1.15, z1], [x0 + 2.25, 2.1, z1], [x0 + 0.4, 2.1, z1]], css(scene.window ? mix([16, 16, 22], [246, 190, 98], scene.window) : times([30, 28, 34], 0.6)))
    for (let x = 0.62; x < 2.25; x += 0.23) line([x0 + x, 1.15, z1], [x0 + x, 2.1, z1], 0.028, css(times(trim, times(scene.light.shade, scene.window ? 0.5 : 1.1))))
    front4(2.75, 3.75, 0, 2.15, trim)
    front4(2.84, 3.66, 0.08, 2.06, [150, 34, 26])
    block([x0 + 0.2, x0 + 2.45, 0.92, 1.02, z1, z1 + 0.55], trim, scene)
    face([[x0 - 0.18, back + 0.05, z0], [x1 + 0.18, back + 0.05, z0], [x1 + 0.18, front + 0.02, z1 + 0.25], [x0 - 0.18, front + 0.02, z1 + 0.25]], [148, 160, 148], UP)
    face([[x0 - 0.18, front - 0.12, z1 + 0.25], [x1 + 0.18, front - 0.12, z1 + 0.25], [x1 + 0.18, front + 0.02, z1 + 0.25], [x0 - 0.18, front + 0.02, z1 + 0.25]], trim, FRONT)
  }

  function drawChimney(scene) {
    const { x, z, half, top } = CHIMNEY
    block([x - half, x + half, 0, top, z - half, z + half], [150, 70, 48], scene, [60, 50, 50])
    block([x - 0.78, x + 0.78, top - 0.55, top - 0.3, z - 0.78, z + 0.78], [186, 172, 150], scene)
  }

  function drawWashing(scene) {
    const { x0, x1, y, z } = LINE
    line([x0, 0, z], [x0, y + 0.1, z], 0.09, css(times([120, 104, 92], scene.light.shade)))
    line([x0, y, z], [x1, y, z], 0.025, css(times([220, 212, 196], scene.light.shade)))
    for (const sheet of scene.washing) plane(sheet, [240, 238, 230], FRONT, scene)
  }

  function drawParapet(scene) {
    const z = 12, y = 0.95
    plane([[-0.1, y, z], [40, y, z], [40, y, z + 0.55], [-0.1, y, z + 0.55]], [116, 104, 98], UP, { ...scene, beams: [], lamp: 0 })
    fill([[-0.1, y, z + 0.55], [40, y, z + 0.55], [40, -12, z + 0.55], [-0.1, -12, z + 0.55]], css(times([52, 42, 44], times(scene.light.shade, 0.95))))
    for (let c = 0.45; c < 3.4; c += 0.42) line([-0.1, y - c, z + 0.55], [40, y - c, z + 0.55], 0.02, css(times([86, 72, 72], times(scene.light.shade, 0.95))))
    plane([[-0.1, y, 0], [-0.1, y, z], [-0.5, y, z], [-0.5, y, 0]], [116, 104, 98], UP, { ...scene, beams: [], lamp: 0 })
  }

  function drawWires(scene) {
    const tone = css(times([240, 230, 204], times(scene.light.shade, 2)))
    for (const [y, sag, end] of [[11.4, 0.7, 14.5], [10.9, 0.8, 13.6]]) {
      ctx.beginPath()
      for (let i = 0; i <= 20; i++) {
        const t = i / 20, p = at([-14 * t, y + (end - y) * t - sag * 4 * t * (1 - t), 6 * t])
        i ? ctx.lineTo(...p) : ctx.moveTo(...p)
      }
      ctx.strokeStyle = tone; ctx.lineWidth = Math.max(0.8, 0.022 * view.S); ctx.stroke()
    }
    block([-0.12, 0.12, 10.8, 11.55, 0, 0.12], [230, 220, 196], scene)
  }

  function drawLamp(scene) {
    const { x, y, z } = LAMP, metal = css(times([206, 200, 184], times(scene.light.shade, 1.3)))
    line([x, y + 0.42, 0], [x, y + 0.5, z * 0.7], 0.07, metal); line([x, y + 0.5, z * 0.7], [x, y + 0.2, z], 0.07, metal)
    plane([[x - 0.12, y + 0.28, z], [x + 0.12, y + 0.28, z], [x + 0.36, y, z], [x - 0.36, y, z]], [232, 226, 206], FRONT, { ...scene, lamp: 0 })
    if (scene.lamp <= 0) return
    const [cx, cy] = at([x, y - 0.08, z]), u = view.S
    ctx.globalAlpha = scene.lamp
    ctx.strokeStyle = 'rgba(255,232,178,.75)'; ctx.lineWidth = Math.max(0.7, 0.02 * u)
    ctx.beginPath()
    for (let i = 0; i < 26; i++) {
      const a = Math.PI * (i + 0.5) / 26, l = u * (0.34 + 0.22 * hash(i + 3))
      ctx.moveTo(cx + Math.cos(a) * 0.2 * u, cy + Math.sin(a) * 0.2 * u); ctx.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l)
    }
    ctx.stroke()
    ctx.fillStyle = 'rgb(255,248,222)'; ctx.beginPath(); ctx.arc(cx, cy, 0.17 * u, 0, 7); ctx.fill()
    ctx.globalAlpha = 1
  }

  // Two painters on a hanging stage. Above them the wall is new.
  function painterKit(job, scene) {
    const a = job.x0 + 0.25, b = job.x1 - 0.25, y = job.y, z = 0.95, stroke = Math.sin(scene.time / 6e4 * 1.3)
    const men = job.working ? [0.28, 0.72].map((t, i) => man({
      x: a + (b - a) * t + 0.35 * Math.sin(scene.time / 9e5 + i * 2), y: y + 0.08, z: 0.8,
      shirt: [244, 242, 234], reach: 0.55 + 0.4 * (i ? stroke : -stroke), tool: [0.12, 0.6]
    })) : []
    const deck = [a, b].flatMap(x => [y - 0.06, y + 0.08].flatMap(v => [0.3, z].map(d => [x, v, d])))
    return {
      parts: [deck, ...men.flatMap(m => m.parts)],
      draw(tools) {
        const rope = css(times([222, 210, 178], times(scene.light.shade, 1.4)))
        for (const x of [a + 0.15, b - 0.15]) line([x, y, z], [x, WALL.height, 0.3], 0.035, rope)
        block([a, b, y - 0.06, y + 0.08, 0.3, z], [188, 158, 110], scene)
        block([a + 0.5, a + 0.85, y + 0.08, y + 0.42, 0.4, 0.75], paint(job.color)[0], scene)
        men.forEach(m => m.draw(tools))
        line([a, y + 0.95, z], [b, y + 0.95, z], 0.03, rope)
      }
    }
  }

  // The cat in hard planes like everyone else: one value for her front, one where her back rounds, one for the top of her.
  const FUR = [214, 126, 52], BIB = [240, 232, 214], ROUND = [0, 0.6, 0.8]
  function drawCat(faces, scene) {
    const eye = [EYE.x, EYE.y, EYE.z]
    faces.map(({ points, tone }) => {
      const [a, b, c] = points, u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i])
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], size = Math.hypot(...n) || 1
      const middle = eye.map((_, i) => points.reduce((sum, p) => sum + p[i], 0) / points.length), to = eye.map((e, i) => e - middle[i])
      return { points, tone, n: n.map(k => k / size), far: Math.hypot(...to), seen: n[0] * to[0] + n[1] * to[1] + n[2] * to[2] > 0 }
    }).filter(f => f.seen).sort((a, b) => b.far - a.far).forEach(({ points, tone, n }) => {
      plane(points, times(tone ? BIB : FUR, n[0] < -0.55 || n[1] < -0.4 ? 0.78 : 1), n[1] > 0.75 ? UP : n[1] > 0.2 ? ROUND : FRONT, scene, true)
    })
  }

  function drawRain(scene) {
    const { wet, time } = scene
    if (wet <= 0.02) return
    const count = Math.round(w * h / 5200 / (view.dpr ** 2) * wet), run = view.motion === 'reduced' ? 0 : time / 9e4
    ctx.beginPath()
    for (let i = 0; i < count; i++) {
      const len = h * (0.025 + 0.03 * hash(i + 11)), fall = (hash(i + 31) + run * (0.8 + 0.5 * hash(i))) % 1
      const y = fall * (h + len) - len, x = hash(i + 71) * w * 1.1 - 0.12 * y
      ctx.moveTo(x, y); ctx.lineTo(x - 0.12 * len, y + len)
    }
    ctx.strokeStyle = css(mix(times([226, 234, 240], times(scene.light.shade, 1.3)), scene.light.low, 0.3)).replace('rgb', 'rgba').replace(')', ',.42)')
    ctx.lineWidth = Math.max(0.8, 0.02 * view.S); ctx.stroke()
  }

  function drawGrain() {
    if (!cache.grain) {
      const size = 256, g = cache.grain = sheetCanvas(size, size), c = g.getContext('2d'), image = c.createImageData(size, size)
      for (let i = 0; i < size * size; i++) {
        const x = i % size, y = Math.floor(i / size)
        const weave = 0.7 * hash(i) + 0.15 * hash(x * 13 + 5000) + 0.15 * hash(y * 17 + 9000)
        image.data.set([255 * weave, 255 * weave, 255 * weave, 255], i * 4)
      }
      c.putImageData(image, 0, 0)
    }
    ctx.save()
    ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.13
    ctx.fillStyle = ctx.createPattern(cache.grain, 'repeat'); ctx.fillRect(0, 0, w, h)
    ctx.restore()
  }

  return {
    resize({ widthCss, heightCss, dpr }, { renderScale, motion }) {
      const scale = Math.min(dpr, 2) * renderScale
      w = canvas.width = Math.round(widthCss * scale)
      h = canvas.height = Math.round(heightCss * scale)
      const aspect = w / h
      // Very wide windows zoom in slightly, so the wall always runs off the right edge.
      const S = aspect >= 1 ? Math.max(h * 0.0508, w * 0.785 / 33.4) : Math.min(w / 13, h * 0.0508)
      const cx = aspect >= 1 ? w * 0.215 + EYE.x * S : w / 2 - (13.75 - EYE.x) * S
      const cy = aspect >= 1 ? h * 0.468 : h * 0.61
      view = { S, f: S * EYE.z, cx, cy, pm: Math.min(S, 70), motion }
      cache.key = ''
      view.dpr = scale
    },
    draw({ time, day, dayProgress, state, active, signals }) {
      const hour = dayProgress * 24, { wet } = signals, still = view.motion === 'reduced'
      const doing = type => active.find(e => e.type === type)
      const light = overcast(hourLight(hour), wet)
      const scene = { time, day, hour, light, wet, beams: beamsAt(time, day, hour, light, wet, still), casters: [] }
      scene.lamp = clamp((hour - LAMP_ON) * 40) || clamp((LAMP_OFF - hour) * 40)
      if (hour < LAMP_ON && hour > LAMP_OFF) scene.lamp = 0
      scene.window = clamp(Math.min(hour - 17.1, 21.4 - hour) * 12)

      const loft = loftPlace(state.loft, doing('loftMove')?.progress)
      const flight = doing('flockEarly') ?? doing('flock') ?? doing('flockNoon') ?? doing('flockLate')
      const birds = flock({ progress: flight?.progress, laps: LAPS[flight?.type], loft, wet, time, motion: view.motion })
      const person = keeper(hour, flight, loft, still)
      const aloft = flight ? clamp(flight.progress / 0.08) * clamp((1 - flight.progress) / 0.08) : 0
      const middle = [0, 1, 2].map(i => birds.reduce((sum, b) => sum + b.parts.at(-1)[1][i], 0) / birds.length)
      const puss = cat(time, { loft, slot: state.loft.slot, tank: state.tank.up }, { up: aloft, at: middle }, still)
      const down = doing('tankDown'), up = doing('tankUp'), work = down ?? up
      const stage = tankStage(work ? (down ? down.progress : 1 - up.progress) : state.tank.up ? 0 : 1)
      const kit = work && crewKit(stage)
      // The pile waits on the roof before a tank goes up and for three days after one comes down.
      const pile = !work && !state.tank.up && (day - state.tank.since < 3 || state.next.tank - day < 2) ? stage.pile : 0
      const job = doing('repaint') && { ...paintProgress(doing('repaint').progress), color: state.painting }
      const painters = job && painterKit(job, scene)
      const movers = state.loft.to === null ? [] : [-0.45, 0.35].map((d, i) => man({
        x: loft.x + (LOFT.left[state.loft.to] > LOFT.left[state.loft.slot] ? -0.45 : LOFT.width + 0.1), z: loft.z + 1.6 + i * 1.7,
        shirt: i ? [214, 206, 182] : [238, 234, 222], reach: 0.35, stride: Math.sin(time / 7e4 + d)
      }))

      const hung = state.loft.slot !== 2 && state.loft.to === null && wet === 0 && day % 3 !== 0 && hour > 8 && hour < 17
      scene.washing = hung && washing(time / (still ? 6e6 : 5e5))
      if (hung) scene.casters.push(...scene.washing)
      scene.casters.push(...loftParts(loft), ...chimneyParts, ...pierParts, ...birds.flatMap(b => b.parts))
      for (const thing of [person, puss, kit, painters, ...movers]) if (thing) scene.casters.push(...thing.parts)
      if (stage.legs) scene.casters.push(...stageParts(stage))

      const tools = { plane, line, tone, scene }
      paintWall(state, day, job)
      drawSky(scene); drawTown(scene); drawWall(scene); drawWires(scene); drawRoof(scene); drawLamp(scene)
      painters?.draw(tools)
      drawChimney(scene)
      if (scene.washing) drawWashing(scene)
      const out = loft.z > 1.5
      const loftGroup = () => {
        drawLoft(scene, loft)
        if (!puss.inFront) drawCat(puss.faces, scene)
        movers.forEach(m => m.draw(tools))
        if (!flight) birds.forEach(b => b.draw(tools))
      }
      if (!out) loftGroup()
      drawPiers(scene, stage.legs)
      if (stage.legs) drawTank(scene, stage)
      if (out) loftGroup()
      if (puss.inFront) drawCat(puss.faces, scene)
      if (kit) kit.draw(scene, tools)
      else drawPile(scene, pile)
      person?.draw(tools)
      if (flight) birds.forEach(b => b.draw(tools))
      drawParapet(scene)
      drawRain(scene)
      drawGrain()
    },
    dispose() {
      for (const layer of Object.values(cache)) if (layer?.getContext) layer.width = layer.height = 0
      canvas.width = canvas.height = 1
    }
  }
}
