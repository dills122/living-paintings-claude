import { WebGLRenderer, Scene, Camera, Mesh, PlaneGeometry, ShaderMaterial, CanvasTexture, GLSL3, Vector2, Vector3, Vector4,
  LinearFilter, LinearMipmapLinearFilter, NoColorSpace, LinearSRGBColorSpace } from 'three'
import { PARTS } from './ship.js'
import { EPOCH } from './sky.js'
import { vertex, fragment, LIGHTS, SMOKES } from './shader.js'
import { drawShip, drawHill, drawShore, drawKeel, bury, berth, waterline, laneAt, laneEnd, chimneys, gallery, setShine, hash } from './plates.js'

const mix = (a, b, t) => a + (b - a) * t
const clamp = t => Math.min(1, Math.max(0, t))
const MIN = 60000, STEP = 3800 // world milliseconds per radian of a stride, a walking pace on screen

/** Everything is composed in a frame 900 units high. Wide and tall screens get their own arrangement. */
function compose(aspect) {
  const h = 900, w = h * aspect
  if (aspect > 1.05) {
    const cx = w / 2, f = 1700, hz = 592, eye = 6.2
    return { w, h, cx, f, hz, eye, ship: { x: (0.418 * w - cx) * 122 / f, z: 122, turn: 0.70, heel: -0.115, trim: 0.03 },
      hill: { x: w - 590, y: 640, s: 1.02, kx: 1, hs: 1 }, hillBase: 642,
      path: [[0.432 * w, 683], [0.52 * w, 676], [w - 575, 645]], moon: { x: 0.5 * w + 158, span: 0.62 * w, top: 172 }, band: [470, 344],
      grass: 34, anchor: { x: 0.105 * w, y: 838, s: 1.15 }, chain: [0.115 * w, 850, 0.27 * w, 706],
      dunes: [[[-20, 812], [0.06 * w, 842], [0.17 * w, 872], [0.30 * w, 893], [0.42 * w, 912]], [[0.70 * w, 912], [0.82 * w, 886], [0.93 * w, 852], [w + 20, 826]]] }
  }
  const cx = w / 2, f = 1040, hz = 560, eye = 9.6
  return { w, h, cx, f, hz, eye, ship: { x: (0.575 * w - cx) * 128 / f, z: 128, turn: 0.93, heel: -0.115, trim: 0.03 },
    hill: { x: 0.735 * w, y: 594, s: 0.80, kx: 0.25, hs: 0.62 }, hillBase: 596,
    path: [[0.60 * w, 654], [0.80 * w, 676], [0.78 * w, 600]], moon: { x: 0.62 * w, span: 0.9 * w, top: 128 }, band: [470, 290],
    grass: 26, anchor: { x: 0.17 * w, y: 836, s: 0.85 }, chain: [0.2 * w, 842, 0.36 * w, 690],
    dunes: [[[-20, 806], [0.15 * w, 842], [0.45 * w, 878], [0.8 * w, 912]], [[0.72 * w, 912], [0.9 * w, 880], [w + 20, 850]]] }
}

export function mount(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
  renderer.outputColorSpace = LinearSRGBColorSpace
  const plate = mip => {
    const c = document.createElement('canvas'), t = new CanvasTexture(c)
    t.colorSpace = NoColorSpace; t.magFilter = LinearFilter; t.premultiplyAlpha = true
    t.generateMipmaps = mip; t.minFilter = mip ? LinearMipmapLinearFilter : LinearFilter
    return { c, t, g: c.getContext('2d') }
  }
  const ship = plate(true), hill = plate(true), shore = plate(true), glow = plate(true), band = plate(false)
  const glowParts = [document.createElement('canvas'), document.createElement('canvas')]
  const uniforms = {
    uSize: { value: new Vector2() }, uMoon: { value: new Vector4() }, uCloud: { value: new Vector2() }, uCutter: { value: new Vector4() },
    uLight: { value: Array.from({ length: LIGHTS }, () => new Vector4()) },
    tShip: { value: ship.t }, tHill: { value: hill.t }, tShore: { value: shore.t }, tGlow: { value: glow.t }, tBand: { value: band.t }, uKeel: { value: new Vector4() }, uShipBase: { value: new Vector2() }, uWake: { value: new Vector4() }, uSun: { value: new Vector3() },
    uLamp: { value: Array.from({ length: LIGHTS }, () => new Vector2()) }, uSmoke: { value: Array.from({ length: SMOKES }, () => new Vector3()) }
  }
  for (const k of ['Hz', 'F', 'Cx', 'Eye', 'HillBase', 'Level', 'Day', 'Cover', 'BandTop', 'BandH', 'Ripple', 'Shift', 'Storm', 'Wind', 'Dark', 'Gust']) uniforms['u' + k] = { value: 0 }
  const material = new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms, glslVersion: GLSL3, depthTest: false, depthWrite: false })
  const geometry = new PlaneGeometry(2, 2), quad = new Mesh(geometry, material), scene = new Scene(), camera = new Camera()
  quad.frustumCulled = false; scene.add(quad)
  let L, B, res = 1, reduced = false, shipKey, hillKey, keelKey, shineNow = 1
  const keels = document.createElement('canvas')

  const clear = (c, g) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(res, 0, 0, res, 0, 0) }

  /** Who has a light burning. Lamps go out one after another when the cutter shows, and come back the same way. */
  function lamps({ time, day, dayProgress, state, signals, active }) {
    const night = signals.day < 0.3, cutter = active.find(e => e.type === 'cutter'), working = active.some(e => e.type === 'lowwater')
    const since = (time - (cutter ? cutter.start : state.clearedAt)) / MIN
    const quench = (order, spread = 2) => state.dark ? since < 0.3 + order * spread : state.clearedAt === 0 || since > 0.8 + order * spread * 1.5
    const hour = dayProgress * 24 + (dayProgress < 0.5 ? 24 : 0), date = dayProgress < 0.5 ? day - 1 : day
    const house = i => {
      if (!night || !quench(0.3 + 0.7 * hash('order', i), 5)) return 0
      const { kind } = state.houses[i]
      if (kind === 'gallery') return working || hour < 23.5 ? 1 : 0.3
      if (kind === 'beacon') return working || active.some(e => e.type === 'skiff') ? 1 : 0
      if (working) return hash('wait', i, date) < 0.88 ? 1 : 0
      return hour < 20.5 + 5 * hash('bed', i, date) || hour > 29 + 2.5 * hash('up', i, date) ? 1 : 0
    }
    return { night, working, quench, house, watch: night && quench(0.5) && signals.storm < 0.9 }
  }

  function plates(state, lit, light) {
    const level = Math.round(clamp(light) * 5) / 5
    if (level !== shineNow || !shipKey) {
      shineNow = level; setShine(0.12 + 0.88 * level); shipKey = hillKey = keelKey = undefined
      clear(shore.c, shore.g); drawShore(shore.g, L); shore.t.needsUpdate = true
    }
    const a = state.hull + state.where.replace(/[^s]/g, '-') + lit.watch
    const b = JSON.stringify(state.houses) + state.stack + state.houses.map((h, i) => lit.house(i)), k = state.keels + '/' + state.hull
    if (a === shipKey && b === hillKey) return
    const [e0, e1] = glowParts
    if (a !== shipKey) {
      B = berth(L, state.hull)
      clear(ship.c, ship.g); clear(e0, e0.getContext('2d')); drawShip(ship.g, e0.getContext('2d'), B, state.where, lit.watch); bury(ship.g, B); ship.t.needsUpdate = true
      const [p, q] = waterline(B), m = (q[1] - p[1]) / (q[0] - p[0]), S = B.ship
      uniforms.uShipBase.value.set(p[1] - m * p[0], m)
      uniforms.uKeel.value.set(S.x, S.z, S.x - B.len * Math.cos(S.turn), S.z + B.len * Math.sin(S.turn))
    }
    if (b !== hillKey) { clear(hill.c, hill.g); clear(e1, e1.getContext('2d')); drawHill(hill.g, e1.getContext('2d'), L, state, lit.house); hill.t.needsUpdate = true }
    if (k !== keelKey) {
      const g = keels.getContext('2d'); clear(keels, g)
      const old = state.keels.map(hull => ({ hull, at: berth(L, hull) })).sort((x, y) => y.at.ship.z - x.at.ship.z)
      for (const { hull, at } of old) {
        const one = document.createElement('canvas'); one.width = keels.width; one.height = keels.height
        const o = one.getContext('2d'); o.setTransform(res, 0, 0, res, 0, 0); drawKeel(o, at, hull, state.hull - hull); bury(o, at)
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(one, 0, 0); g.restore(); one.width = one.height = 0
      }
    }
    shipKey = a; hillKey = b; keelKey = k
    const g = glow.g; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, glow.c.width, glow.c.height)
    g.globalCompositeOperation = 'lighter'; g.drawImage(e0, 0, 0); g.drawImage(e1, 0, 0); glow.t.needsUpdate = true
  }

  /** The crossing, 0 at the ship and 1 at the hill, as painting position and pixels per metre. */
  const along = t => {
    const [a, b, c] = L.path, u = 1 - t
    const x = u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], y = u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]
    return [x, y, (y - L.hz) / L.eye]
  }
  function person(g, x, y, m, dir, step, pull, who, bend = 0) {
    // A coat, a head and a hat brim, leaning into the work. Everyone keeps their own height.
    const h = (1.62 + 0.26 * hash('tall', who)) * m, lean = dir * mix(0.045, 0.30, pull) * h, s = Math.sin(step) * 0.15 * h
    const hx = x + lean + dir * 0.34 * bend * h, hem = 0.17 * h, sh = 0.12 * h, sy = y - (0.80 - 0.24 * bend) * h, back = dir * 0.10 * bend * h
    g.strokeStyle = g.fillStyle = '#04070a'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = Math.max(0.9, 0.095 * h)
    g.beginPath(); g.moveTo(x + s, y); g.lineTo(x + lean * 0.2, y - 0.36 * h); g.lineTo(x - s, y); g.stroke()
    g.beginPath(); g.moveTo(x - hem + lean * 0.1, y - 0.24 * h); g.quadraticCurveTo(mix(x - hem, hx - sh, 0.5) - back, y - 0.56 * h, hx - sh, sy)
    g.quadraticCurveTo(hx, sy - 0.10 * h, hx + sh, sy); g.quadraticCurveTo(mix(x + hem, hx + sh, 0.5) - back, y - 0.52 * h, x + hem + lean * 0.1, y - 0.24 * h); g.closePath(); g.fill()
    const cx = hx + lean * 0.22 + dir * 0.10 * bend * h, cy = sy - (0.115 - 0.03 * bend) * h
    g.beginPath(); g.ellipse(cx, cy, 0.075 * h, 0.095 * h, 0, 0, 7); g.fill()
    g.lineWidth = Math.max(0.8, 0.05 * h); g.beginPath(); g.moveTo(cx - 0.13 * h, cy - 0.035 * h); g.lineTo(cx + 0.13 * h, cy - 0.045 * h); g.stroke()
    // A short dark smear in the wet beneath.
    const wet = g.createLinearGradient(0, y, 0, y + 0.9 * h); wet.addColorStop(0, 'rgba(4,7,10,0.5)'); wet.addColorStop(1, 'rgba(4,7,10,0)')
    g.fillStyle = wet; g.fillRect(x - 0.12 * h, y, 0.24 * h, 0.9 * h)
    return [hx, sy + 0.14 * h]
  }
  function load(g, x, y, m, part, dir) {
    const { kind } = PARTS[part], len = { yard: 9, spar: 9, boat: 6, bowsprit: 9, gallery: 7 }[kind] ?? 6.5
    g.fillStyle = g.strokeStyle = '#04070a'; g.lineCap = 'round'
    g.lineWidth = 0.35 * m; g.beginPath(); g.moveTo(x - 3.2 * m, y); g.lineTo(x + 3.0 * m, y); g.lineTo(x + dir * 3.7 * m, y - 0.5 * m); g.stroke()
    if (kind === 'boat') { g.beginPath(); g.moveTo(x - 3.4 * m, y - 1.5 * m); g.quadraticCurveTo(x, y + 0.5 * m, x + 3.4 * m, y - 1.7 * m); g.closePath(); g.fill() }
    else if (kind === 'gallery') {
      // The stern stands upright on the sledge, moonlight coming through its empty panes.
      const lean = 0.10; gallery(g, g, (a, b) => [x + (a * 3.5 + b * lean * 6) * m, y - (0.5 + b * 5.6 - a * 0.22) * m], 0.75 * m, { lit: () => 0, pane: 'rgba(118,142,134,0.85)' })
    }
    else {
      g.lineCap = 'butt'
      for (let i = 0; i < 4; i++) {
        const a = -len / 2 + hash('cut', part, i) * 0.9, b = len / 2 - hash('end', part, i) * 1.3
        g.lineWidth = 0.33 * m; g.beginPath(); g.moveTo(x + a * m, y - (0.55 + 0.37 * i) * m); g.lineTo(x + b * m, y - (0.72 + 0.37 * i) * m); g.stroke()
      }
      for (const k of [-1.7, 1.5]) { g.lineWidth = 0.11 * m; g.beginPath(); g.moveTo(x + k * m, y - 0.35 * m); g.lineTo(x + k * m, y - 1.85 * m); g.stroke() }
    }
  }
  const BOAT = '#04070a'
  function skiff(g, x, y, m, way, night) {
    g.fillStyle = g.strokeStyle = BOAT; g.lineCap = 'round'
    g.beginPath(); g.moveTo(x - 4.4 * m, y - 1.5 * m); g.quadraticCurveTo(x, y - 0.5 * m, x + way * 4.6 * m, y - 1.8 * m); g.lineTo(x + way * 3.6 * m, y + 0.2 * m); g.lineTo(x - way * 3.8 * m, y + 0.2 * m); g.closePath(); g.fill()
    g.lineWidth = Math.max(0.9, 0.22 * m); g.beginPath(); g.moveTo(x + way * 0.6 * m, y - m); g.lineTo(x + way * 0.4 * m, y - 9.4 * m); g.stroke()
    g.beginPath(); g.moveTo(x + way * 1.9 * m, y - 9.8 * m); g.lineTo(x - way * 2.7 * m, y - 8.2 * m); g.quadraticCurveTo(x - way * 1.6 * m, y - 5 * m, x - way * 3 * m, y - 2.2 * m); g.lineTo(x + way * 1.7 * m, y - 2 * m); g.closePath()
    g.fillStyle = night ? '#0b1216' : '#1c2628'; g.fill()
  }
  function cutterHull(g, x, y, m) {
    g.fillStyle = g.strokeStyle = BOAT
    g.beginPath(); g.moveTo(x - 9 * m, y - 2.6 * m); g.lineTo(x + 9.5 * m, y - 2.4 * m); g.lineTo(x + 8.6 * m, y + 0.3 * m); g.lineTo(x - 7.4 * m, y + 0.3 * m); g.closePath(); g.fill()
    g.lineWidth = Math.max(0.8, 0.4 * m); g.beginPath(); g.moveTo(x - m, y); g.lineTo(x - 0.4 * m, y - 24 * m); g.moveTo(x - 8 * m, y - 2.4 * m); g.lineTo(x - 17 * m, y - 4.6 * m); g.stroke()
    g.fillStyle = '#0a1013'; g.beginPath(); g.moveTo(x, y - 17 * m); g.lineTo(x + 9 * m, y - 21 * m); g.lineTo(x + 13 * m, y - 4 * m); g.lineTo(x, y - 3.6 * m); g.closePath(); g.fill()
    g.beginPath(); g.moveTo(x - 1.4 * m, y - 20 * m); g.lineTo(x - 16 * m, y - 5 * m); g.lineTo(x - 2 * m, y - 4 * m); g.closePath(); g.fill()
  }
  function people(frame, lit) {
    const { time, state, active, signals } = frame, g = band.g, lights = [], [top, high] = L.band, u = uniforms
    const pace = reduced ? 0 : time, find = type => active.find(e => e.type === type)
    clear(band.c, g); g.translate(0, -top)
    const lamp = (x, y, foot, i, order, size = 2.4, reach = 78) => { if (lit.night && lit.quench(order)) lights.push([x, y, reduced ? 0.9 : 0.82 + 0.18 * Math.sin(time / 9000 + i * 7), foot, size, reach]) }

    // Out on the bay first, so that wreck and headland can stand in front.
    const boat = find('skiff'), cut = find('cutter'), [stern, bow] = waterline(B)
    u.uWake.value.set(0, 0, 0, 0)
    if (boat) {
      const { way } = boat.data, y = L.hz + 0.04 * (L.h - L.hz) + 12, m = (y - L.hz) / L.eye * 1.75, p = way > 0 ? boat.progress : 1 - boat.progress, x = mix(-40, L.w * 0.80, p)
      skiff(g, x, y, m, way, lit.night)
      const behind = x > bow[0] && x < stern[0] + 40, edge = Math.min(1, boat.progress * 12, (1 - boat.progress) * 12)
      u.uWake.value.set(x, y, way, behind ? 0 : edge)
      if (!behind && x < L.w * 0.665 && lit.night && lit.quench(0.1)) lights.push([x + way * 3 * m, y - 3 * m, 0.8, y, 1.9, 80])
    }
    if (cut) { const y = L.hz + 11, x = L.w * mix(0.70, 0.49, cut.progress); cutterHull(g, x, y, 1.9); u.uCutter.value.set(x - 12, y - 7, Math.min(1, cut.progress * 9, (1 - cut.progress) * 9), 0) } else u.uCutter.value.set(0, 0, 0, 0)
    if (boat || cut) {
      g.save(); g.globalCompositeOperation = 'destination-out'; g.setTransform(1, 0, 0, 1, 0, -top * res)
      if (u.uShift.value === 0) g.drawImage(ship.c, 0, 0); g.drawImage(hill.c, 0, 0); g.restore()
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, -top * res); g.drawImage(keels, 0, 0); g.restore()

    const low = find('lowwater'), haul = find('haul'), riding = state.where.indexOf('l'), at = haul ? mix(state.sledgeFrom, 1, haul.progress) : 0
    // Runner tracks hold bright water until the tide comes back over them.
    state.tracks.forEach(([from, to], i) => {
      const end = i === state.tracks.length - 1 && riding >= 0 ? at : to, moonX = u.uMoon.value.x, power = u.uMoon.value.w
      for (const side of [0.15, 1.05]) for (let t = Math.max(0.03, from); t < Math.min(0.88, end - 0.02); t += 0.02) {
        const [x0, y0, m] = along(t), [x1, y1] = along(t + 0.021), off = (side + i * 1.5 - 1) * m * 0.9
        const near = Math.exp(-(((x0 - moonX) / (0.16 * L.w)) ** 2))
        g.strokeStyle = `rgba(176,200,188,${(0.16 + 0.56 * near * power) * (0.6 + 0.4 * hash('wet', i, Math.round(t * 50)))})`
        g.lineWidth = 0.17 * m; g.beginPath(); g.moveTo(x0, y0 + off); g.lineTo(x1, y1 + off); g.stroke()
      }
    })
    for (const { part, at } of state.sand) { const [x, y, m] = along(at); load(g, x, y + 0.9 * m, m, part, 1) }

    if (low) {
      const busy = state.where.includes('s') || state.sand.length || riding >= 0
      const walk = 21 * MIN, every = 3.1 * MIN, first = Math.floor((time - low.start - walk) / every)
      for (let i = Math.max(0, first); i * every < time - low.start; i++) {
        if (hash('out', low.id, i) < (busy ? 0.3 : 0.8)) continue
        const t = (time - low.start - i * every) / walk; if (t < 0 || t > 1 || time > low.end - 15 * MIN) continue
        const [x, y, m] = along(1 - t), off = (hash('lane', i) - 0.5) * 3 * m
        const [hx, hy] = person(g, x, y + off, m, -1, pace / STEP + i, 0, i)
        if (hash('lamp', low.id, i) < 0.72) lamp(hx - 0.7 * m, hy + 0.55 * m, y + off, i, t)
      }
      // A gang stays under the stern, lowering the next piece.
      if (state.where.includes('s')) for (let i = 0; i < 4; i++) { const [x, y, m] = along(0.02 + 0.035 * i), Y = y + (i % 2) * 1.6 * m; const [hx, hy] = person(g, x, Y, m, i % 2 ? 1 : -1, 0.6, 0, 'stern' + i); if (i === 1) lamp(hx + 0.6 * m, hy + 0.4 * m, Y, 40 + i, 0) }
    }
    if (haul) {
      // The gang and its sledge. After a scare the gang goes on without it.
      const [x, y, m] = along(0.03 + 0.95 * at), step = pace / STEP
      if (riding >= 0) load(g, x, y + 0.5 * m, m, riding, 1)
      for (let i = 0; i < 5; i++) {
        const X = x + (6.2 + i * 1.7) * m, Y = y + (i % 2 ? 0.9 : 0.1) * m
        const [hx, hy] = person(g, X, Y, m, 1, step + i * 1.7, riding >= 0 ? 1 : 0, 'gang' + i)
        if (riding >= 0) { g.lineWidth = Math.max(0.6, 0.06 * m); g.beginPath(); g.moveTo(x + 3.4 * m, y - 0.4 * m); g.lineTo(hx, hy); g.stroke() }
        if (i === 4) lamp(hx + 0.8 * m, hy + 0.6 * m, Y, 60, 0.6)
      }
      if (riding >= 0) { const [hx, hy] = person(g, x - 5.4 * m, y + 0.7 * m, m, 1, step, 0, 'last'); lamp(hx + 0.7 * m, hy + 0.5 * m, y + 0.7 * m, 61, 0.3) }
    }
    const cockle = find('cockle')
    if (cockle) for (let i = 0; i < 6; i++) {
      // People with baskets come out from the shore, work slowly along the pools and go home again.
      // After dark every other one carries a lantern.
      const { progress, id } = cockle, side = i % 2 ? 1 : -1, there = clamp(Math.min(progress, 1 - progress) * 11 - 0.13 * i), away = there < 1
      if (there <= 0) continue
      const [x0, y0, m0] = along(0.97), out = there * there * (3 - 2 * there), dir = away ? (progress < 0.5 ? -1 : 1) : side
      const Z = mix(L.f / m0, 62 + 44 * hash('row', id, i), out), X = mix((x0 - L.cx) / m0, -2.5 + 2.6 * (i + 0.9 * hash('col', id, i)) + 5 * (progress - 0.5) * side, out), m = L.f / Z
      const x = L.cx + m * X, y = L.hz + m * L.eye, stoop = away ? 0 : clamp(0.5 + 2.5 * (Math.sin(pace / 60000 / (2 + i * 0.3) + i * 2) + 0.2))
      const [hx, hy] = person(g, x, y, m, dir, away ? pace / STEP + i : 0.7 + 0.25 * Math.sin(pace / 21000 + i), 0, 'cockle' + i, stoop)
      const bx = x + dir * (away ? 0.42 : 0.95) * m, by = y - (away ? 0.55 : 0) * m
      g.fillStyle = g.strokeStyle = BOAT; g.beginPath(); g.moveTo(bx - 0.30 * m, by - 0.36 * m); g.lineTo(bx + 0.30 * m, by - 0.36 * m); g.lineTo(bx + 0.21 * m, by); g.lineTo(bx - 0.21 * m, by); g.closePath(); g.fill()
      g.lineWidth = Math.max(0.6, 0.05 * m); g.beginPath(); g.arc(bx, by - 0.36 * m, 0.24 * m, Math.PI, 0); g.stroke()
      if (i % 2 === 0) lamp(hx + dir * 0.45 * m, hy + 0.5 * m, y, 70 + i, 0.2)
    }
    const work = find('build')
    if (work && state.stack.length) for (let i = 0; i < 7; i++) {
      // Between the big tides the lanterns climb the hill instead.
      const t = ((time - work.start) / (52 * MIN) + i / 7) % 1, up = t < 0.62 ? t / 0.62 : (1 - t) / 0.38
      if (i % 3 === 2 && t > 0.62) continue
      const [x, y] = laneAt(L, up * laneEnd(state)); lamp(x, y - 7, 2 * L.hillBase - y - 8, 80 + i, up, 2, 46)
    }
    band.t.needsUpdate = true
    u.uLight.value.forEach((v, i) => { const l = lights[i]; l ? v.set(l[0], l[1], l[2], l[3]) : v.set(0, 0, 0, 0); if (l) u.uLamp.value[i].set(l[4], l[5]) })
  }

  return {
    resize({ widthCss, heightCss, dpr }, { renderScale, motion }) {
      const scale = Math.min(dpr, 2) * renderScale
      renderer.setPixelRatio(1); renderer.setSize(Math.round(widthCss * scale), Math.round(heightCss * scale), false)
      L = B = compose(widthCss / heightCss); res = Math.min(2, Math.max(1.25, heightCss * scale / 900)); reduced = motion === 'reduced'
      for (const { c, t } of [ship, hill, shore, glow, band]) { c.width = Math.round(L.w * res); c.height = Math.round((c === band.c ? L.band[1] : L.h) * res); t.dispose() }
      for (const c of [...glowParts, keels]) { c.width = ship.c.width; c.height = ship.c.height }
      shipKey = hillKey = keelKey = undefined
      const u = uniforms; u.uSize.value.set(L.w, L.h); u.uHz.value = L.hz; u.uF.value = L.f; u.uCx.value = L.cx; u.uEye.value = L.eye
      u.uHillBase.value = L.hillBase; u.uBandTop.value = L.band[0]; u.uBandH.value = L.band[1]
    },
    draw(frame) {
      const { time, state, signals, active } = frame, minutes = (time - EPOCH) / MIN, u = uniforms
      const { moon } = signals, up = Math.cos(2 * Math.PI * moon.hour), full = 0.5 - 0.5 * Math.cos(2 * Math.PI * moon.age)
      u.uMoon.value.set(L.moon.x + moon.hour * L.moon.span * 2.6, L.hz + 40 - (L.hz + 40 - L.moon.top) * up, moon.age,
        (0.12 + 0.88 * Math.pow(full, 0.7)) * clamp(up * 3 + 0.2) * (1 - 0.6 * signals.storm))
      const sun = (frame.dayProgress - 0.5) * 24 / 3
      u.uSun.value.set(L.cx + (0.06 + 0.20 * sun) * L.w, L.hz - 74 + 34 * sun * sun, signals.day * (1 - 0.7 * signals.storm))
      u.uCloud.value.set((minutes * 0.0125) % 256, (minutes * 0.0027) % 256)
      u.uRipple.value = reduced ? 0 : (minutes * 0.55) % 512
      u.uGust.value = reduced ? 0 : (minutes * 0.11) % 256
      u.uLevel.value = signals.tide; u.uDay.value = signals.day; u.uCover.value = signals.cover; u.uStorm.value = signals.storm; u.uWind.value = signals.wind
      // A gale carries the next wreck in from the open bay and sets it down.
      const gale = active.find(e => e.type === 'gale'), run = gale ? clamp(gale.progress / 0.57) : 1
      u.uShift.value = run < 1 ? -0.8 * L.w * (1 - run) ** 2 : 0
      const light = Math.max(u.uMoon.value.w, signals.day) * (1 - 0.5 * signals.storm)
      u.uDark.value = clamp(1 - light * 1.7)
      const lit = lamps(frame)
      plates(state, lit, light); people(frame, lit)
      const smoke = chimneys(L, state)
      u.uSmoke.value.forEach((v, i) => smoke[i] ? v.set(smoke[i][0], smoke[i][1], (0.5 + 0.5 * hash('hearth', i)) * (signals.day > 0.3 || active.some(e => e.type === 'lowwater') ? 1 : 0.6)) : v.set(0, 0, 0))
      renderer.render(scene, camera)
    },
    dispose() {
      for (const p of [ship, hill, shore, glow, band]) { p.t.dispose(); p.c.width = p.c.height = 0 }
      for (const c of [...glowParts, keels]) c.width = c.height = 0
      geometry.dispose(); material.dispose(); renderer.dispose()
    }
  }
}
