// A raven keeps the pass company between travelers. Where it sits follows from the time alone,
// so it needs no memory and never touches the world's history.
import { slots } from './cairn.js'
import { smooth } from './route.js'
import { rng } from './noise.js'

const MINUTE = 60000, STAY = 30 * MINUTE, FLIGHT = 9 * MINUTE   // half a real minute, nine seconds in the air
const LONG = 0.33                                              // metres, beak to tail
const mix = (a, b, t) => a + (b - a) * t

// The highest stone of a marker, in marker heights from its foot.
function crown(c) {
  let best = { x: 0, y: 0 }
  slots(c.id).slice(0, c.stones.length).forEach(s => { if (s.y + s.h * .92 > best.y) best = { x: s.x, y: s.y + s.h * .92 } })
  return best
}

export function ravenAt(time, marks, L, full) {
  const choose = n => {
    const r = rng('raven/' + n)(), rest = marks.filter(p => p.c.id !== 0 && p.tall > 34)
    return r < .5 || !rest.length ? marks.find(p => p.c.id === 0) : rest[Math.floor((r - .5) * 2 * rest.length)]
  }
  const seat = p => {
    const top = crown(p.c), m = L.metre(p.z)
    return { z: p.z, m, x: p.x + top.x * p.tall, ground: p.y, high: (top.y - .02) * p.tall / m, mark: p }
  }
  if (!full) return { ...seat(marks.find(p => p.c.id === 0)), air: 0, face: 1, since: 1e9, up: 0 }
  const n = Math.floor(time / STAY), into = time - n * STAY, from = seat(choose(n - 1)), to = seat(choose(n))
  if (into >= FLIGHT) return { ...to, air: 0, face: rng('face/' + n)() < .5 ? -1 : 1, since: (into - FLIGHT) / MINUTE, up: 0 }
  const t = into / FLIGHT, e = smooth(0, 1, t), z = Math.exp(mix(Math.log(from.z), Math.log(to.z), e)), m = L.metre(z)
  const same = from.mark === to.mark, mid = L.W * .5, sway = Math.sin(Math.PI * t), turn = Math.sin(2 * Math.PI * t)
  const across = mix((from.x - mid) / from.m, (to.x - mid) / to.m, e) + (same ? 2.2 * turn : 1.1 * sway * (n % 2 ? 1 : -1))
  const next = same ? Math.cos(2 * Math.PI * t) : to.x - from.x
  return {
    z, m, x: mid + across * m, ground: L.ground(z), high: mix(from.high, to.high, e) + sway * (same ? 1.1 : 1.5),
    air: Math.min(1, t * 9, (1 - t) * 9), face: next < 0 ? -1 : 1, since: into / MINUTE, left: from, up: Math.cos(Math.PI * t)
  }
}

export function drawRaven(ctx, bird, time, sun) {
  const size = LONG * bird.m, x = bird.x, y = bird.ground - bird.high * bird.m
  if (bird.air > 0) {
    ctx.fillStyle = `rgba(${Math.round(mix(6, 60, sun))},${Math.round(mix(20, 96, sun))},${Math.round(mix(60, 146, sun))},${.24 * bird.air})`
    ctx.beginPath(); ctx.ellipse(x + size * .2, bird.ground, size * .75, size * .09, 0, 0, 7); ctx.fill()
  }
  ctx.save(); ctx.translate(x, y); ctx.scale(size * bird.face, size)
  ctx.fillStyle = ctx.strokeStyle = '#060a16'; ctx.lineCap = 'round'
  const fold = 1 - bird.air, nod = fold * .05 * Math.max(0, Math.sin(time / 9000) * Math.sin(time / 41000))
  ctx.rotate(-.42 * fold - .22 * bird.air * bird.up)
  ctx.translate(0, -.20 * fold)
  ctx.scale(1, 1 - .26 * bird.air)
  ctx.beginPath() // tail, back, head, beak, breast
  ctx.moveTo(-.52, .13); ctx.lineTo(-.50, .02); ctx.quadraticCurveTo(-.22, -.13, .08, -.15)
  ctx.quadraticCurveTo(.16, -.27 + nod, .28, -.25 + nod); ctx.quadraticCurveTo(.36, -.24 + nod, .38, -.18 + nod)
  ctx.lineTo(.55, -.10 + nod * 1.6); ctx.lineTo(.37, -.09 + nod); ctx.quadraticCurveTo(.30, .07, .08, .13); ctx.quadraticCurveTo(-.14, .18, -.30, .08)
  ctx.closePath(); ctx.fill()
  if (fold > .5) {
    ctx.lineWidth = .035
    ctx.beginPath(); ctx.moveTo(-.02, .12); ctx.lineTo(.02, .29); ctx.moveTo(.08, .11); ctx.lineTo(.13, .25); ctx.stroke()
    ctx.strokeStyle = `rgba(104,146,204,${.35 + .2 * sun})`; ctx.lineWidth = .016
    ctx.beginPath(); ctx.moveTo(-.42, .02); ctx.quadraticCurveTo(-.16, -.08, .08, -.11); ctx.stroke()
  } else {
    // Broad wings with split tips. They beat hard on the climb and rest on the way down.
    const beat = mix(.34, Math.sin(time / 5200), .35 + .65 * smooth(-.7, .2, bird.up))
    for (const far of [1, 0]) {
      const root = far ? .10 : 0, rise = beat * (far ? .92 : 1), tip = [-.20 + root + .16 * Math.abs(beat), -.98 * rise - .04]
      const wrist = [.30 + root, -.52 * rise - .12]
      ctx.fillStyle = far ? '#0e1830' : '#060a16'
      ctx.beginPath(); ctx.moveTo(.20, -.12); ctx.quadraticCurveTo(wrist[0], wrist[1], tip[0] + .10, tip[1])
      for (let f = 1; f <= 4; f++) {
        const k = f / 4, x = mix(tip[0], -.30, k * .55), y = mix(tip[1], 0, k * .52)
        ctx.lineTo(x - .09, y + .02 * rise); ctx.lineTo(x + .02, y + .085 * rise)
      }
      ctx.quadraticCurveTo(-.27, -.20 * rise, -.26, .03); ctx.closePath(); ctx.fill()
    }
  }
  ctx.restore()
}

// Landing or leaving shakes loose snow from the stone, and the wind carries it off.
export function drawShaken(ctx, bird, wind, sun) {
  const at = bird.air > 0 || bird.left ? bird.left : bird
  if (!at || bird.since > 6) return
  const r = rng('shaken'), t = bird.since, top = at.ground - at.high * at.m
  ctx.fillStyle = `rgba(${Math.round(mix(170, 255, sun))},${Math.round(mix(206, 255, sun))},${Math.round(mix(238, 255, sun))},1)`
  for (let i = 0; i < 70; i++) {
    const late = r() * .8, u = t - late, vx = (r() - .4) * .16 + .16 * wind, size = Math.max(.5, (.0025 + .0055 * r() ** 2) * at.m), drop = .05 + .06 * r(), x0 = (r() - .5) * .30
    if (u < 0) continue
    ctx.globalAlpha = Math.max(0, .9 - u / 4.2) * (.4 + .6 * ((i * 7) % 10) / 10)
    ctx.beginPath(); ctx.arc(at.x + (x0 + vx * u) * at.m, Math.min(at.ground, top + (.02 + drop * u * u * .5) * at.m), size * (1 + .12 * u), 0, 7); ctx.fill()
  }
  ctx.globalAlpha = 1
}
