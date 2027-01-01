import { crest, layout, paintPlates } from './plate.js'
import { drawCairn, drawFallen } from './cairn.js'
import { ravenAt, drawRaven, drawShaken } from './raven.js'
import { catAt, drawCat, gaze } from './cat.js'
import { depth, lateral, track, walk, smooth } from './route.js'
import { rng, noise } from './noise.js'

const MAN = 1.7, MARK = 1.95
const layer = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c }
const mix = (a, b, t) => a + (b - a) * t
const blend = (a, b, t) => a.map((v, i) => Math.round(mix(v, b[i], t))).join(',')

export function mount(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false })
  let L, k, plates, base, light, full, painted
  const sprites = new Map(), pelt = [layer(1, 1), layer(1, 1)]

  // Where a point of the route lands, in CSS pixels. The crest marker stands in front of it all.
  const spot = (q, side, high = MAN) => {
    const z = depth(q)
    // A tall window opens the near bends sideways, so markers clear the crest.
    const wide = Math.sign(side) * Math.abs(side) ** mix(1, .68, L.tall)
    return { z, q, x: L.anchor + L.spread * wide, y: L.ground(z), tall: high * L.metre(z) }
  }
  const stand = (c, cairns) => c.id === 0
    ? { z: 2.3, q: 1, x: L.anchor, y: L.ground(2.3), tall: MAN * L.metre(2.3), c }
    : { ...spot(c.q, lateral(c.q, cairns), MARK), c }

  function resize({ widthCss, heightCss, dpr }, { renderScale, motion }) {
    const W = Math.max(1, widthCss), H = Math.max(1, heightCss)
    k = Math.min(dpr, 2) * renderScale
    canvas.width = Math.round(W * k); canvas.height = Math.round(H * k)
    full = motion === 'full'
    if (!L || L.W !== W || L.H !== H || plates.k !== k) {
      L = layout(W, H)
      plates = paintPlates(L, Math.min(k, Math.sqrt(1.5e6 / (W * H))))
      plates.k = k
      base = layer(W * k, H * k); light = layer(W / 2, H / 2)
    }
    sprites.clear(); painted = undefined
  }

  // The trodden line. Between close markers it is one path; across a gap it frays into guesses.
  function groove(c, cairns, sun) {
    const dark = blend([10, 34, 92], [70, 112, 164], sun), lip = blend([134, 182, 226], [240, 247, 252], sun)
    for (const strand of [-.9, -.35, .3, .85]) {
      const line = []
      for (let q = .01; q < 1.34; q += .006) {
        const side = lateral(q, cairns, strand), off = Math.abs(side - lateral(q, cairns))
        const p = spot(q, side), m = L.metre(p.z)
        line.push({ ...p, half: .30 * m * (1 - .55 * smooth(0, .05, off)) * (1 + .5 * (noise(q * 60, strand * 9) - .5)), pale: smooth(.004, .05, off) })
      }
      for (const [grow, shift, color, a] of [[1.25, .07, lip, .07], [1, 0, dark, .13]]) {
        for (let i = 1; i < line.length; i++) {
          const p = line[i - 1], n = line[i], h = .24 * grow
          c.fillStyle = `rgba(${color},${a * (1 + 1.1 * p.pale)})`
          c.beginPath(); c.moveTo(p.x - p.half * .4, p.y + p.half * (shift - h)); c.lineTo(n.x - n.half * .4, n.y + n.half * (shift - h))
          c.lineTo(n.x + n.half * .4, n.y + n.half * (shift + h)); c.lineTo(p.x + p.half * .4, p.y + p.half * (shift + h)); c.fill()
        }
      }
    }
    const r = rng('groove')
    for (let q = .40, side = 1; q < 1.34; side = -side) {
      const p = spot(q, lateral(q, cairns)), m = L.metre(p.z)
      q += .008 * (.8 + .4 * r())
      c.fillStyle = `rgba(${blend([8, 24, 70], [58, 98, 150], sun)},${.14 + .16 * r()})`
      c.beginPath(); c.ellipse(p.x + (r() - .5) * m * .3, p.y + side * m * .03 + (r() - .5) * m * .03, m * (p.z > 9 ? .11 : .062), m * .014, 0, 0, 7); c.fill()
    }
  }

  // Snow builds up on the sheltered side of every marker, higher behind a taller one.
  function lee(c, p, sun) {
    const grown = p.c.stones.length / 45, w = p.tall * (.75 + .75 * grown), h = p.tall * .11
    c.save(); c.translate(p.x + w * .42, p.y - h * .02); c.scale(w, h)
    const tint = blend([136, 182, 226], [246, 250, 253], sun), g = c.createRadialGradient(-.25, 0, 0, 0, 0, 1)
    g.addColorStop(0, `rgba(${tint},.70)`); g.addColorStop(.5, `rgba(${tint},.28)`); g.addColorStop(1, `rgba(${tint},0)`)
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore()
    c.fillStyle = `rgba(${blend([6, 18, 54], [52, 88, 138], sun)},.42)`
    c.beginPath(); c.ellipse(p.x, p.y + p.tall * .012, p.tall * .33, p.tall * .035, 0, 0, 7); c.fill()
  }

  // Everything that only changes with the hour or with the markers is painted once and kept.
  function ground(state, marks, sun) {
    const step = Math.round(sun * 160) / 160
    const sign = step + '|' + state.cairns.map(c => c.id + ':' + c.stones.length + ':' + c.q).join()
    if (painted === sign) return
    painted = sign
    const c = base.getContext('2d')
    c.setTransform(k, 0, 0, k, 0, 0)
    c.globalAlpha = 1; c.drawImage(plates.night, 0, 0, L.W, L.H)
    if (step > 0) { c.globalAlpha = step; c.drawImage(plates.day, 0, 0, L.W, L.H); c.globalAlpha = 1 }
    groove(c, state.cairns, step)
    for (const p of marks) lee(c, p, step)
  }

  function lanternLight(lamp, marks, power, storm) {
    const c = light.getContext('2d'), m = L.metre(lamp.z)
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'
    c.clearRect(0, 0, light.width, light.height); c.setTransform(.5, 0, 0, .5, 0, 0)
    const reach = Math.max(L.S * .11, m * 8), flat = .19
    c.save(); c.translate(lamp.x, lamp.ground); c.scale(reach, reach * flat)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, `rgba(255,178,82,${.95 * power})`); g.addColorStop(.16, `rgba(240,138,58,${.62 * power})`)
    g.addColorStop(.48, `rgba(190,92,52,${.22 * power})`); g.addColorStop(1, 'rgba(120,60,70,0)')
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore()
    // Every marker in reach throws its shadow directly away from the light.
    c.globalCompositeOperation = 'destination-out'
    for (const p of marks) {
      const dx = p.x - lamp.x, dy = (p.y - lamp.ground) / flat, d = Math.hypot(dx, dy)
      if (d > reach || d < 1) continue
      const nx = dx / d, ny = dy / d, half = p.tall * .24, far = reach * 1.2
      const s = c.createLinearGradient(p.x, p.y, p.x + nx * far, p.y + ny * far * flat)
      s.addColorStop(0, 'rgba(0,0,0,.95)'); s.addColorStop(1, 'rgba(0,0,0,.35)')
      c.fillStyle = s
      c.beginPath(); c.moveTo(p.x - ny * half, p.y + nx * half * flat); c.lineTo(p.x + ny * half, p.y - nx * half * flat)
      c.lineTo(p.x + nx * far + ny * half * 2.6, p.y + (ny * far - nx * half * 2.6) * flat)
      c.lineTo(p.x + nx * far - ny * half * 2.6, p.y + (ny * far + nx * half * 2.6) * flat); c.fill()
    }
    ctx.globalAlpha = .42 * (1 - .5 * storm); ctx.drawImage(light, 0, 0, L.W, L.H)
    ctx.globalAlpha = .8; ctx.globalCompositeOperation = 'screen'
    ctx.drawImage(light, 0, 0, L.W, L.H)
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'
  }

  // Drawn one unit tall, facing right, with the lantern held out in front.
  function traveler(p, way, step, cloth, warm, frost) {
    const h = p.tall, swing = .055 * step
    const shape = (points, fill) => {
      ctx.beginPath()
      points.forEach(([x, y, cx, cy], i) => i ? cx === undefined ? ctx.lineTo(x, y) : ctx.quadraticCurveTo(cx, cy, x, y) : ctx.moveTo(x, y))
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill()
    }
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(h * way, h)
    for (const side of [-1, 1]) {
      const f = side * (.045 + swing) - .005
      shape([[side * .035 - .055, -.30], [side * .035 + .055, -.30], [f + .042, -.06], [f + .085, -.012, f + .085, -.045], [f + .085, .004], [f - .042, .004], [f - .040, -.10]], cloth)
    }
    // Staff, set down on the far side.
    ctx.strokeStyle = cloth; ctx.lineCap = 'round'; ctx.lineWidth = .016
    ctx.beginPath(); ctx.moveTo(-.115, -.80); ctx.lineTo(-.185 - swing * .6, .004); ctx.stroke()
    // Long coat, leaning into the wind, its hem pulled back.
    shape([[.045, -.845], [.105, -.70, .098, -.80], [.110, -.46, .092, -.58], [.150, -.205, .118, -.32], [.060, -.175], [-.020, -.215], [-.090, -.170], [-.195, -.225], [-.140, -.46, -.168, -.34], [-.125, -.70, -.128, -.58], [-.045, -.845, -.110, -.81]], cloth)
    // Pack with a rolled blanket across it.
    shape([[-.075, -.800], [-.215, -.765, -.180, -.820], [-.232, -.520, -.250, -.640], [-.110, -.470, -.180, -.470]], cloth)
    ctx.beginPath(); ctx.ellipse(-.150, -.822, .088, .036, .14, 0, 7); ctx.fill()
    // Hood.
    shape([[-.060, -.810], [-.050, -.955, -.098, -.905], [.030, -1.0, -.015, -1.005], [.096, -.915, .092, -.985], [.066, -.830, .098, -.862]], cloth)
    // Arm and lantern.
    ctx.lineWidth = .056; ctx.beginPath(); ctx.moveTo(.045, -.735); ctx.quadraticCurveTo(.110, -.655, .205, -.660); ctx.stroke()
    ctx.lineWidth = .010; ctx.beginPath(); ctx.moveTo(.228, -.655); ctx.lineTo(.250, -.605); ctx.stroke()
    // Light catches the near edge of the coat, the sleeve and the hood.
    ctx.strokeStyle = `rgba(255,172,84,${warm})`; ctx.lineWidth = .013
    ctx.beginPath(); ctx.moveTo(.103, -.62); ctx.quadraticCurveTo(.094, -.50, .112, -.40); ctx.quadraticCurveTo(.122, -.30, .146, -.215); ctx.stroke()
    ctx.lineWidth = .010; ctx.beginPath(); ctx.moveTo(.105, -.640); ctx.lineTo(.200, -.634); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(.092, -.905); ctx.quadraticCurveTo(.094, -.865, .068, -.832); ctx.stroke()
    ctx.strokeStyle = `rgba(214,112,48,${warm * .45})`; ctx.lineWidth = .020
    ctx.beginPath(); ctx.moveTo(.082, -.58); ctx.quadraticCurveTo(.074, -.42, .108, -.235); ctx.stroke()
    if (frost > 0) {
      ctx.strokeStyle = `rgba(170,204,236,${.75 * frost})`; ctx.lineWidth = .016
      ctx.beginPath(); ctx.moveTo(-.222, -.838); ctx.quadraticCurveTo(-.150, -.868, -.080, -.852); ctx.moveTo(-.045, -.965); ctx.quadraticCurveTo(-.005, -1.0, .045, -.992); ctx.stroke()
    }
    ctx.restore()
  }

  function flame(x, y, size, power) {
    ctx.save(); ctx.globalCompositeOperation = 'screen'
    const g = ctx.createRadialGradient(x, y, 0, x, y, size)
    g.addColorStop(0, `rgba(255,206,120,${power})`); g.addColorStop(.12, `rgba(255,160,64,${.55 * power})`)
    g.addColorStop(.4, `rgba(200,96,50,${.18 * power})`); g.addColorStop(1, 'rgba(120,50,40,0)')
    ctx.fillStyle = g; ctx.fillRect(x - size, y - size, 2 * size, 2 * size); ctx.restore()
  }
  function wick(x, y, tall) {
    const w = Math.max(1.2, tall * .026), h = Math.max(1.6, tall * .040)
    ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.ellipse(x, y, w * 1.1, h * 1.05, 0, 0, 7); ctx.fill()
    ctx.fillStyle = '#fff0c4'; ctx.beginPath(); ctx.ellipse(x, y + h * .1, w * .62, h * .68, 0, 0, 7); ctx.fill()
    if (tall < 70) return
    ctx.strokeStyle = 'rgba(28,18,20,.9)'; ctx.lineWidth = tall * .009
    ctx.strokeRect(x - w, y - h, 2 * w, 2 * h)
    ctx.beginPath(); ctx.moveTo(x - w * 1.25, y - h); ctx.lineTo(x + w * 1.25, y - h); ctx.moveTo(x - w * 1.25, y + h); ctx.lineTo(x + w * 1.25, y + h); ctx.stroke()
  }

  // Loose snow running low over the field, parting around each marker.
  function spindrift(time, wind, marks, sun, storm) {
    const r = rng('spindrift'), now = full ? time / 60000 : 0, tint = blend([160, 200, 236], [255, 255, 255], sun)
    ctx.lineCap = 'round'
    for (let i = 0; i < 100 + 60 * storm; i++) {
      const z = 2.7 * (64 / 2.7) ** (1 - r() ** .8), m = L.metre(z), run = L.W * 1.4
      const len = Math.min(L.S * .20, (1.1 + 2.6 * r()) * m), pace = (.8 + .9 * r()) * Math.min(m * .55, L.S * .16)
      const x = ((r() * run + now * pace) % run) - L.W * .2, gust = .55 + .45 * Math.sin(now * .35 + x / L.S * 3 + i * .1)
      let y = L.ground(z) - r() * .14 * m
      for (const p of marks) {
        const dx = x - p.x, dy = y - p.y, near = Math.exp(-((dx / p.tall) ** 2) * 2 - ((dy / (p.tall * .3)) ** 2))
        y += (dy >= 0 ? 1 : -1) * near * p.tall * .12
      }
      const a = (.07 + .20 * r()) * (.35 + .65 * wind) * gust * (1 + storm)
      const g = ctx.createLinearGradient(x - len, 0, x + len, 0)
      g.addColorStop(0, `rgba(${tint},0)`); g.addColorStop(.6, `rgba(${tint},${a})`); g.addColorStop(1, `rgba(${tint},0)`)
      ctx.strokeStyle = g; ctx.lineWidth = Math.max(.7, .035 * m * (.4 + r()))
      ctx.beginPath(); ctx.moveTo(x - len, y + .02 * m); ctx.quadraticCurveTo(x, y - .05 * m, x + len, y); ctx.stroke()
    }
  }

  // Slow cloud shadows sliding across the wall and the field.
  function clouds(time, sun, storm) {
    const now = time / 3600000, r = rng('clouds')
    ctx.save(); ctx.globalCompositeOperation = 'multiply'
    for (let i = 0; i < 4; i++) {
      const wide = L.S * (.5 + .5 * r()), high = wide * (.22 + .14 * r()), run = L.W + 2.4 * wide
      const x = ((r() * run + now * L.S * (.35 + .3 * r())) % run) - 1.2 * wide, y = L.foot * (.35 + .95 * r())
      ctx.save(); ctx.translate(x, y); ctx.scale(wide, high)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1), a = (.26 - .04 * sun) * (1 - storm)
      g.addColorStop(0, `rgba(76,122,186,${a})`); g.addColorStop(.5, `rgba(76,122,186,${a * .55})`); g.addColorStop(1, 'rgba(76,122,186,0)')
      ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2); ctx.restore()
    }
    ctx.restore()
  }

  // A whiteout takes the mountain first, then the field from the far side inward.
  function whiteout(storm, sun) {
    const tint = blend([44, 82, 140], [184, 207, 226], sun)
    const g = ctx.createLinearGradient(0, 0, 0, L.H), f = L.foot / L.H
    g.addColorStop(0, `rgba(${tint},${.80 * storm})`); g.addColorStop(f * .5, `rgba(${tint},${.90 * storm})`)
    g.addColorStop(f * 1.02, `rgba(${tint},${.95 * storm})`); g.addColorStop(Math.min(1, f * 1.22), `rgba(${tint},${.62 * storm})`); g.addColorStop(1, `rgba(${tint},${.12 * storm})`)
    ctx.fillStyle = g; ctx.fillRect(0, 0, L.W, L.H)
  }
  function flying(time, storm, sun) {
    const r = rng('flying'), now = full ? time / 60000 : 0, tint = blend([190, 216, 240], [255, 255, 255], sun)
    ctx.lineCap = 'round'
    for (let i = 0; i < 430; i++) {
      const near = r() ** 1.6, len = L.S * (.006 + .045 * near), pace = L.S * (.30 + .95 * near), slant = .16 + .16 * r()
      const run = L.W * 1.2, fall = L.H * 1.1
      const x = ((r() * run + now * pace) % run) - L.W * .1, y = ((r() * fall + now * pace * slant) % fall) - L.H * .05
      ctx.strokeStyle = `rgba(${tint},${storm * (.08 + .26 * r()) * (1 - .4 * near)})`; ctx.lineWidth = Math.max(.6, (.8 + 1.8 * near) * Math.min(1, L.S / 900) ** 1.6)
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len, y - len * slant); ctx.stroke()
    }
  }

  // Markers are painted once per change of stones, daylight or lantern strength.
  function marker(p, day, lamp, frost, sun, seen) {
    const power = Math.round(Math.min(1.5, lamp?.power ?? 0) * 14) / 14, step = Math.round(sun * 10) / 10
    const sign = [p.c.stones.length, p.c.fallen.length, Math.floor(day / 8), power, power ? lamp.side : 0, step, Math.round(frost * 8), Math.round(p.tall * 4)].join()
    const wide = p.tall * 1.9, high = p.tall * 1.35
    let s = sprites.get(p.c.id)
    if (s?.sign !== sign) {
      const c = s?.canvas ?? layer(1, 1)
      c.width = Math.ceil(wide * k); c.height = Math.ceil(high * k)
      const at = c.getContext('2d')
      at.setTransform(k, 0, 0, k, 0, 0)
      drawFallen(at, p.c.id, p.c, wide * .42, p.tall * 1.2, p.tall)
      drawCairn(at, p.c.id, p.c, wide * .42, p.tall * 1.22, p.tall, day, power ? { side: lamp.side, power } : null, frost, step)
      sprites.set(p.c.id, s = { sign, canvas: c })
    }
    ctx.globalAlpha = seen
    ctx.drawImage(s.canvas, p.x - wide * .42, p.y - p.tall * 1.2, s.canvas.width / k, s.canvas.height / k)
    ctx.globalAlpha = 1
  }

  // The same lantern light as on the markers.
  function lit(p, walkers, glow) {
    let lamp
    for (const w of walkers) {
      const m = L.metre(Math.max(p.z, w.z)), dx = (w.lamp.x - p.x) / m, dz = (w.z - p.z) * .5
      const power = 1.5 * glow / (1 + (Math.hypot(dx, dz) / 4.5) ** 2)
      if (!lamp || power > lamp.power) lamp = { side: dx < 0 ? -1 : 1, dx, power }
    }
    return lamp
  }

  function draw({ time, day, state, active, signals }) {
    if (!L) return
    const { cairns } = state, { storm, wind } = signals, sun = signals.light * (1 - .25 * storm)
    const marks = cairns.map(c => stand(c, cairns)).sort((a, b) => b.z - a.z)
    for (const id of sprites.keys()) if (!cairns.some(c => c.id === id)) sprites.delete(id)
    ground(state, marks, sun)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(base, 0, 0)
    ctx.setTransform(k, 0, 0, k, 0, 0)
    ctx.imageSmoothingQuality = 'high'

    const glow = 1 - .82 * sun
    const walkers = active.filter(e => e.type === 'crossing').map(e => {
      const at = walk(e.data, e.progress), p = spot(at.q, track(e.data, at.q, cairns))
      const next = at.q + (e.data.to > e.data.from ? .01 : -.01), way = track(e.data, next, cairns) < track(e.data, at.q, cairns) ? -1 : 1
      p.x += p.tall * (at.resting ? .50 : .30)
      p.way = at.resting ? -1 : way
      p.stride = at.resting || !full ? .15 : Math.sin(time / 8600)
      p.lamp = { z: p.z, x: p.x + p.way * .25 * p.tall, y: p.y - .55 * p.tall, ground: p.y }
      return p
    }).filter(p => p.q > .01 && p.q < 1.12)

    if (storm < 1) clouds(full ? time : 0, sun, storm)
    if (storm > 0) whiteout(storm, sun)
    for (const p of walkers) lanternLight(p.lamp, marks, glow, storm)
    spindrift(time, wind, marks.filter(p => p.tall > 20), sun, storm)

    // The raven sits out a whiteout somewhere else.
    const bird = storm < .25 && ravenAt(time, marks, L, full)
    if (bird) { bird.z -= .02; bird.wings = true }
    // The cat sits it out behind the crest marker, one step further from us than its stones.
    const cat = catAt(time, active.find(e => e.type === 'whiteout'), full), m = .93 * L.metre(2.3)
    cat.z = 2.31; cat.tail = true; cat.x = L.anchor + cat.x * L.metre(2.3); cat.y = crest(L, cat.x) + .03 * m
    cat.slope = Math.max(-.5, Math.min(.5, (crest(L, cat.x + .16 * m) - crest(L, cat.x - .16 * m)) / (.32 * m)))
    const things = [...marks, ...walkers, ...(cat.seen ? [cat] : []), ...(bird ? [bird] : [])].sort((a, b) => b.z - a.z)
    let rock = false
    for (const p of things) {
      if (!rock && p.z < 4) {
        rock = true
        ctx.drawImage(plates.nearNight, 0, plates.nearY, L.W, plates.nearH)
        if (sun > 0) { ctx.globalAlpha = sun; ctx.drawImage(plates.nearDay, 0, plates.nearY, L.W, plates.nearH); ctx.globalAlpha = 1 }
      }
      if (p.tail) { drawCat(ctx, p, p.x, p.y, m, gaze(L, p, p.x, bird && { ...bird, seen: 1 - 4 * storm }, walkers), full ? time : 0, sun, lit(p, walkers, glow), pelt, k); continue }
      if (p.wings) { ctx.globalAlpha = 1 - 4 * storm; drawRaven(ctx, p, time, sun); if (full) drawShaken(ctx, p, wind, sun); ctx.globalAlpha = 1; continue }
      const seen = 1 - storm * smooth(4, 26, p.z) * .93
      if (!p.c) {
        flame(p.lamp.x, p.lamp.y, Math.max(L.S * .04, p.tall * 1.2) * (1 + 1.5 * storm), Math.max(.3, glow))
        traveler(p, p.way, p.stride, `rgb(${blend([7, 13, 32], blend([44, 82, 140], [184, 207, 226], sun).split(',').map(Number), Math.min(.62, 1 - seen))})`, .35 + .6 * glow, storm)
        wick(p.lamp.x, p.lamp.y, p.tall)
        continue
      }
      marker(p, day, lit(p, walkers, glow), .25 + .55 * signals.cold, sun, seen)
    }
    if (storm > 0) flying(time, storm, sun)
  }

  return {
    resize, draw,
    dispose() {
      for (const c of [base, light, plates?.night, plates?.day, plates?.nearNight, plates?.nearDay, ...pelt, ...[...sprites.values()].map(s => s.canvas)]) if (c) c.width = c.height = 1
      sprites.clear(); plates = base = light = L = undefined
      canvas.width = canvas.height = 1
    }
  }
}
