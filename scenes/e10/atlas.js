// Tree and figure masks, drawn stroke by stroke with a fixed generator.
// Red: wood. Green: crown mass. Blue: when each fleck of blossom shows. Alpha: light on the crown.
export function generator(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function layer(size) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d', { willReadFrequently: true })
  g.fillStyle = '#000'
  g.fillRect(0, 0, size, size)
  g.scale(size / 512, size / 512)
  g.lineCap = 'round'
  return g
}

function dab(g, x, y, r, angle, stretch, tone, alpha) {
  g.save()
  g.translate(x, y)
  g.rotate(angle)
  g.scale(stretch, 1)
  const f = g.createRadialGradient(0, 0, 0, 0, 0, r)
  f.addColorStop(0, `rgba(${tone},${tone},${tone},${alpha})`)
  f.addColorStop(0.55, `rgba(${tone},${tone},${tone},${alpha * 0.72})`)
  f.addColorStop(1, `rgba(${tone},${tone},${tone},0)`)
  g.fillStyle = f
  g.fillRect(-r, -r, 2 * r, 2 * r)
  g.restore()
}

export function paintTree(size, seed, young, detail = 1) {
  const rnd = generator(seed), wood = layer(size), mass = layer(size), fleck = layer(size), light = layer(size)
  const base = 500, fork = young ? 330 : 352 + rnd() * 22
  const lean = (rnd() - 0.5) * 36
  wood.strokeStyle = '#fff'
  function limb(x, y, angle, length, width, depth) {
    const bend = (rnd() - 0.5) * 0.7
    const mx = x + Math.cos(angle + bend) * length * 0.55, my = y + Math.sin(angle + bend) * length * 0.55
    const ex = x + Math.cos(angle) * length, ey = y + Math.sin(angle) * length * 0.86
    wood.lineWidth = width
    wood.beginPath()
    wood.moveTo(x, y)
    wood.quadraticCurveTo(mx, my, ex, ey)
    wood.stroke()
    if (depth === 0) return
    const n = 2 + (rnd() < 0.55 ? 1 : 0)
    for (let i = 0; i < n; i++) {
      limb(ex, ey, angle + (i - (n - 1) / 2) * (0.62 + rnd() * 0.35) + (rnd() - 0.5) * 0.3,
        length * (0.66 + rnd() * 0.16), Math.max(1.1, width * 0.6), depth - 1)
    }
  }
  const top = 256 + lean
  for (let i = 0; i < 9; i++) {
    wood.lineWidth = (young ? 7 : 25) - i * (young ? 0.3 : 1)
    wood.beginPath()
    wood.moveTo(256 + lean * i / 9 + (i - 4) * 0.6, base - (base - fork) * i / 9)
    wood.lineTo(256 + lean * (i + 1) / 9, base - (base - fork) * (i + 1) / 9)
    wood.stroke()
  }
  const arms = young ? 3 : 5
  for (let i = 0; i < arms; i++) {
    limb(top, fork + 4, -Math.PI / 2 + (i - (arms - 1) / 2) * (young ? 0.5 : 0.5) + (rnd() - 0.5) * 0.2,
      young ? 46 : 58 + rnd() * 16, young ? 4 : 12, 4)
  }

  // An old apple: a wide, lumpy dome. A young one: a small loose tuft.
  const cx = 256 + lean, cy = young ? 262 : 236, rx = young ? 66 : 192, ry = young ? 88 : 142
  const lobes = Array.from({ length: young ? 4 : 10 }, (_, i) => {
    const a = Math.PI + (i + 0.5) / (young ? 4 : 10) * Math.PI
    const k = 0.42 + rnd() * 0.3
    return [cx + Math.cos(a) * rx * k * 1.08, cy + 26 + Math.sin(a) * ry * k, rx * (0.4 + rnd() * 0.16)]
  })
  lobes.push([cx, cy + 20, rx * 0.62], [cx - rx * 0.5, cy + 46, rx * 0.4], [cx + rx * 0.5, cy + 46, rx * 0.4])
  for (const [x, y, r] of lobes) dab(mass, x, y, r * 1.15, 0, 1.1, 255, 0.55)
  const spot = () => {
    const [x, y, r] = lobes[Math.floor(rnd() * lobes.length)]
    const a = rnd() * Math.PI * 2, k = Math.sqrt(rnd()) * 1.02
    return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k * 0.82, a]
  }
  for (let i = 0; i < 700 * detail * detail; i++) {
    const [x, y, a] = spot()
    dab(mass, x, y, (5 + rnd() * 14) / detail, a + 1.2, 1.7, rnd() < 0.24 / detail ? 0 : 255, 0.2 + rnd() * 0.3)
  }
  for (let i = 0; i < 420; i++) {
    const [x, y, a] = spot()
    const up = 1 - (y - cy + ry) / (2 * ry)
    dab(light, x, y, 10 + rnd() * 22, a + 1, 1.6, Math.round(255 * Math.max(0, Math.min(1, up * 1.25 + (rnd() - 0.5) * 0.35))), 0.5)
  }
  for (let i = 0; i < 2400 * detail; i++) {
    const [x, y, a] = spot()
    const up = 1 - (y - cy + ry) / (2 * ry)
    dab(fleck, x, y, (2.2 + rnd() * 4.6) / detail, a + 1.3, 1.5, Math.round(255 * Math.min(1, 0.2 + rnd() * 0.5 + up * 0.3)), 0.85)
  }
  return pack(size, [wood, mass, fleck, light])
}

export function paintFigure(size, step) {
  const g = layer(size)
  g.fillStyle = g.strokeStyle = '#fff'
  // Long coat, wide hat, one arm out with the lantern.
  g.beginPath()
  g.moveTo(222, 170); g.quadraticCurveTo(256, 142, 288, 172)
  g.quadraticCurveTo(306, 290, 314, 392); g.lineTo(204, 396)
  g.quadraticCurveTo(204, 270, 222, 170); g.fill()
  g.beginPath(); g.ellipse(254, 122, 25, 30, 0, 0, 7); g.fill()
  g.beginPath(); g.ellipse(254, 106, 48, 9, -0.06, 0, 7); g.fill()
  g.beginPath(); g.ellipse(253, 94, 25, 17, 0, 0, 7); g.fill()
  g.lineWidth = 26
  g.beginPath(); g.moveTo(280, 188); g.quadraticCurveTo(312, 232, 352, 250); g.stroke()
  g.lineWidth = 27
  g.beginPath(); g.moveTo(236, 380); g.lineTo(234 - step * 26, 496); g.stroke()
  g.beginPath(); g.moveTo(278, 380); g.lineTo(280 + step * 28, 494); g.stroke()
  g.lineWidth = 5
  g.beginPath(); g.moveTo(354, 250); g.lineTo(356, 282); g.stroke()
  return pack(size, [g, g, g, g])
}

// 0 staked sapling guard, 1 stump, 2 ladder, 3 crates, 4 cold pot, 5 brush pile
export function paintProps(size) {
  const rnd = generator(909), sheets = []
  const sheet = paint => {
    const shape = layer(size), tone = layer(size)
    const on = (value, draw) => {
      for (const [g, c] of [[shape, 255], [tone, Math.round(value * 255)]]) {
        g.fillStyle = g.strokeStyle = `rgb(${c},${c},${c})`
        draw(g)
      }
    }
    paint(on)
    sheets.push(pack(size, [shape, tone, shape, shape]))
  }
  const line = (width, ...p) => g => {
    g.lineWidth = width
    g.beginPath()
    g.moveTo(p[0], p[1])
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1])
    g.stroke()
  }
  const oval = (x, y, rx, ry) => g => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill() }
  sheet(on => {
    on(0.90, line(15, 292, 500, 292, 60))
    on(0.84, line(13, 252, 498, 252, 372))
    on(0.74, line(7, 250, 250, 292, 244))
  })
  sheet(on => {
    on(0.14, g => { g.beginPath(); g.moveTo(160, 500); g.quadraticCurveTo(196, 470, 200, 410); g.lineTo(314, 404); g.quadraticCurveTo(320, 470, 360, 500); g.fill() })
    on(0.86, oval(257, 406, 58, 20))
    on(0.60, oval(259, 407, 30, 10))
  })
  sheet(on => {
    on(0.66, line(15, 190, 500, 246, 44)); on(0.66, line(15, 330, 500, 266, 44))
    for (let i = 0; i < 7; i++) { const t = (i + 0.6) / 7.6; on(0.58, line(11, 190 + 56 * t, 500 - 456 * t, 330 - 64 * t, 500 - 456 * t)) }
    on(0.40, line(10, 256, 50, 404, 498))
  })
  sheet(on => {
    for (const [x, y] of [[130, 430], [276, 430], [204, 352]]) {
      on(0.12, g => g.fillRect(x - 6, y - 6, 134, 76))
      on(0.74, g => g.fillRect(x, y, 122, 24)); on(0.64, g => g.fillRect(x, y + 34, 122, 24))
      on(0.36, g => { for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(x + 14 + i * 19, y - 4, 13, 12, 0, 0, 7); g.fill() } })
    }
  })
  sheet(on => {
    on(0.12, g => { g.fillRect(196, 372, 120, 128); g.fillRect(236, 296, 40, 84) })
    on(0.34, oval(256, 374, 60, 13))
  })
  sheet(on => {
    for (let i = 0; i < 90; i++) {
      const x = 256 + (rnd() - 0.5) * 300, y = 492 - rnd() * 130 * (1 - Math.abs(x - 256) / 190), a = (rnd() - 0.5) * 1.6
      on(0.10 + rnd() * 0.12, line(4 + rnd() * 5, x - Math.cos(a) * 70, y + Math.sin(a) * 40, x + Math.cos(a) * 70, Math.min(500, y - Math.sin(a) * 40)))
    }
  })
  return sheets
}

function pack(size, layers) {
  const out = new Uint8Array(size * size * 4)
  layers.forEach((g, c) => {
    const d = g.canvas ? g.getImageData(0, 0, size, size).data : null
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) out[((size - 1 - y) * size + x) * 4 + c] = d[(y * size + x) * 4]
    }
  })
  return out
}
