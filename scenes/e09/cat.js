// The cat of the bleaching ground. She sleeps on the whitest dry web there is and moves over just before it is wetted.
// Her day is settled at dawn from the same rounds the whitsters keep. It reads the meadow and changes nothing in it.
import { HURDLES, bedAt, ditchAt, fenceZ, hash, hurdleX } from './layout.js'
import { clamp, lerp, rng, smooth } from './paint.js'

const MINUTE = 60000, SEC = 12000 // her gestures take wall seconds, like everybody's here
const PACE = 1.1 // metres a second, at the size figures have in this picture
export const TOP_SPEED = 5 / SEC // her spring up the fence, in metres a millisecond
const { sin, cos, hypot, atan2, abs, sign, floor, PI } = Math
const spin = (a, b, t) => a + (((b - a) % (2 * PI) + 3 * PI) % (2 * PI) - PI) * t

// --- Where she goes -----------------------------------------------------------
const middle = b => { const q = bedAt(b); return (q.x0 + q.x1) / 2 }
// f is the way she faces: 0 looks away from us into the picture, a quarter turn looks right. Each place has one that shows her well.
const facing = (x, z, f) => f + atan2(x, z)
const onWeb = (b, at) => { const q = bedAt(b), h = hash(at / MINUTE + b), x = q.x0 + 0.5 + 0.18 * h, z = q.z0 + 1.5 + 1.5 * hash(b + 510); return { b, x, z, at, f: facing(x, z, h < 0.5 ? 1.75 : -1.75) } }
const onFence = (i, at) => { const x = hurdleX(i) + 0.585, z = fenceZ(x); return { h: i, x, z, at, f: facing(x, z, hash(at / MINUTE + i) < 0.5 ? 0.55 : -2.2) } }

// The whitest clean web that passes the test, and the nearest of those. She likes the middle of the meadow best, if the cloth there is pale enough.
function whitest(beds, from, test) {
  for (const ok of [b => b >= 10 && b < 16 && beds[b].n >= 13 && test(b), b => b >= 4 && b < 20 && test(b), test]) {
    const [best] = beds.map((bed, b) => ({ ...bed, b })).filter(bed => bed.web && bed.mud === null && ok(bed.b))
      .sort((p, q) => q.n - p.n || abs(middle(p.b) - from) - abs(middle(q.b) - from))
    if (best) return best.b
  }
  return null
}

// One day of hers, as a list of places and when she sets out for each. wets: who is wetted from when to when.
// run: the sow's route and when she breaks out, on a day she gets loose. The cat is well out of her way by then.
export function catDay({ time, state, wets, run }) {
  const span = run && [run.x, run.x + run.dir * run.reach].sort((a, b) => a - b), calm = x => !run || x < span[0] - 2.5 || x > span[1] + 2.5
  const shaky = state.fence.map((h, i) => ({ i, set: h.set })).sort((a, b) => a.set - b.set).slice(0, 8).map(h => h.i)
  const day = state.cat.slice(-2), here = () => day.at(-1)
  const lie = (odd, at) => { const b = whitest(state.beds, here()?.x ?? 0, b => (b >> 2) % 2 === odd && calm(middle(b))); if (b !== null) day.push(onWeb(b, at)) }
  // The family in the lane stands in front of hurdles 19 to 22.
  const perch = at => {
    const from = here().x, free = Array.from({ length: HURDLES }, (_, i) => i).filter(i => i > 3 && i < HURDLES - 5 && !(i > 18 && i < 23) && !shaky.includes(i) && !state.fence[i].down)
    const near = free.filter(i => calm(hurdleX(i))).sort((a, b) => abs(hurdleX(a) - from) - abs(hurdleX(b) - from))
    day.push(onFence(near[0] ?? free[0], at))
  }
  if (!day.length) lie(1, time - 600 * MINUTE)
  for (const r of [0, 1, 2]) {
    const due = () => wets.find(w => w.r === r && w.g === here().b >> 2).from - 4 * MINUTE
    if ((here().b >> 2) % 2 === 0) lie(1, due())
    perch(calm(here().x) ? due() : Math.min(due(), run.from - 6 * MINUTE))
    if (r < 2) lie(0, wets.find(w => w.r === r && w.g === 0).from + (r ? 143 : 146) * MINUTE)
  }
  return day
}
// After the last round she takes the best of what the evening leaves, once it has dried, and stays there until morning.
export function catNight({ time, state, lifted }) {
  const from = state.cat.at(-1).x, b = whitest(state.beds, from, b => (b >> 2) % 2 === 0 && !lifted.includes(b)) ?? whitest(state.beds, from, b => !lifted.includes(b))
  return b === null ? state.cat : [...state.cat, onWeb(b, time + 45 * MINUTE)]
}

// --- How she gets there -------------------------------------------------------
const grass = x => fenceZ(x) + 2.2 // the strip between the fence and the webs
const foot = s => s.h === undefined ? [s.x, s.z] : [s.x, s.z + 0.75]
// The first thing the fence painter draws for a hurdle is its height.
const ledge = s => s.h === undefined ? 0 : 1.08 + rng(s.h * 13 + 5)() * 0.3

function trip(from, to) {
  const a = foot(from), b = foot(to), way = sign(b[0] - a[0]) || 1, stops = [a, [a[0], grass(a[0])]], legs = []
  for (let g = 0; g < 7; g++) { // she jumps the ditches
    const d = ditchAt(way > 0 ? g : 6 - g), [p, q] = way > 0 ? [d.x0 - 0.3, d.x1 + 0.3] : [d.x1 + 0.3, d.x0 - 0.3]
    if ((p - a[0]) * way > 0 && (b[0] - q) * way > 0) stops.push([p, grass(p)], [q, grass(q), 1])
  }
  stops.push([b[0], grass(b[0])], b)
  let far = 0, secs = 0
  for (let i = 1; i < stops.length; i++) {
    const p = stops[i - 1], q = stops[i], long = hypot(q[0] - p[0], q[1] - p[1]), takes = q[2] ? 0.62 : long / PACE
    legs.push({ p, q, long, takes, jump: q[2], from: far, since: secs }); far += long; secs += takes
  }
  const dozed = from.h === undefined, t = { rise: 1.4, stretch: dozed ? 2.3 : 0, down: from.h === undefined ? 0 : 1.15, walk: secs + 0.7, up: to.h === undefined ? 0 : 1.2, settle: 1.8 }
  let at = 0
  for (const k in t) { const s = t[k]; t[k] = [at, at + s]; at += s }
  return { legs, far, t, secs: at }
}
const along = (legs, d) => { const l = legs.find(l => d <= l.from + l.long) ?? legs.at(-1), k = l.long ? clamp((d - l.from) / l.long) : 1; return [lerp(l.p[0], l.q[0], k), lerp(l.p[1], l.q[1], k)] }
const bent = (way, d) => { const r = Math.min(0.55, d, way.far - d), p = [-r, 0, r].map(o => along(way.legs, d + o)); return [0, 1].map(i => (p[0][i] + p[1][i] + p[2][i]) / 3) }

const still = { sit: 0, loaf: 0, curl: 0, bow: 0, air: 0, crouch: 0, gone: 0, go: 0, up: 0 }
// At rest: on a web she looks about for a little and then goes to sleep. On the fence she sits.
const rest = (s, since) => { const nap = s.h === undefined ? smooth(40, 43, since) : 0; return { ...still, x: s.x, z: s.z, f: s.f, up: ledge(s), sit: 1 - nap, curl: nap } }

const known = new Map()
// Where she is and how she holds herself. held: for a picture that does not move, she is always at rest.
export function catAt(list, time, held = false) {
  let i = list.length - 1
  while (i > 0 && list[i].at > time) i--
  const now = list[i], was = list[i - 1], since = (time - now.at) / SEC
  if (!was) return rest(now, 1e3)
  const key = was.at + '/' + now.at
  if (!known.has(key)) { if (known.size > 40) known.clear(); known.set(key, trip(was, now)) }
  const way = known.get(key), { t } = way, k = name => smooth(t[name][0], t[name][1], since), part = name => clamp((since - t[name][0]) / (t[name][1] - t[name][0] || 1))
  if (since >= way.secs) return rest(now, since - way.secs)
  const before = rest(was, 1e3)
  if (held) return before
  const q = { ...before, sit: before.sit * (1 - k('rise')), curl: before.curl * (1 - k('rise')) }
  const heading = d => { const a = bent(way, clamp(d - 0.15, 0, way.far)), b = bent(way, clamp(d + 0.15, 0, way.far)); return atan2(b[0] - a[0], b[1] - a[1]) }
  const leap = (name, a, b, high, low) => { // crouch, then off
    const p = part(name), c = smooth(0, 0.33, p), v = clamp((p - 0.35) / 0.6)
    q.x = lerp(a[0], b[0], v); q.z = lerp(a[1], b[1], v); q.up = lerp(high, low, low > high ? 1 - (1 - v) ** 2 : v * v) + 0.15 * sin(PI * v)
    q.air = sin(PI * v) ** 0.6; q.crouch = (v > 0 && v < 1 ? 1 - q.air : v === 1 ? 1 - smooth(0.95, 1, p) : c)
  }
  if (since >= t.stretch[0] && since < t.stretch[1]) { const s = since - t.stretch[0]; q.bow = smooth(0, 0.8, s) * (1 - smooth(1.5, 2.3, s)) }
  if (was.h !== undefined) { q.f = spin(was.f, 0, k('rise')); if (since >= t.down[0]) leap('down', [was.x, was.z], foot(was), ledge(was), 0) }
  if (since >= t.walk[0]) {
    const w = t.walk[1] - t.walk[0], s = clamp(since - t.walk[0], 0, w), run = s < 0.7 ? s * s / 1.4 : s > w - 0.7 ? w - 0.7 - (w - s) ** 2 / 1.4 : s - 0.35
    const leg = way.legs.find(l => run <= l.since + l.takes) ?? way.legs.at(-1), v = leg.takes ? clamp((run - leg.since) / leg.takes) : 1, d = leg.from + leg.long * v, [x, z] = bent(way, d)
    Object.assign(q, { x, z, gone: d, up: leg.jump ? 0.34 * sin(PI * v) : 0, air: leg.jump ? sin(PI * v) ** 0.6 : 0, crouch: 0, go: smooth(0, 0.7, s) * (1 - smooth(w - 0.7, w, s)), f: spin(was.h === undefined ? was.f : 0, heading(d), smooth(-0.3, 0.9, s)) })
  }
  const end = heading(way.far)
  if (now.h !== undefined && since >= t.up[0]) { q.f = spin(end, PI, smooth(0, 0.35, part('up'))); leap('up', foot(now), [now.x, now.z], 0, ledge(now)) }
  if (since >= t.settle[0]) Object.assign(q, { x: now.x, z: now.z, up: ledge(now), sit: k('settle'), f: spin(now.h === undefined ? end : PI, now.f, k('settle')), crouch: 0, air: 0, go: 0 })
  return q
}

// --- What she looks like --------------------------------------------------------
// hip, middle, chest, head, fore paw, hind paw, three bits of tail: across, up, forward. Then her girth fore and aft.
const POSES = {
  stand: [[0, 0.198, -0.135], [0, 0.192, -0.02], [0, 0.2, 0.09], [0, 0.292, 0.19], [0.034, 0, 0.095], [0.04, 0, -0.14], [0, 0.24, -0.25], [0.01, 0.34, -0.325], [0.02, 0.455, -0.315], 0.076, 0.07],
  sit: [[0, 0.088, -0.07], [0, 0.148, -0.045], [0, 0.208, 0.008], [0, 0.33, 0.046], [0.028, 0, 0.08], [0.068, 0, 0.03], [0.06, 0.03, -0.17], [0.13, 0.026, -0.2], [0.2, 0.032, -0.13], 0.094, 0.078],
  loaf: [[0, 0.08, -0.105], [0, 0.094, -0.02], [0, 0.088, 0.075], [0, 0.192, 0.135], [0.034, 0.004, 0.15], [0.06, 0, 0], [0.06, 0.034, -0.19], [0.13, 0.03, -0.15], [0.17, 0.028, -0.04], 0.09, 0.078],
  curl: [[-0.02, 0.08, -0.1], [-0.095, 0.082, 0], [-0.045, 0.07, 0.09], [0.05, 0.115, 0.15], [0.04, 0.012, 0.06], [0.05, 0.012, -0.03], [0.085, 0.036, -0.125], [0.16, 0.032, -0.05], [0.15, 0.034, 0.06], 0.088, 0.076],
  bow: [[0, 0.225, -0.15], [0, 0.165, -0.03], [0, 0.105, 0.085], [0, 0.165, 0.19], [0.036, 0, 0.235], [0.04, 0, -0.155], [0, 0.295, -0.245], [0.01, 0.4, -0.275], [0.02, 0.485, -0.235], 0.076, 0.07],
  crouch: [[0, 0.12, -0.1], [0, 0.125, -0.01], [0, 0.125, 0.08], [0, 0.215, 0.17], [0.038, 0, 0.1], [0.05, 0, -0.08], [0.05, 0.09, -0.21], [0.12, 0.05, -0.25], [0.2, 0.04, -0.22], 0.08, 0.076],
  air: [[0, 0.18, -0.15], [0, 0.2, -0.02], [0, 0.21, 0.11], [0, 0.28, 0.21], [0.03, 0.08, 0.26], [0.036, 0.05, -0.31], [0, 0.2, -0.27], [0, 0.24, -0.39], [0, 0.29, -0.49], 0.07, 0.07]
}
const STRIDE = 0.34
// A paw on the ground stays where it is while she passes over it.
const paw = u => { u -= floor(u); if (u < 0.64) return [STRIDE * (0.32 - u), 0]; const s = (u - 0.64) / 0.36; return [STRIDE * 0.64 * (s * s * (3 - 2 * s) - 0.5), sin(PI * s)] }
const COAT = '#c4702f', BARS = '#8d4a20', WHITE = '#f1e9d4', INK = '#3a2517'
const slow = (secs, n) => { const i = floor(secs), k = secs - i; return lerp(hash(i + n), hash(i + 1 + n), k * k * (3 - 2 * k)) - 0.5 }

// size: pixels to her metre. tilt: how steeply we look down on her. turned: which way her head is, from her shoulders.
function draw(c, px, py, size, q, tilt, secs, turned, nod, breathes = 1) {
  const stand = clamp(1 - q.sit - q.loaf - q.curl - q.bow - q.air - q.crouch), share = { ...q, stand }, names = Object.keys(POSES)
  const K = POSES.stand.map((v, i) => Array.isArray(v) ? [0, 1, 2].map(j => names.reduce((s, n) => s + share[n] * POSES[n][i][j], 0)) : names.reduce((s, n) => s + share[n] * POSES[n][i], 0))
  const [hip, mid, chest, head, fore, hind, t1, t2, t3, rump, girth] = K, beat = q.gone / (STRIDE * 1.85), us = sin(q.f) < 0 ? 1 : -1
  const lie = clamp(q.sit + q.loaf + q.curl), breath = 1 + 0.03 * sin(secs * 1.5) * lie * breathes, bob = 0.006 * sin(beat * 4 * PI) * q.go
  // Curled up she shows us her face, whichever way she lies, and her tail is on our side.
  for (const p of [hip, mid, chest, head, t1, t2, t3]) p[0] *= us
  hip[1] += bob; chest[1] -= bob
  const s = sin(q.f), o = cos(q.f), ct = cos(tilt), st = sin(tilt), list = []
  const at = ([a, b, d]) => { const away = a * s + d * o; return [-a * o + d * s, b * ct + away * st, away * ct - b * st] }
  const put = (a, b, ra, rb, color, kind, lift = 0) => list.push({ a, b, ra, rb, color, kind, far: (a[2] + b[2]) / 2 - lift })
  put(at(hip), at(mid), rump * breath, lerp(rump, girth, 0.4) * breath, COAT, 'back'); put(at(mid), at(chest), lerp(rump, girth, 0.6) * breath, girth * breath, COAT, 'back')
  for (const [side, back, off] of [[1, 1, 0], [1, 0, 0.25], [-1, 1, 0.5], [-1, 0, 0.75]]) {
    const [z, up] = paw(beat + off), r = back ? hind : fore, end = [r[0] * side, r[1] + 0.014 + 0.05 * up * q.go, r[2] + z * q.go], root = back ? hip : chest
    const top = [root[0] + side * (back ? 0.036 : 0.034), root[1] - 0.01, root[2]], knee = top.map((v, i) => (v + end[i]) / 2 + [0, 0.008, (back ? 0.026 : -0.012) * stand][i])
    if (back && q.sit > 0.05) put(at([side * 0.062, 0.07, -0.02]), at([side * 0.06, 0.055, 0.01]), 0.055 * q.sit, 0.048 * q.sit, COAT, 'seam')
    if (q.curl < 0.6 && !(back && q.loaf > 0.6)) { put(at(top), at(knee), 0.036, 0.022, COAT); put(at(knee), at(end), 0.021, 0.018, COAT); put(at(end), at([end[0], end[1] - 0.001, end[2] + 0.018]), 0.02, 0.017, WHITE, '', 0.01) }
  }
  put(at([chest[0], chest[1] - 0.012, chest[2] + 0.032]), at([chest[0], chest[1] - 0.06 * (1 - 0.4 * q.curl), chest[2] + 0.034 - 0.012 * q.sit]), 0.05, 0.034, WHITE, '', -0.004)
  const yaw = q.f + turned - 0.75 * us * q.curl, pitch = nod - 0.12 * q.curl, sy = sin(yaw), cy = cos(yaw), sp = sin(pitch), cp = cos(pitch)
  const on = (a, b, d) => { const w = d * cp - b * sp, away = head[0] * s + head[2] * o + a * sy + w * cy, up = head[1] + b * cp + d * sp; return [-head[0] * o + head[2] * s - a * cy + w * sy, up * ct + away * st, away * ct - up * st] }
  put(at(chest), on(0, -0.012, -0.012), 0.054, 0.044, COAT); put(on(0, 0, -0.006), on(0, -0.002, 0.01), 0.06, 0.057, COAT, 'seam')
  put(on(0, -0.022, 0.038), on(0, -0.022, 0.052), 0.029, 0.021, WHITE); put(on(0, 0.006, 0.04), on(0, -0.008, 0.068), 0.02, 0.009, COAT, '', 0.002)
  if (q.curl < 0.6) for (const side of [1, -1]) put(on(side * 0.03, 0.012, 0.046), on(side * 0.03, 0.014, 0.047), 0.011, 0.01, INK, 'eye', 0.012)
  else for (const side of [1, -1]) put(on(side * 0.02, 0.006, 0.05), on(side * 0.042, 0.012, 0.036), 0.006, 0.005, INK, 'eye', 0.03)
  for (const side of [1, -1]) put(on(side * 0.034, 0.03, -0.006), on(side * 0.053, 0.1, -0.01), 0.027, 0.007, COAT, q.curl > 0.5 ? 'seam' : '', 0.03 * q.curl)
  const sway = (slow(secs / 2.6, 70) * 0.14 + 0.05 * q.go) * (1 - 0.85 * q.curl), b0 = [hip[0], hip[1] + 0.01 - 0.03 * q.curl, hip[2] - 0.065 + 0.05 * q.curl], hang = q.up > 0.9 ? q.sit : 0
  // On the fence her tail hangs down the wattle.
  const bit = (p, drop, x) => [lerp(p[0], 0.02 + x, hang), lerp(p[1], drop, hang), lerp(p[2], -0.13, hang)]
  const a1 = bit(t1, 0.01, 0), a2 = bit([t2[0] + sway * 0.45, t2[1], t2[2]], -0.11, sway * 0.4), a3 = bit([t3[0] + sway, t3[1], t3[2]], -0.215, 0.03 + sway)
  put(at(b0), at(a1), 0.027, 0.03, COAT, q.sit + q.curl > 0.5 ? 'tail' : 'back'); put(at(a1), at(a2), 0.03, 0.03, COAT, 'tail'); put(at(a2), at(a3), 0.03, 0.021, COAT, 'tail')
  list.sort((a, b) => b.far - a.far)

  c.save(); c.translate(px, py); c.scale(size, -size); c.lineCap = 'round'
  const edge = clamp(0.95 / size, 0.008, 0.03)
  c.fillStyle = INK; for (const p of list) if (p.kind !== 'eye') taper(c, p, edge)
  for (const p of list) {
    if (p.kind === 'tail' || p.kind === 'seam') { c.globalAlpha *= 0.6; c.fillStyle = INK; taper(c, p, edge * 0.8); c.globalAlpha /= 0.6 }
    c.fillStyle = p.color; taper(c, p, 0)
    if (p.kind === 'back' || p.kind === 'tail') bars(c, p)
  }
  c.restore()
}
// The outline around two circles of different size.
function taper(c, { a, b, ra, rb }, grow) {
  const r = ra + grow, R = rb + grow, d = hypot(b[0] - a[0], b[1] - a[1])
  c.beginPath()
  if (d <= abs(r - R) + 1e-4) { const [p, w] = r > R ? [a, r] : [b, R]; c.arc(p[0], p[1], w, 0, 7) } else {
    const way = atan2(b[1] - a[1], b[0] - a[0]), open = Math.acos((r - R) / d)
    c.arc(a[0], a[1], r, way + open, way - open + 2 * PI); c.arc(b[0], b[1], R, way - open, way + open); c.closePath()
  }
  c.fill()
}
function bars(c, { a, b, ra, rb, kind }) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = hypot(dx, dy)
  if (d < 0.03) return
  const n = dx < 0 ? [dy / d, -dx / d] : [-dy / d, dx / d]
  c.strokeStyle = BARS; c.lineWidth = 0.015
  for (const t of [0.15, 0.5, 0.85]) {
    const r = lerp(ra, rb, t) - 0.01, x = a[0] + dx * t, y = a[1] + dy * t, low = kind === 'tail' ? -0.8 : 0.3
    c.beginPath(); c.moveTo(x + n[0] * r, y + n[1] * r); c.lineTo(x + n[0] * r * low, y + n[1] * r * low); c.stroke()
  }
}

// Puts her among the others: behind the fence while she is in the meadow, in front of it once she is up there.
export function joinCat(v, { state, active, time }, crowd, secs, held) {
  if (!state.cat.length) return
  const q = catAt(state.cat, time, held), { lantern } = crowd, run = active.find(e => e.type === 'escape'), lead = active.find(e => e.type === 'lead')
  // She lifts her head for the watchman's lantern and for a sow at the gallop.
  const near = lantern ? lantern.alpha * (1 - smooth(5, 9, hypot(lantern.x - q.x, (lantern.z - q.z) * 0.6))) : 0
  const stir = Math.max(near, run ? smooth(0, 1.5, (time - run.start) / SEC) : lead ? 1 - smooth(0.5, 0.7, lead.progress) : 0) * q.curl
  q.curl -= stir; q.loaf += stir
  const wash = (q.sit > 0.9 ? smooth(0.12, 0.2, slow(secs / 7, 20)) : 0), face = slow(secs / 5, 90) * 1.5 * (q.sit + q.loaf) * (1 - wash)
  const [x, y] = v.at(q.x, q.z), k = v.px(q.z) * v.fig, size = k * 1.3, [, lift] = v.at(q.x, q.z, q.up), tilt = atan2(v.H, q.z) * 0.85
  q.f -= atan2(x - v.cx, v.f) // what we see of her depends on where she is in the picture
  const wide = 0.17 + 0.13 * Math.max(abs(sin(q.f)), q.curl, q.sit), low = q.up < 0.9
  const paint = c => {
    if (low) { c.fillStyle = 'rgba(24,26,12,.34)'; c.beginPath(); c.ellipse(x + k * 0.06, y, k * wide, k * 0.085, 0, 0, 7); c.fill() }
    draw(c, x, lift, size, q, tilt, secs, face, -0.5 * wash + 0.07 * wash * sin(secs * 5) + 0.04)
  }
  const list = low ? crowd.meadow : crowd.back
  list.push({ y, alpha: 1, draw: paint }); list.sort((a, b) => a.y - b.y)
  // Moonlit cloth is laid over the picture last. Lying on it, she is cut out of that light.
  if (low && q.curl + q.loaf > 0.9) return { key: [x, y, q.f, Math.round(q.curl * 12)], cut: c => draw(c, x, lift, size, q, tilt, secs, face, 0.04, 0) }
}
