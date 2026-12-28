// A marker is drawn stone by stone from the world's own list, bottom to top.
import { rng } from './noise.js'

// Course by course: width, stones, height. A broad foot, rough shoulders and a small head.
const ROWS = [[.60, 6, .092], [.55, 5, .080], [.52, 5, .074], [.47, 5, .070], [.45, 4, .078], [.41, 4, .066],
  [.395, 4, .070], [.37, 3, .080], [.35, 3, .062], [.50, 2, .064], [.285, 2, .072], [.20, 1, .058], [.185, 1, .108]]

const cache = new Map()
export function slots(id) {
  if (cache.has(id)) return cache.get(id)
  const r = rng('cairn/' + id), list = [], cells = 80, top = new Float32Array(cells)
  const cell = x => Math.max(0, Math.min(cells - 1, Math.floor((x + .5) * cells)))
  let lean = 0
  for (const [wide, n, high] of ROWS) {
    const parts = Array.from({ length: n }, () => .55 + .9 * r()), sum = parts.reduce((a, b) => a + b)
    lean += (r() - .5) * .022
    let x = lean - wide / 2
    const line = parts.map(part => { const w = part / sum * wide; x += w; return { x: x - w / 2, w } })
    // Inner stones go down first. Each one settles on whatever is already under it.
    line.sort((a, b) => Math.abs(a.x - lean) - Math.abs(b.x - lean))
    for (const { x, w } of line) {
      const h = high * (.72 + .56 * r()), from = cell(x - w * .42), to = cell(x + w * .42)
      let rest = 0
      for (let c = from; c <= to; c++) rest += top[c] / (to - from + 1)
      const tilt = (top[to] - top[from]) / Math.max(.02, w)
      const s = { x, y: rest - .008, w: w * 1.10, h: h * 1.12, turn: Math.max(-.2, Math.min(.2, tilt * .5)) + (r() - .5) * .07, tone: r() }
      const lip = .10 + .16 * r(), cut = r() < .5 ? 1 : -1
      const shape = [[-.5, .30], [-.44, .06], [-.10, -.02], [.36, .02], [.5, .26], [.48, .66], [.34, .95], [.02 * cut, 1.02], [-.33, .93], [-.48, .70]]
      s.points = shape.map(([a, b]) => [(a + (r() - .5) * .09) * s.w, (b + (r() - .5) * .13) * s.h])
      s.ridge = lip; s.cut = cut
      for (let c = cell(x - w / 2); c <= cell(x + w / 2); c++) top[c] = Math.max(top[c], rest + h * .97)
      list.push(s)
    }
  }
  cache.set(id, list)
  return list
}

const path = (ctx, s, x, y, k, grow = 1) => {
  const c = Math.cos(s.turn), n = Math.sin(s.turn)
  ctx.beginPath()
  s.points.forEach(([a, b], i) => {
    const X = x + (a * c - b * n) * k * grow, Y = y - (a * n + b * c) * k * grow
    i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y)
  })
  ctx.closePath()
}

// lamp: { side: -1..1, rise, power } describes warm light reaching this marker.
export function drawCairn(ctx, id, cairn, x, base, tall, day, lamp, frost, sun = 0) {
  const all = slots(id), fine = tall > 60
  // Darkness between the stones, so the pile reads as one mass.
  ctx.fillStyle = '#04070f'
  cairn.stones.forEach((_, i) => {
    if (i > cairn.stones.length - 5) return
    const s = all[i]; path(ctx, s, x + s.x * tall * .90, base - (s.y - .10 * s.h) * tall, tall, 1.12); ctx.fill()
  })
  cairn.stones.forEach((laid, i) => {
    const s = all[i], X = x + s.x * tall, Y = base - s.y * tall
    const fresh = Math.max(0, 1 - (day - laid) / 365), t = s.tone
    path(ctx, s, X, Y, tall)
    ctx.fillStyle = `hsl(${222 - 8 * fresh} ${58 - 20 * fresh}% ${4.5 + 4.5 * t + 8 * fresh * (.5 + .5 * t) + 6 * sun}%)`
    ctx.fill()
    if (!fine) return
    ctx.save()
    ctx.clip()
    const top = Y - s.h * tall, w = s.w * tall, h = s.h * tall, r = rng(id + '/face/' + i)
    // The upper face takes cold light from the open sky. The break below it stays dark.
    const lip = top + h * (.16 + s.ridge), slope = s.cut * h * .10
    ctx.beginPath(); ctx.moveTo(X - w, top - h); ctx.lineTo(X + w, top - h); ctx.lineTo(X + w, lip + slope)
    ctx.lineTo(X + w * .12, lip + h * .07); ctx.lineTo(X - w * .2, lip - h * .02); ctx.lineTo(X - w, lip - slope); ctx.fill()
    ctx.fillStyle = `rgba(${74 + 70 * sun},${128 + 50 * sun},206,${.15 + .15 * t + .14 * fresh + .14 * sun})`; ctx.fill()
    ctx.beginPath(); ctx.moveTo(X + w * (.10 + .25 * t) * s.cut, lip); ctx.lineTo(X + w * s.cut, top); ctx.lineTo(X + w * s.cut, Y + h)
    ctx.lineTo(X + w * (.22 + .1 * t) * s.cut, Y + h * .2); ctx.fillStyle = 'rgba(1,3,10,.42)'; ctx.fill()
    const n = Math.round(10 + tall / 22)
    for (let q = 0; q < n; q++) {
      const fx = X + (r() - .5) * w, fy = Y - r() * h, len = (.01 + .035 * r()) * tall, tip = (r() - .5) * .5
      ctx.strokeStyle = r() < .42 ? `rgba(96,142,200,${.06 + .16 * r()})` : 'rgba(1,3,10,.34)'
      ctx.lineWidth = Math.max(.5, tall * (.0015 + .003 * r()))
      ctx.beginPath(); ctx.moveTo(fx - len, fy - len * tip); ctx.lineTo(fx + len * .3, fy + len * .1); ctx.lineTo(fx + len, fy + len * tip); ctx.stroke()
    }
    // Lichen needs years, so only old stones carry it.
    for (let q = 0; q < 26 * (1 - fresh) * t; q++) {
      ctx.fillStyle = `rgba(150,172,168,${.08 + .20 * r()})`
      const size = tall * (.0014 + .0036 * r())
      ctx.fillRect(X + (r() - .5) * w * .8 + size * 5 * (r() - .5), Y - h * (.25 + .6 * r()), size * 1.6, size)
    }
    const g = ctx.createLinearGradient(0, top, 0, Y)
    g.addColorStop(.45, 'rgba(1,3,10,0)'); g.addColorStop(1, 'rgba(1,3,10,.72)')
    ctx.fillStyle = g; ctx.fillRect(X - w, top - h, 2 * w, 3 * h)
    ctx.restore()
  })
  if (lamp && lamp.power > .01) {
    // A warm edge on whichever faces look toward the lantern.
    cairn.stones.forEach((_, i) => {
      const s = all[i], X = x + s.x * tall, Y = base - s.y * tall
      const facing = Math.max(0, fine ? s.x * 5.5 * lamp.side - .35 : s.x * 4.6 * lamp.side + .2), a = Math.min(.95, lamp.power * facing)
      if (a < .02) return
      ctx.save(); path(ctx, s, X, Y, tall); ctx.clip()
      const g = ctx.createLinearGradient(X + s.w * .5 * tall * lamp.side, 0, X - s.w * .35 * tall * lamp.side, 0)
      g.addColorStop(0, `rgba(255,170,72,${a})`); g.addColorStop(fine ? .3 : .6, `rgba(214,110,44,${a * .3})`); g.addColorStop(1, 'rgba(180,80,30,0)')
      ctx.fillStyle = g
      ctx.fillRect(X - s.w * tall, Y - s.h * tall * 1.3, 2 * s.w * tall, s.h * tall * 1.6)
      ctx.restore()
    })
  }
  if (frost > 0 && tall > 24) {
    // Snow stays only where the top of a stone is open to the sky.
    const r = rng(id + '/snow'), count = cairn.stones.length
    for (let i = 0; i < count; i++) {
      const s = all[i], roll = r(), lift = .5 + .8 * r(), c = Math.cos(s.turn), n = Math.sin(s.turn)
      if (roll > frost + .25) continue
      const line = [9, 8, 7, 6, 5].map(k => {
        const [a, b] = s.points[k]
        return [s.x + a * c - b * n, s.y + a * n + b * c]
      }).filter(([a, b], k) => k > 0 && k < 4 || r() < .5)
      const open = line.filter(([a, b]) => {
        for (let j = i + 1; j < count; j++) if (Math.abs(all[j].x - a) < all[j].w * .52 && all[j].y < b + .03 && all[j].y + all[j].h > b) return false
        return true
      })
      if (open.length < 2) continue
      const h = Math.max(.8, tall * .009 * lift)
      const at = open.map(([a, b]) => [x + a * tall, base - b * tall])
      ctx.fillStyle = `rgba(${126 + 100 * sun},${172 + 64 * sun},${220 + 26 * sun},.94)`
      ctx.beginPath(); ctx.moveTo(at[0][0], at[0][1] + h * .3)
      at.forEach(([a, b], k) => ctx.lineTo(a, b - h * (k === 0 || k === at.length - 1 ? .25 : 1)))
      for (let k = at.length - 1; k > 0; k--) ctx.lineTo((at[k][0] + at[k - 1][0]) / 2, (at[k][1] + at[k - 1][1]) / 2 + h * (.7 + .8 * ((i + k) % 3) / 2))
      ctx.fill()
    }
  }
}

// Stones the wind has taken lie at the foot, on the sheltered side.
export function drawFallen(ctx, id, cairn, x, base, tall) {
  const r = rng(id + '/fallen')
  cairn.fallen.forEach((_, i) => {
    const s = slots(id)[44 - i % 12], X = x + (.36 + .1 * i + .1 * r()) * tall, Y = base + (.02 + .06 * r()) * tall
    path(ctx, { ...s, turn: r() * 1.2 - .6 }, X, Y, tall, .85)
    ctx.fillStyle = `hsl(219 44% ${11 + 9 * r()}%)`; ctx.fill()
    ctx.strokeStyle = 'rgba(130,172,220,.55)'; ctx.lineWidth = Math.max(.5, tall * .004); ctx.stroke()
  })
}
