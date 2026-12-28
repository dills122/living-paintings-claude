// Everyone who moves. Positions come from active events; gestures from the clock.
import { bedAt, ditchAt, fenceZ, hash, hurdleX, sowPath } from './layout.js'
import { crewZ, wetReach } from './linen.js'
import { roadAt } from './plates.js'
import { blend, clamp, dog, gait, lerp, person, smooth, sow, turn } from './paint.js'

const LOOKS = [
  { top: '#8d3b2c', skirt: '#4b5a5e', apron: '#e9e0c6', hat: '#efe6cd', hatStyle: 'scarf' },
  { top: '#c29a4c', legs: '#4a4a44', hat: '#2b2320', hatStyle: 'cap' },
  { top: '#4f6a70', skirt: '#6d4a35', apron: '#e2d6b4', hat: '#e8ddc0', hatStyle: 'scarf' },
  { top: '#6f6a4d', legs: '#33302b', hat: '#a5402d', hatStyle: 'cap' },
  { top: '#b0643a', skirt: '#39444a', apron: '#ded2b0', hat: '#f0e8d2', hatStyle: 'scarf' },
  { top: '#39474a', legs: '#7a5d3c', hat: '#22201e', hatStyle: 'brim' }
]
const RING = [[4.6, -5], [-4.2, 7], [7.4, 0.6], [1.6, 10.5], [-6, -1.5], [9.4, 6]]
const HERD = { top: '#a8402b', legs: '#5a5346', hat: '#2a211b', hatStyle: 'brim' }

const scoopTool = angle => (c, [x, y], edge) => {
  const len = 1.5, x2 = x + Math.cos(angle) * len, y2 = y - Math.sin(angle) * len
  c.strokeStyle = 'rgba(28,20,14,.85)'; c.lineWidth = 0.05 + edge; c.beginPath(); c.moveTo(x - Math.cos(angle) * 0.5, y + Math.sin(angle) * 0.5); c.lineTo(x2, y2); c.stroke()
  c.strokeStyle = '#c7a468'; c.lineWidth = 0.05; c.stroke()
  c.fillStyle = '#8b6a3e'; c.strokeStyle = 'rgba(28,20,14,.85)'; c.lineWidth = edge
  c.beginPath(); c.ellipse(x2, y2, 0.2, 0.1, -angle, 0, 7); c.fill(); c.stroke()
}
const stick = (c, [x, y]) => { c.strokeStyle = '#2f2419'; c.lineWidth = 0.055; c.beginPath(); c.moveTo(x - 0.1, y + 0.1); c.lineTo(x + 0.55, y - 0.75); c.stroke() }
const run = (t, k, face) => { const g = Math.sin(t * 9 + k * 2.1); return { lean: 0.3, a: [0.75 * g + 0.15, 0.75 * g - 0.35], b: [-0.75 * g + 0.15, -0.75 * g - 0.5], l: [2.2 + 0.25 * g, 2.5], r: [-1.9 + 0.3 * g, -2.4], face, bob: Math.abs(g) * 0.08 } }
const walk = (t, k, face, more = {}) => { const g = Math.sin(t * 4.4 + k * 2.1); return { lean: 0.07, a: [0.42 * g, 0.42 * g - 0.12], b: [-0.42 * g, -0.42 * g - 0.12], l: [-0.35 * g + 0.1, -0.3 * g + 0.35], r: [0.35 * g, 0.35 * g + 0.25], face, bob: Math.abs(g) * 0.03, ...more } }
const scrub = (t, k, face) => { const g = Math.sin(t * 5 + k * 2); return { lean: 1.0, a: [0.75, -1.1], b: [0.35, -1.3], l: [0.75 + 0.3 * g, 0.35 + 0.2 * g], r: [0.45 - 0.3 * g, 0.3], face, bob: -0.16 } }
const within = (h, a, b, soft = 0.12) => smooth(a, a + soft, h) * (1 - smooth(b - soft, b, h))
const wrap = x => ((x % 1) + 1) % 1

// The lane between the sty door and a hurdle, in picture space.
export function lanePoint(v, x, t) {
  const [sx, sy, ss] = v.sty, [tx, ty] = v.at(x, fenceZ(x) - 0.55), side = v.tall ? -1 : 1
  const p = [[sx + side * ss * 0.1, sy], [sx + side * ss * 0.95, sy + 2 * v.u], [sx + side * ss * 1.05, ty + 12 * v.u], [tx, ty]], m = 1 - t
  const at = i => m * m * m * p[0][i] + 3 * m * m * t * p[1][i] + 3 * m * t * t * p[2][i] + t * t * t * p[3][i]
  return { x: at(0), y: at(1), k: lerp((v.tall ? 34 : 50) * v.u, v.px(fenceZ(x)) * v.fig, t), hidden: t > 0.55 && Math.abs(at(0) - sx + side * ss * 0.4) < ss * 0.62 }
}

// Where along her route a whitster first notices the sow, if ever.
function notice(route, x, z) {
  for (let s = 0; s <= 0.95; s += 0.05) { const p = sowPath(route, s); if (Math.hypot(p.x - x, (p.z - z) * 0.55) < 15) return s }
  return null
}

export function cast(v, frame, secs) {
  const { state, active, signals, time } = frame, h = signals.hour, meadow = [], back = [], lane = [], arcs = []
  const one = type => active.find(e => e.type === type)
  const chase = one('escape'), lead = one('lead'), prowl = one('prowl'), mend = one('mend'), watch = one('watch')
  const folk = smooth(5.5, 6.1, h) * (1 - smooth(19.8, 20.5, h))
  const shadow = (c, x, y, k, w = 0.46) => { c.fillStyle = 'rgba(24,26,12,.34)'; c.beginPath(); c.ellipse(x + k * 0.2, y, k * w, k * w * 0.28, 0, 0, 7); c.fill() }
  const put = (x, z, draw, alpha = 1) => {
    if (alpha < 0.02) return
    const [px, py] = v.at(x, z)
    ;(z < fenceZ(x) ? back : meadow).push({ y: py, draw: c => draw(c, px, py, v.px(z) * v.fig), alpha })
  }
  const man = (x, z, look, pose, size = 1, alpha = 1) => put(x, z, (c, px, py, k) => { shadow(c, px, py, k); person(c, px, py, k * size, look, pose) }, alpha)
  const inLane = (p, draw, alpha = 1) => alpha > 0.02 && (p.hidden ? back : lane).push({ y: p.y, alpha, draw: c => draw(c, p.x, p.y, p.k) })
  const laneMan = (p, look, pose, size = 1, alpha = 1) => inLane(p, (c, x, y, k) => { shadow(c, x, y, k); person(c, x, y, k * size, look, pose) }, alpha)

  // Wall seconds since an event began, for gestures that take a person's time.
  const since = e => (time - e.start) / 12000
  // Alarm rises as she bolts and settles once she is cornered.
  const alert = delay => chase ? smooth(delay, delay + 0.6, since(chase)) : lead ? 1 - smooth(delay + 0.5, delay + 1.7, since(lead)) : 0
  const sowX = chase ? sowPath(chase.data, chase.progress * 0.95).x : lead ? sowPath(lead.data, 0.95).x : 0

  // --- The sow, her herder and the dog -------------------------------------
  // Places along the lane: 0 is at rest by the sty, 1 is at the hurdle.
  const bed0 = { x: v.sty[0] + v.sty[2] * (v.tall ? 0.62 : 0.5), y: v.sty[1] - (v.tall ? 3 : 7) * v.u, k: (v.tall ? 34 : 50) * v.u }
  const sowAt = (hx, out) => { const t = lerp(0.12, 1, out), p = lanePoint(v, hx, t), q = smooth(0.12, 0.34, t); return { ...p, x: lerp(bed0.x, p.x, q), y: lerp(bed0.y, p.y, q), k: lerp(bed0.k, p.k, q) * lerp(1.2, 1.24, out) } }
  const herdAt = (hx, t) => { const by = v.tall ? 0 : 1 - smooth(0.16, 0.3, t), p = lanePoint(v, hx * smooth(0.16, 0.34, t), t); return { ...p, x: p.x + 26 * v.u * by, y: p.y + (4 - 22 * by) * v.u } }
  const dogAt = (hx, t) => { const p = lanePoint(v, hx * smooth(0.3, 0.45, t), t); return { ...p, x: p.x + (v.tall ? 0 : 74 * v.u * (1 - smooth(0.3, 0.5, t))), y: p.y + 12 * v.u } }
  const doze = { lean: 0.12, l: [0.5, 1.7], r: [0.35, 1.2], face: 1, bob: 0.012 * Math.sin(secs * 1.3), tool: stick }
  const drive = face => ({ ...walk(secs, 5, face), l: [1.3 + 0.2 * Math.sin(secs * 3), 1.5], tool: stick })
  const sideOf = hx => hx >= 0 || !v.tall ? 1 : -1
  inLane({ ...bed0, y: bed0.y - 0.5 }, straw)
  let pig = null
  if (chase) {
    const d = chase.data, s = chase.progress * 0.95
    pig = { ...sowPath(d, s), s }
    put(pig.x, pig.z, (c, x, y, k) => {
      sow(c, x, y, k * 1.24, d.dir, secs * 13)
      for (let i = 0; i < 15; i++) {
        const t = (secs * 2.6 + hash(i + 400)) % 1, a = 0.5 + hash(i + 420) * 1.1, q = k * (0.03 + hash(i + 440) * 0.05) * (1 - t * 0.4)
        c.fillStyle = i % 3 ? '#4a3420' : '#6e5236'
        c.beginPath(); c.arc(x - d.dir * k * (0.5 + Math.cos(a) * 1.5 * t), y - k * (Math.sin(a) * 2.6 * t * (1 - t) + 0.05), q, 0, 7); c.fill()
      }
    })
    // Dog and herder are left standing for a moment before they give chase.
    const off = at => 1 - smooth(0, 0.03, s) + smooth(at, at + 0.04, s)
    const q = sowPath(d, Math.max(0, s - 0.17)); put(q.x, Math.max(fenceZ(q.x) + 0.1, q.z - 2.2), (c, x, y, k) => dog(c, x, y, k, d.dir, gait(secs * 15, off(0.15))))
    const m = sowPath(d, Math.max(0, s * 0.62 - 0.12))
    man(m.x - d.dir * 1.2, Math.max(fenceZ(d.x) + 0.2, m.z - 1.6), HERD, blend({ a: [0.12, 0.05], b: [-0.2, -0.1], l: [2.3 + 0.2 * Math.sin(secs * 7), 2.5], r: [-1.7, -2.2], lean: 0.12, face: d.dir, tool: stick }, { ...run(secs, 5, d.dir), tool: stick }, off(0.18)), 1.08)
  } else if (lead) {
    // Cornered, she is driven back along her own mud and through the gap. The
    // herder and the dog follow, so each leaves the meadow in turn.
    const d = lead.data, p = lead.progress, away = -d.dir, f = -sideOf(d.x)
    const along = off => clamp(Math.min(0.95, 0.95 * (1 - (p - 0.045) / 0.695)) + off, 0, 0.98)
    const leaves = off => 0.045 + 0.695 * (1 + off / 0.95), home = (off, end) => 1 - clamp((p - leaves(off)) / (end - leaves(off)))
    const veer = off => turn(away, f, smooth(leaves(off), leaves(off) + 0.015, p))
    if (p < leaves(0)) {
      const a = sowPath(d, along(0)), step = p < 0.02 ? gait(secs * 13, 1 - smooth(0, 0.014, p)) : gait(secs * 5, smooth(0.04, 0.055, p))
      put(a.x, a.z, (c, x, y, k) => sow(c, x, y, k * 1.24, turn(d.dir, away, smooth(0.02, 0.045, p)), step))
    } else inLane(sowAt(d.x, home(0, 0.92)), (c, x, y, k) => settle(c, x, y, k, turn(veer(0), 1, smooth(0.925, 0.945, p)), gait(secs * 5, 1 - smooth(0.905, 0.925, p)), smooth(0.945, 1, p), secs))
    if (p < leaves(0.075)) {
      const m = sowPath(d, lerp(0.95 * 0.62 - 0.12, 0.98, smooth(0, 0.12, p))), n = sowPath(d, along(0.075)), q = smooth(0.06, 0.16, p)
      man(lerp(m.x - d.dir * 1.2, n.x, q), Math.max(fenceZ(d.x) + 0.2, lerp(m.z - 1.6, n.z - 1.2, q)), HERD, blend({ ...run(secs, 5, d.dir), tool: stick }, drive(away), smooth(0.07, 0.1, p)), 1.08)
    } else laneMan(herdAt(d.x, lerp(0.16, 1, home(0.075, 0.96))), HERD, blend(drive(veer(0.075)), doze, smooth(0.95, 0.98, p)), 1.08)
    if (p < leaves(0.13)) {
      const q = smooth(0, 0.08, p), g = sowPath(d, lerp(0.78, along(0.13), q))
      put(g.x, Math.max(fenceZ(g.x) + 0.1, g.z + lerp(-2.2, 1.2, q)), (c, x, y, k) => dog(c, x, y, k, turn(d.dir, away, smooth(0.07, 0.09, p)), secs * 6))
    } else inLane(dogAt(d.x, lerp(0.3, 1, home(0.13, 0.97))), (c, x, y, k) => settleDog(c, x, y, k, veer(0.13), secs * 6, smooth(0.965, 1, p), secs))
  } else {
    const hx = prowl ? hurdleX(prowl.data.hurdle) + 0.8 : 0, p = prowl?.progress ?? 0, gives = prowl?.data.gives, side = sideOf(hx)
    const span = (a, b, c, d) => smooth(a, b, p) * (1 - smooth(c, d, p))
    // She gets up, tries the hurdle, and either stays at it or is fetched home to lie down again.
    const out = !prowl ? 0 : gives ? smooth(0.06, 0.62, p) : p < 0.45 ? smooth(0.03, 0.3, p) : 1 - smooth(0.58, 0.91, p)
    const down = !prowl ? 1 : gives ? 1 - smooth(0, 0.06, p) : p < 0.5 ? 1 - smooth(0, 0.03, p) : smooth(0.94, 1, p)
    const step = gives ? span(0.05, 0.08, 0.58, 0.62) : span(0.025, 0.045, 0.28, 0.3) + span(0.57, 0.59, 0.9, 0.915)
    const face = p < 0.5 || gives ? turn(1, side, smooth(gives ? 0.05 : 0.025, gives ? 0.07 : 0.035, p)) : p < 0.8 ? turn(side, -side, smooth(0.555, 0.575, p)) : turn(-side, 1, smooth(0.915, 0.93, p))
    const a = sowAt(hx, out), shove = smooth(0.96, 1, out) * Math.max(0, Math.sin(secs * 4.2))
    inLane({ ...a, x: a.x + shove * 5 * v.u * side, y: a.y - shove * 3 * v.u }, (c, x, y, k) => settle(c, x, y, k, face, gait(secs * 6, step), down, secs), folk)
    // The herder dozes on his stick until he notices.
    const t = !prowl ? 0.16 : gives ? lerp(0.16, 0.92, smooth(0.7, 1, p)) : lerp(0.16, 0.78, span(0.4, 0.56, 0.62, 0.98))
    const go = !prowl ? 0 : gives ? smooth(0.69, 0.72, p) : span(0.39, 0.41, 0.545, 0.565) + span(0.615, 0.635, 0.965, 1), facing = gives ? side : turn(side, -side, smooth(0.585, 0.61, p))
    laneMan(herdAt(hx, t), HERD, blend({ ...doze, face: p > 0.42 && p < 0.7 ? facing : 1 }, { ...(gives ? run(secs, 5, side) : walk(secs, 5, facing)), tool: stick }, go), 1.08, folk)
    const curl = !prowl ? 1 : gives ? 1 - smooth(0.66, 0.7, p) : p < 0.5 ? 1 - smooth(0.36, 0.4, p) : smooth(0.965, 1, p)
    inLane(dogAt(hx, Math.max(0.3, t * 0.94)), (c, x, y, k) => settleDog(c, x, y, k, facing, gait(secs * 12, go), curl, secs), folk)
  }

  // --- Whitsters on the ditches ---------------------------------------------
  for (const e of active.filter(e => e.type === 'wet')) {
    const { g } = e.data, reach = wetReach(state, e), hold = reach !== e.progress, route = hold ? state.trails.at(-1) : null
    const alpha = smooth(0, 0.012, e.progress) * (1 - smooth(0.988, 1, e.progress))
    for (const k of [0, 1]) {
      const d = ditchAt(g + k), z = crewZ(reach) * (1 + k * 0.05), look = LOOKS[(g * 2 + k * 3 + e.data.r) % 6], x = k ? d.x0 - 0.35 : d.x1 + 0.4, face = k ? -1 : 1
      const s0 = route ? notice(route, x, z) : null
      // How far this one has left off work: at once if she comes near, later if not.
      const idle = !hold ? 0 : s0 !== null && chase ? smooth(0.1 + k * 0.25, 0.7 + k * 0.25, since(chase)) : s0 === null && chase ? 0 : s0 === null && lead ? smooth(k * 0.4, 1.2 + k * 0.4, since(lead)) : 1
      const t = (secs / 2.6 + g * 0.37 + k * 0.46 + 0.86) % 1
      const swing = t < 0.35 ? lerp(-0.75, -0.95, t / 0.35) : t < 0.5 ? lerp(-0.95, 0.75, (t - 0.35) / 0.15) : lerp(0.75, -0.75, smooth(0.6, 1, t))
      const work = { lean: 0.32 - swing * 0.2, a: [0.35, 0.1], b: [-0.3, -0.2], l: [1.35 + swing * 0.55, 1.5 + swing * 0.5], r: [0.9 + swing * 0.4, 1.3 + swing * 0.4], face, tool: scoopTool(lerp(swing, 1.35, s0 === null ? idle : 0)) }
      if (t > 0.42 && t < 0.95 && idle < 1) arcs.push({ x, z, face, t: (t - 0.42) / 0.53, g, k, alpha: alpha * (1 - idle) })
      if (s0 === null) { man(x, z, look, blend(work, { lean: 0.05, l: [0.5, 1.6], r: [-0.4, 0.9], face, tool: scoopTool(1.35) }, idle), 1, alpha); continue }

      const [ox, oz] = RING[(g + k * 3) % 6], ring = s => { const p = sowPath(route, s); return [p.x + ox * route.dir, p.z + oz] }
      const foul = [0, 1, 2, 3].map(i => g * 4 + (k ? 3 - i : i)).find(b => state.beds[b].mud === route.id)
      let to = [x, z]
      if (foul !== undefined) { const bed = bedAt(foul), s = ((bed.x0 + bed.x1) / 2 - route.x) * route.dir / route.reach; to = [bed.x0 - 0.3 + k * 1.7, sowPath(route, clamp(s)).z - 0.6 + k * 1.4] }
      if (idle >= 0.5) { // the scoop lies where it was dropped
        const [lx, ly] = v.at(x, z), w = v.px(z) * 1.4
        meadow.push({ y: ly - 1, alpha, draw: c => { c.strokeStyle = '#6b5130'; c.lineWidth = 1.6 * v.u; c.beginPath(); c.moveTo(lx - w * 0.6, ly); c.lineTo(lx + w * 0.6, ly - 2 * v.u); c.stroke() } })
      }
      const stare = facing => ({ l: [0.4, 1.2], r: [-0.2, 0], face: facing })
      if (pig) {
        const q = smooth(s0, 0.95, pig.s) * 0.88, [tx, tz] = ring(pig.s), nx = lerp(x, tx, q), nz = lerp(z, tz, q)
        man(nx, nz, look, blend(blend(work, stare(face), idle), run(secs, g + k * 3, turn(-1, 1, (pig.x - nx + 0.8) / 1.6)), smooth(s0, s0 + 0.04, pig.s)), 1, alpha)
      } else {
        const [tx, tz] = ring(0.95), q = lead ? smooth(0.08 + k * 0.06, 0.7, lead.progress) : 1, fx = lerp(x, tx, 0.88), fz = lerp(z, tz, 0.88)
        const nx = lerp(fx, to[0], q), nz = lerp(fz, to[1], q), then = Math.sign(to[0] - fx) || 1
        const last = turn(-1, 1, (sowX - fx + 0.8) / 1.6), halt = blend(run(secs, g + k * 3, last), stare(last), lead ? smooth(0.2, 1.3 + k * 0.4, since(lead)) : 1)
        const end = foul !== undefined ? scrub(secs, g + k, k ? -1 : 1) : { l: [0.5, 1.9], r: [-0.45, 1.1], face }
        man(nx, nz, look, blend(blend(halt, walk(secs, g + k, then), smooth(0, 0.02, q)), end, smooth(0.975, 1, q)), 1, alpha)
      }
    }
  }

  // --- Laying, lifting, carrying, mending -----------------------------------
  for (const e of active.filter(e => e.type === 'lay' || e.type === 'roll')) {
    const bed = bedAt(e.data.b), t = clamp(e.progress, 0.02, 0.97), back = e.data.to === 'wash', z = back ? 1 / lerp(1 / bed.z1, 1 / bed.z0, t) : 1 / lerp(1 / bed.z0, 1 / bed.z1, t)
    for (const k of [0, 1]) man(k ? bed.x1 + 0.35 : bed.x0 - 0.35, z + (e.type === 'lay' ? -0.5 : back ? -0.4 : 0.5), LOOKS[(e.data.b + k * 2) % 6], { ...walk(secs * 0.8, k, k ? -1 : 1), lean: 0.85, l: [0.5 + 0.15 * Math.sin(secs * 5 + k), 0.2], r: [0.3, 0.3] }, 1, smooth(0, 0.03, e.progress) * (1 - smooth(0.97, 1, e.progress)))
  }
  for (const e of active.filter(e => e.type === 'carry')) {
    const bed = bedAt(e.data.b), p = e.progress, alpha = smooth(0, 0.03, p) * (1 - smooth(0.96, 1, p))
    for (const k of [0, 1]) {
      const q = clamp(p - k * 0.022); let x, z, face
      if (e.data.to === 'town') [x, z] = q < 0.3 ? [lerp(bed.x0, 4, q / 0.3), lerp(bed.z1, 212, q / 0.3)] : roadAt(lerp(0.625, 0.97, (q - 0.3) / 0.7)), face = 1
      else {
        const front = fenceZ(bed.x0) + 1.9
        ;[x, z] = q < 0.62 ? [lerp(bed.x0, 21.4, q / 0.62), lerp(front, fenceZ(21.4) + 1.6, q / 0.62)] : [lerp(21.4, 24.4, (q - 0.62) / 0.38), lerp(fenceZ(21.4) + 1.6, 49, (q - 0.62) / 0.38)], face = 1
      }
      const load = e.data.to === 'town' ? roll : foulRoll
      man(x, z, LOOKS[(e.data.b + k * 3) % 6], walk(secs, k * 1.5, face, { l: [2.4, 3.4], tool: k ? null : load }), 1, alpha)
    }
  }
  if (mend) {
    const x = hurdleX(mend.data.hurdle), z = fenceZ(x) + 0.75, p = mend.progress, alpha = smooth(0, 0.02, p) * (1 - smooth(0.98, 1, p)), hit = Math.pow(Math.max(0, Math.sin(secs * 4.4)), 3)
    man(x + 0.1, z, LOOKS[1], { lean: 0.25, l: [2.3 - hit * 1.3, 2.6 - hit * 1.1], r: [0.8, 1.2], face: 1, tool: mallet }, 1.05, alpha)
    man(x + 1.7, z + 0.2, LOOKS[4], { ...scrub(secs * 0.6, 1, -1), lean: 0.6, bob: 0 }, 1, alpha)
  }

  // --- The night watch -------------------------------------------------------
  let lantern = null
  if (watch) {
    const minutes = (time - watch.start) / 6e4, u = minutes / 7, leg = Math.floor(u), f = u - leg, fold = n => { const m = n % 8; return 1 + (m <= 4 ? m : 8 - m) }
    const xa = ditchAt(fold(leg)).x1 + 0.35, xb = ditchAt(fold(leg + 1)).x1 + 0.35, up = leg % 2 === 0, near = 31, far = 92
    const q = Math.min(1, f / 0.84), z = 1 / lerp(1 / (up ? near : far), 1 / (up ? far : near), q), x = lerp(leg ? xa : lerp(-30, xa, smooth(0, 0.2, f)), xb, smooth(0.84, 1, f))
    const face = f > 0.84 ? Math.sign(xb - xa) : 1, alpha = smooth(0, 0.004, watch.progress) * (1 - smooth(0.985, 1, watch.progress))
    lantern = { x: x + face * 0.55, z, alpha }
    man(x, z, WATCH, walk(secs * 0.8, 1, face, { l: [1.1, 1.3], tool: lamp }), 1.05, alpha)
    const zd = z * (up ? 1.05 : 0.96); put(x - 0.5 * face, zd, (c, px, py, k) => dog(c, px, py, k * 0.95, face, secs * 5), alpha)
  }

  // --- Neighbours -------------------------------------------------------------
  if (folk > 0.02) {
    const alarm = (k, x) => ({ a: [0.1, 0.05], b: [-0.15, -0.05], l: [2.0 + 0.12 * Math.sin(secs * 3 + k), 1.75], r: [-0.5, 1.2], face: turn(-1, 1, (sowX - x + 1) / 2) })
    const lx = v.tall ? -3.4 : 0, nod = 0.1 * Math.sin(secs * 1.7), gossip = within(h, 7.2, 19.4)
    man(4.6 + lx, 24.3, LOOKS[2], blend({ l: [0.4 + nod, 1.4 + nod * 2], r: [-0.2, 0.1], face: 1 }, alarm(4, 4.6 + lx), alert(0.25)), 1.02, gossip)
    man(6.35 + lx, 24.5, LOOKS[5], blend({ l: [0.3 - nod, 1.2 - nod * 3], r: [-0.3, 0], face: -1 }, { ...run(secs * 0.4, 2, turn(-1, 1, (sowX - 6.35 - lx + 1) / 2)), lean: 0.12 }, alert(0.45)), 1.04, gossip)
    man(7.6 + lx, 24.6, LOOKS[3], blend({ l: [0.2, 0.4 + 2 * Math.max(0, Math.sin(secs * 0.8))], r: [-0.2, 0], face: -1, bob: 0.05 * Math.max(0, Math.sin(secs * 5)) }, alarm(7, 7.6 + lx), alert(0.1)), 0.66, gossip)
    for (let i = 0; i < 6; i++) put(11.2 + i * 0.95 + 0.3 * Math.sin(secs * 0.2 + i), 24.2 + (i % 3) * 0.55, (c, x, y, k) => goose(c, x, y, k, i % 4 ? -1 : 1, secs + i * 1.7, i % 3), folk)
    // Someone passes along the lane every minute or so.
    const trip = Math.floor(secs / 74), t = (secs / 74 - trip) * 1.35, dir = hash(trip + 900) < 0.5 ? 1 : -1, kind = Math.floor(hash(trip + 950) * 3)
    if (t < 1) laneMan({ x: v.w * (dir > 0 ? lerp(-0.08, 1.08, t) : lerp(1.08, -0.08, t)), y: v.at(0, 23.7)[1] + 4 * v.u, k: v.px(23.7) * v.fig, hidden: true }, LOOKS[(trip * 5) % 6], kind === 0 ? walk(secs, trip, dir, { l: [2.4, 3.5], tool: roll }) : blend(walk(secs, trip, dir, kind === 1 ? { l: [0.1, 0.2], tool: basket } : {}), walk(secs, trip, dir, { l: [2.2 + 0.2 * Math.sin(secs * 4), 2.7], r: [-2.0, -2.5] }), alert(0.35)), 1, folk)
    for (const i of [0, 1]) man(-27.2 - i * 0.5, 39.5 + i * 8, LOOKS[i * 4], { lean: 0.6, l: [1.2 + 0.7 * Math.max(0, Math.sin(secs * 3 + i * 2)), 1.0], r: [0.5, 0.7], a: [0.5, -0.9], b: [0.2, -1.1], face: 1 }, 0.95, folk)
    man(-31.5, 63, LOOKS[5], { l: [0.6, 1.5], r: [-0.2, 0], face: -1, tool: stick }, 1, folk)
    man(29.6, 79, LOOKS[1], { lean: 0.4, l: [1.1 + 0.3 * Math.sin(secs * 1.7), 1.3], r: [0.8, 1.2], face: 1, tool: stick }, 1, folk)
    man(35.4, 82, LOOKS[0], { lean: 0.5, l: [0.8 + 0.3 * Math.sin(secs * 1.5 + 1), 1], r: [0.6, 0.9], face: -1 }, 1, folk)
    man(23.6, 50.2, LOOKS[4], blend({ lean: 0.35, l: [0.9 + 0.2 * Math.sin(secs * 1.4), 1.1], r: [0.7, 1.2], face: 1 }, { l: [2.5, 2.8], r: [-2.3, -2.6], face: -1 }, alert(0.6)), 1, folk)
    man(26.2, 47.6, LOOKS[1], { lean: 0.25, l: [1.2, 1.5 + 0.2 * Math.sin(secs * 2)], r: [0.8, 1.4], face: -1, tool: stick }, 1, folk)
    for (let i = 0; i < 5; i++) {
      const dir = i % 2 ? -1 : 1, t = wrap(hash(i + 7) + secs * 0.0035 * dir), [x, z] = roadAt(0.15 + t * 0.6), g = Math.sin(secs * 4 + i)
      man(x, z, LOOKS[(i * 5 + 2) % 6], { a: [0.35 * g, 0.2 * g], b: [-0.35 * g, -0.2 * g], l: [2.4, 3.6], r: [-0.3, 0], face: dir, tool: i % 3 ? null : roll }, 1.1, folk * smooth(0, 0.04, t) * (1 - smooth(0.96, 1, t)))
    }
    const ct = wrap(secs * 0.0021 + 0.02), [cx, cz] = roadAt(0.5 + 0.3 * ct); put(cx, cz, (c, x, y, k) => cart(c, x, y, k * 1.25), folk * smooth(0, 0.05, ct) * (1 - smooth(0.95, 1, ct)))
    // Between rounds the crews eat in the grass and two walk the rows checking pegs.
    const rest = Math.max(within(h, 6.2, 7.45), within(h, 9.85, 11.2), within(h, 13.6, 14.7), within(h, 17.1, 19.7))
    for (let i = 0; i < 4 && rest > 0.02; i++) man(25.7 + (i % 2) * 2, 57 + (i >> 1) * 3, LOOKS[(i + 1) % 6], { l: [1.0 + 0.9 * Math.max(0, Math.sin(secs * 0.9 + i * 1.6)), 1.7], r: [0.4, 1.1], a: [1.3, 1.5], b: [1.1, 1.45], face: i % 2 ? -1 : 1, bob: -0.62 }, 1, rest)
    for (const i of [0, 1, 2]) {
      const t = wrap(secs / 58 + i * 0.37), up = t < 0.5, q = up ? t * 2 : 2 - t * 2, d = ditchAt([3, 1, 5][i]), z = 1 / lerp(1 / 32, 1 / 74, q), stoop = Math.pow(Math.max(0, Math.sin(secs * 0.75 + i * 2)), 6)
      man(d.x1 + 0.4, z, LOOKS[(i * 2 + 4) % 6], { ...walk(secs, i, i % 2 ? 1 : -1, { tool: i ? null : basket }), lean: 0.07 + stoop * 0.75 }, 1, rest)
    }
  }
  for (let i = 0; i < 15; i++) put(-41 + hash(i + 60) * 11 + Math.sin(secs * 0.03 + i) * 0.4, 58 + hash(i + 80) * 17, (c, x, y, k) => sheep(c, x, y, k * 0.95, i % 3 ? 1 : -1, i))
  put(32.5, 82, (c, x, y, k) => rick(c, x, y, k * 2.1)); put(37.6, 88, (c, x, y, k) => rick(c, x, y, k * 1.7)); put(25.0, 47.8, (c, x, y, k) => tub(c, x, y, k))

  for (const list of [meadow, back, lane]) list.sort((a, b) => a.y - b.y)
  return { meadow, back, lane, arcs, lantern, folk, pig }
}

export function paintCast(c, v, list, arcs = []) {
  for (const p of list) {
    c.save(); c.globalAlpha = p.alpha
    p.draw(c); c.restore()
  }
  for (const a of arcs) water(c, v, a)
}

const WATCH = { top: '#8a7142', legs: '#4b5358', hat: '#2b2520', hatStyle: 'brim' }
const lamp = (c, [x, y]) => { c.strokeStyle = '#1b140e'; c.lineWidth = 0.03; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 0.1); c.stroke(); c.fillStyle = '#ffe6a0'; c.fillRect(x - 0.08, y + 0.1, 0.16, 0.22); c.strokeRect(x - 0.08, y + 0.1, 0.16, 0.22) }
const mallet = (c, [x, y]) => { c.strokeStyle = '#5b4226'; c.lineWidth = 0.05; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 0.32, y - 0.12); c.stroke(); c.fillStyle = '#7a5a34'; c.strokeStyle = 'rgba(28,20,14,.85)'; c.lineWidth = 0.03; c.fillRect(x + 0.26, y - 0.27, 0.17, 0.3); c.strokeRect(x + 0.26, y - 0.27, 0.17, 0.3) }
const basket = (c, [x, y]) => { c.fillStyle = '#a8844c'; c.strokeStyle = 'rgba(28,20,14,.8)'; c.lineWidth = 0.03; c.beginPath(); c.moveTo(x - 0.2, y + 0.08); c.lineTo(x + 0.2, y + 0.08); c.lineTo(x + 0.14, y + 0.32); c.lineTo(x - 0.14, y + 0.32); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.arc(x, y + 0.08, 0.15, Math.PI, 0); c.stroke() }
const foulRoll = (c, [x, y]) => { roll(c, [x, y]); c.fillStyle = '#54402a'; for (const [a, b, q] of [[-0.42, -0.06, 0.08], [-0.2, -0.12, 0.07], [0.05, -0.03, 0.09], [0.22, -0.1, 0.05]]) { c.beginPath(); c.ellipse(x + a, y + b, q, q * 0.7, 0, 0, 7); c.fill() } }

// She lowers herself: legs fold, then the standing shape gives way to the sleeping one.
function settle(c, x, y, k, face, step, down, secs) {
  if (down < 1) {
    const fold = smooth(0, 0.7, down)
    c.save(); c.globalAlpha *= 1 - smooth(0.7, 1, down); c.translate(x, y); c.scale(1, lerp(1, 0.7, fold)); sow(c, 0, 0, k, face, step, 1 - fold); c.restore()
  }
  if (down > 0.3) { c.save(); c.globalAlpha *= smooth(0.3, 0.72, down); sowAsleep(c, x, y, k, secs); c.restore() }
}
function settleDog(c, x, y, k, face, step, down, secs) {
  if (down < 0.9) { c.save(); c.globalAlpha *= 1 - smooth(0.4, 0.9, down); c.translate(x, y); c.scale(1, lerp(1, 0.6, down)); dog(c, 0, 0, k, face, step); c.restore() }
  if (down > 0.2) { c.save(); c.globalAlpha *= smooth(0.2, 0.7, down); dogAsleep(c, x, y, k, secs); c.restore() }
}
function straw(c, x, y, size) {
  const k = size * 1.2
  c.lineCap = 'round'
  for (let i = 0; i < 46; i++) {
    const a = (hash(i + 500) - 0.5) * 2.7 * k, q = (hash(i + 560) - 0.5) * 0.34 * k, l = (0.1 + hash(i + 620) * 0.22) * k
    c.strokeStyle = i % 3 ? 'rgba(204,170,92,.85)' : 'rgba(120,90,42,.8)'; c.lineWidth = 0.035 * k; c.beginPath(); c.moveTo(x + a, y + q); c.lineTo(x + a + l, y + q - l * (hash(i + 680) - 0.4)); c.stroke()
  }
}
function sowAsleep(c, x, y, k, secs) {
  const b = 1 + 0.025 * Math.sin(secs * 1.5)
  c.save(); c.translate(x, y); c.scale(k, k * b); c.lineJoin = 'round'
  c.fillStyle = '#5a3f2d'; c.strokeStyle = '#1b120d'; c.lineWidth = 0.04
  c.beginPath(); c.moveTo(-0.85, 0); c.bezierCurveTo(-0.95, -0.55, -0.1, -0.78, 0.45, -0.45); c.quadraticCurveTo(0.8, -0.42, 1.1, -0.12); c.quadraticCurveTo(1.12, 0.02, 0.9, 0.02); c.closePath(); c.fill(); c.stroke()
  c.fillStyle = '#80593e'; c.beginPath(); c.ellipse(-0.15, -0.43, 0.48, 0.1, 0.05, 0, 7); c.fill()
  c.fillStyle = '#291a12'; c.beginPath(); c.moveTo(0.5, -0.42); c.lineTo(0.72 + 0.03 * Math.sin(secs * 2.3), -0.2); c.lineTo(0.44, -0.24); c.closePath(); c.fill()
  c.fillStyle = '#b07a62'; c.beginPath(); c.ellipse(1.08, -0.07, 0.05, 0.08, 0, 0, 7); c.fill(); c.stroke()
  c.beginPath(); c.moveTo(0.78, -0.21); c.lineTo(0.86, -0.18); c.stroke()
  c.restore()
}
function dogAsleep(c, x, y, k, secs) {
  const breath = 0.02 * Math.sin(secs * 1.9), coat = '#b98247', dark = '#7e5427', ink = 'rgba(36,25,17,.8)'
  c.save(); c.translate(x, y); c.scale(k * 1.08, k * 1.08); c.lineJoin = c.lineCap = 'round'
  const limb = (w, col, draw) => { for (const [q, z] of [[w + 0.055, ink], [w, col]]) { c.strokeStyle = z; c.lineWidth = q; c.beginPath(); draw(); c.stroke() } }
  limb(0.06, coat, () => { c.moveTo(-0.44, -0.12); c.quadraticCurveTo(-0.72, -0.02, -0.5, 0.05); c.lineTo(-0.3, 0.05) })
  limb(0.09, dark, () => { c.moveTo(0.18, -0.1); c.lineTo(0.72, -0.03) })
  c.fillStyle = coat; c.strokeStyle = ink; c.lineWidth = 0.03
  c.beginPath(); c.moveTo(-0.5, 0.02); c.bezierCurveTo(-0.62, -0.42 - breath, -0.22, -0.48 - breath, -0.02, -0.38 - breath); c.quadraticCurveTo(0.24, -0.4 - breath, 0.36, -0.2); c.quadraticCurveTo(0.36, 0.02, 0.2, 0.03); c.closePath(); c.fill(); c.stroke()
  c.strokeStyle = 'rgba(70,42,18,.55)'; c.beginPath(); c.moveTo(-0.12, 0.0); c.quadraticCurveTo(0, -0.22, -0.24, -0.28); c.stroke()
  limb(0.1, coat, () => { c.moveTo(0.22, -0.04); c.lineTo(0.8, 0.02) })
  c.strokeStyle = ink; c.beginPath(); c.moveTo(0.28, -0.3); c.quadraticCurveTo(0.44, -0.4, 0.58, -0.28); c.lineTo(0.84, -0.17); c.quadraticCurveTo(0.9, -0.08, 0.82, -0.04); c.lineTo(0.46, -0.04); c.quadraticCurveTo(0.28, -0.08, 0.28, -0.3); c.closePath(); c.fill(); c.stroke()
  c.fillStyle = dark; c.beginPath(); c.moveTo(0.34, -0.33); c.quadraticCurveTo(0.24, -0.16, 0.36, -0.03); c.quadraticCurveTo(0.5, -0.1, 0.46, -0.3); c.closePath(); c.fill(); c.stroke()
  c.fillStyle = '#20150e'; c.beginPath(); c.arc(0.86, -0.13, 0.035, 0, 7); c.fill()
  c.lineWidth = 0.025; c.beginPath(); c.moveTo(0.56, -0.2); c.lineTo(0.64, -0.18); c.stroke()
  c.restore()
}

function water(c, v, { x, z, face, t, g, k, alpha }) {
  const { u } = v, reach = 3.5
  c.save(); c.globalAlpha = alpha
  if (t > 0.55) {
    const [sx, sy] = v.at(x + face * 4.6, z), q = v.px(z) * (0.5 + t * 1.3)
    c.fillStyle = `rgba(70,86,84,${0.42 * (1 - t)})`; c.beginPath(); c.ellipse(sx, sy, q, q * 0.3, 0, 0, 7); c.fill()
  }
  c.lineCap = 'round'
  for (let i = 0; i < 46; i++) {
    const h = hash(i * 7 + g * 100 + k * 31), h2 = hash(i * 13 + 5 + g * 17), q = clamp(t * 1.5 - h * 0.5)
    if (q <= 0 || q >= 1) continue
    const px = x + face * (1.4 + reach * q * (0.75 + h2 * 0.4)), up = 1.9 + 3.3 * q * (1 - q) * 1.5 - 1.9 * q * q
    const [a, b] = v.at(px, z + (h2 - 0.5) * 1.6, Math.max(0, up) * v.fig * 0.8)
    const s = clamp(v.px(z) * 0.09, 1.2, 3 * u)
    c.strokeStyle = h > 0.35 ? 'rgba(250,250,238,.95)' : 'rgba(150,184,182,.9)'; c.lineWidth = s
    c.beginPath(); c.moveTo(a, b); c.lineTo(a - face * s * 1.8, b - s * 1.4 * (1 - 2 * q)); c.stroke()
  }
  c.restore()
}
function goose(c, x, y, k, face, t, kind) {
  c.save(); c.translate(x, y); c.scale(k * face * 0.8, k * 0.8); c.lineCap = 'round'
  const dip = Math.max(0, Math.sin(t * 0.7)) * 0.3
  c.fillStyle = 'rgba(20,16,8,.35)'; c.beginPath(); c.ellipse(0.05, 0, 0.36, 0.08, 0, 0, 7); c.fill()
  c.strokeStyle = '#c47a35'; c.lineWidth = 0.045; for (const a of [-0.05, 0.08]) { c.beginPath(); c.moveTo(a, -0.2); c.lineTo(a + 0.02, 0); c.stroke() }
  const col = kind ? '#efe9d6' : '#a39a86'
  for (const [w, q] of [[0.15, 'rgba(30,22,16,.8)'], [0.1, col]]) { c.strokeStyle = q; c.lineWidth = w; c.beginPath(); c.moveTo(0.25, -0.4); c.quadraticCurveTo(0.42, -0.55 + dip, 0.4 + dip * 0.4, -0.82 + dip * 2); c.stroke() }
  c.fillStyle = col; c.strokeStyle = 'rgba(30,22,16,.8)'; c.lineWidth = 0.03
  c.beginPath(); c.moveTo(-0.46, -0.44); c.quadraticCurveTo(0, -0.62, 0.32, -0.42); c.quadraticCurveTo(0.24, -0.14, -0.08, -0.16); c.quadraticCurveTo(-0.32, -0.2, -0.46, -0.44); c.fill(); c.stroke()
  c.strokeStyle = 'rgba(110,98,76,.6)'; c.beginPath(); c.moveTo(-0.3, -0.38); c.quadraticCurveTo(-0.05, -0.26, 0.16, -0.38); c.stroke()
  c.strokeStyle = '#cf7f33'; c.lineWidth = 0.06; c.beginPath(); c.moveTo(0.44 + dip * 0.4, -0.83 + dip * 2); c.lineTo(0.56 + dip * 0.4, -0.79 + dip * 2.1); c.stroke()
  c.restore()
}
function sheep(c, x, y, k, face, seed) {
  c.strokeStyle = '#2c241c'; c.lineWidth = Math.max(0.6, k * 0.06)
  for (const a of [-0.28, -0.14, 0.2, 0.32]) { c.beginPath(); c.moveTo(x + a * k, y - k * 0.3); c.lineTo(x + a * k, y); c.stroke() }
  c.fillStyle = seed % 7 ? '#ddd3b8' : '#5b4c3c'; c.beginPath(); c.ellipse(x, y - k * 0.5, k * 0.46, k * 0.27, 0, 0, 7); c.fill(); c.lineWidth = Math.max(0.5, k * 0.03); c.stroke()
  c.fillStyle = '#4a3c2f'; c.beginPath(); c.ellipse(x + face * k * 0.5, y - k * 0.5, k * 0.15, k * 0.1, face * 0.6, 0, 7); c.fill()
}
function rick(c, x, y, k) {
  c.fillStyle = '#b99a4c'; c.strokeStyle = 'rgba(40,28,14,.7)'; c.lineWidth = Math.max(0.8, k * 0.02)
  c.beginPath(); c.moveTo(x - k * 0.75, y); c.quadraticCurveTo(x - k * 0.85, y - k * 0.75, x, y - k * 1.35); c.quadraticCurveTo(x + k * 0.85, y - k * 0.75, x + k * 0.75, y); c.closePath(); c.fill(); c.stroke()
  for (let i = 0; i < 40; i++) { const a = hash(i + 200) * 2 - 1, b = hash(i + 260); c.strokeStyle = i % 2 ? 'rgba(236,208,126,.6)' : 'rgba(92,68,26,.4)'; c.beginPath(); c.moveTo(x + a * k * 0.6 * (1 - b * 0.7), y - b * k * 1.15); c.lineTo(x + a * k * 0.7 * (1 - b * 0.7), y - b * k * 1.15 + k * 0.17); c.stroke() }
}
const roll = (c, [x, y]) => { c.fillStyle = '#f4efdc'; c.strokeStyle = 'rgba(28,20,14,.8)'; c.lineWidth = 0.05; c.beginPath(); c.ellipse(x - 0.15, y - 0.05, 0.55, 0.16, -0.12, 0, 7); c.fill(); c.stroke() }
function tub(c, x, y, k) {
  c.fillStyle = '#6b4c2e'; c.strokeStyle = 'rgba(28,20,14,.85)'; c.lineWidth = Math.max(0.8, k * 0.04)
  c.beginPath(); c.moveTo(x - k * 0.62, y - k * 0.75); c.lineTo(x - k * 0.52, y); c.lineTo(x + k * 0.52, y); c.lineTo(x + k * 0.62, y - k * 0.75); c.closePath(); c.fill(); c.stroke()
  c.fillStyle = '#e9e2ca'; c.beginPath(); c.ellipse(x, y - k * 0.75, k * 0.62, k * 0.17, 0, 0, 7); c.fill(); c.stroke()
}
function cart(c, x, y, k) {
  c.strokeStyle = 'rgba(28,20,14,.9)'; c.lineWidth = Math.max(0.8, k * 0.06)
  c.fillStyle = '#f3eedb'; for (const [a, b] of [[-0.6, -1.15], [0, -1.18], [0.6, -1.15], [-0.3, -1.45], [0.3, -1.45]]) { c.beginPath(); c.arc(x + a * k, y + b * k, 0.29 * k, 0, 7); c.fill(); c.stroke() }
  c.fillStyle = '#7b5a35'; c.fillRect(x - k, y - k * 0.95, k * 2, k * 0.3); c.strokeRect(x - k, y - k * 0.95, k * 2, k * 0.3)
  for (const a of [-0.55, 0.6]) { c.beginPath(); c.arc(x + a * k, y - k * 0.4, k * 0.4, 0, 7); c.stroke() }
  c.fillStyle = '#5a3c28'; c.beginPath(); c.ellipse(x - k * 1.9, y - k * 0.95, k * 0.62, k * 0.3, 0, 0, 7); c.fill()
  c.beginPath(); c.moveTo(x - k * 2.3, y - k * 1.1); c.lineTo(x - k * 2.75, y - k * 1.55); c.lineTo(x - k * 2.9, y - k * 1.3); c.lineTo(x - k * 2.4, y - k * 0.8); c.fill()
  for (const a of [-2.3, -2.1, -1.6, -1.45]) { c.beginPath(); c.moveTo(x + a * k, y - k * 0.8); c.lineTo(x + a * k, y); c.stroke() }
}

let puff
export function smoke(c, v, [x, y], k, secs, wind, amount) {
  if (amount < 0.02) return
  if (!puff) {
    puff = document.createElement('canvas'); puff.width = puff.height = 64
    const q = puff.getContext('2d'), g = q.createRadialGradient(32, 32, 2, 32, 32, 32)
    g.addColorStop(0, 'rgba(246,242,226,.75)'); g.addColorStop(0.5, 'rgba(240,236,218,.34)'); g.addColorStop(1, 'rgba(240,236,218,0)')
    q.fillStyle = g; q.fillRect(0, 0, 64, 64)
  }
  c.save()
  for (let i = 0; i < 34; i++) {
    const t = (i / 34 + secs * 0.03) % 1, size = k * (1 + t * 5.4) * (0.7 + amount * 0.45)
    c.globalAlpha = Math.min(0.85, amount) * smooth(0, 0.05, t) * (1 - smooth(0.25, 1, t))
    const px = x - (0.55 + wind * 0.8) * Math.pow(t, 0.85) * k * 11 + Math.sin(i * 2.3 + secs * 0.4) * k * 0.5 * t, py = y - Math.pow(t, 0.7) * k * 5.6 + Math.cos(i * 1.7) * k * 0.4 * t
    c.drawImage(puff, px - size / 2, py - size * 0.4, size, size * 0.8)
  }
  c.restore()
}

// Her track across the lane, from the open sty to the gap.
export function laneTrack(c, v, { state, time }) {
  const run = state.trails.at(-1)
  if (!run) return
  const a = 0.8 * (1 - smooth(1, 4, (time - run.at) / 864e5)), { u } = v
  if (a <= 0) return
  c.fillStyle = `rgba(30,20,11,${a})`
  for (let i = 0; i < 46; i++) {
    const t = i / 45, p = lanePoint(v, run.x, t), q = lerp(4.6, 3, t) * u * (v.tall ? 0.8 : 1), y = p.y + (hash(i + 70) - 0.5) * 11 * u
    c.beginPath(); c.ellipse(p.x + (hash(i + 9) - 0.5) * 9 * u, y, q * 1.2, q * 0.7, 0, 0, 7); c.fill()
  }
}

export function crows(c, v, secs) {
  const { w, hy, u } = v
  c.strokeStyle = '#211c18'; c.lineCap = 'round'
  for (let i = 0; i < 3; i++) {
    const x = w * (v.tall ? 0.42 : 0.33) + Math.sin(secs * 0.09 + i * 2) * 90 * u * (v.tall ? 0.5 : 1) + i * 46 * u, y = hy * (0.3 + 0.12 * i) + Math.cos(secs * 0.13 + i) * 12 * u, f = Math.sin(secs * 5 + i * 2) * 5 * u, s = (9 - i * 1.4) * u * (v.tall ? 0.75 : 1)
    c.lineWidth = s * 0.28; c.beginPath(); c.moveTo(x - s, y - f - 2 * u); c.quadraticCurveTo(x - s * 0.4, y - 3 * u, x, y); c.quadraticCurveTo(x + s * 0.4, y - 3 * u, x + s, y - f - 2 * u); c.stroke()
    c.lineWidth = s * 0.33; c.beginPath(); c.moveTo(x - s * 0.33, y); c.lineTo(x + s * 0.44, y + u); c.stroke()
  }
}

// Cloud shadows cross the meadow and dim cloth, grass and people alike.
let shade
export function cloudShadows(c, v, secs, alpha = 1) {
  if (!shade) {
    shade = document.createElement('canvas'); shade.width = 128; shade.height = 64
    const q = shade.getContext('2d')
    for (const [x, y, r] of [[44, 34, 30], [70, 30, 28], [92, 36, 24], [28, 38, 20]]) {
      const g = q.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, 'rgba(62,76,72,.52)'); g.addColorStop(0.55, 'rgba(62,76,72,.31)'); g.addColorStop(1, 'rgba(62,76,72,0)')
      q.fillStyle = g; q.fillRect(0, 0, 128, 64)
    }
  }
  const top = v.hy + 24 * v.u
  c.save(); c.beginPath(); c.rect(0, top, v.w, v.h - top); c.clip(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = alpha
  for (let i = 0; i < 4; i++) {
    const t = (((i * 0.27 + 0.13 + secs * 0.0022) % 1) + 1) % 1, x = lerp(-105, 105, t), z = [62, 104, 96, 130][i], [px, py] = v.at(x, z), k = v.px(z) * (30 + i * 5)
    c.drawImage(shade, px - k, py - k * 0.21, k * 2, k * 0.42)
  }
  c.restore()
}
