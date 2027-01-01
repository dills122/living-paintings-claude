// The cat who lives with the pigeon loft. By day she keeps the birds company on its roof, at dusk she comes down
// and crosses to the lamplight, and when it rains she sits under the loft's shelf.
// Where she is follows from the time and the rain alone, so she adds nothing to the painting's history.
import { createWorld, DAY, HOUR, MINUTE } from 'ordinary-hours'
import { build } from './catbody.js'
import { LOFT } from './space.js'
import manifest from './manifest.json' with { type: 'json' }
import world from './world.js'

const { sin, cos, atan2, hypot, PI, floor, ceil } = Math
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = t => { const v = clamp(t); return v * v * (3 - 2 * v) }
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const hash = n => { const s = sin(n * 78.233 + 41.7) * 43758.5453; return s - floor(s) }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = a => { const l = hypot(...a) || 1; return a.map(v => v / l) }

const BEAT = 2 * MINUTE // one second as the visitor sees it, at 120 times life
export const PACE = 0.0075 // metres a second of world time, about as fast as the keeper crosses the roof
const SIZE = 1.38
const EPOCH = Date.parse(manifest.epoch)

// The weather on its own, which can be asked about any hour.
const sky = createWorld({ seed: manifest.seed, epoch: EPOCH, signals: world.signals })
const raining = t => t >= EPOCH && sky.at(t).signals.wet > 0

// Showers between two moments. She sits out a short dry spell and does not mind a few drops.
function showers(from, to) {
  const step = 6 * MINUTE, out = []
  for (let t = ceil(from / step) * step; t < to; t += step) {
    if (!raining(t)) continue
    const last = out.at(-1)
    if (last && t - last[1] < 90 * MINUTE) last[1] = t + step
    else out.push([t, t + step])
  }
  return out.filter(([a, b]) => b - a > 30 * MINUTE)
}

// Places. Those on the roof and under the shelf belong to the loft and roll along with it.
// Each is [across, up, out from the wall], the way the floor faces there, and the way she likes to face.
const roofAt = z => LOFT.back + 0.05 - 0.2317 * z
const SLOPE = [0, 0.974, 0.226], FLOOR = [0, 1, 0]
const PERCHES = [[1.15, 1.75, 0.5], [2.95, 1.55, -0.45], [2.1, 2.05, 0.25], [3.3, 0.95, -0.7], [0.85, 1.0, 0.75]]
const side = slot => slot === 0 ? 1 : -1 // she climbs the wall of the loft that we can see
// `yard` is what stands on the roof today: where the loft is, which of its places that is, and whether there is a tank.
function place(name, { loft, tank }) {
  if (name === 'lamp') return tank ? { p: [8.3, 0, 4.2], n: FLOOR, face: -0.4 } : { p: [13, 0, 4.9], n: FLOOR, face: -0.55 }
  if (name === 'shelf') return { p: [loft.x + 1.35, 0, loft.z + 3.2], n: FLOOR, face: 0.35 }
  const [x, z, face] = PERCHES[name]
  return { p: [loft.x + x, roofAt(z), loft.z + z], n: SLOPE, face }
}

// The way from one place to another, as points she treads on. Up and down the boards she climbs.
function route(from, to, yard) {
  const { loft, slot } = yard, A = place(from, yard), B = place(to, yard), s = side(slot), edge = loft.x + (s > 0 ? LOFT.width : 0), z = 2.05
  const high = [from, to].map(k => typeof k === 'number')
  if (high[0] && high[1]) return [A, B]
  const wall = [
    { p: [edge - s * 0.3, roofAt(z), loft.z + z], n: SLOPE }, { p: [edge + s * 0.17, roofAt(z) + 0.02, loft.z + z], n: unit([s, 1.4, 0.1]) },
    { p: [edge + s * 0.05, 2.35, loft.z + z], n: [s, 0, 0] }, { p: [edge + s * 0.05, 0.05, loft.z + z], n: [s, 0, 0] },
    { p: [edge + s * 0.55, 0, loft.z + z + 0.1], n: FLOOR }
  ]
  const floor = (...pts) => pts.map(p => ({ p, n: FLOOR }))
  const corner = [edge + s * 0.5, 0, loft.z + 3.7]
  const way = { shelf: [...wall, ...floor(corner)], lamp: [...wall, ...floor(...s > 0 ? [[edge + 1.9, 0, 4.7]] : [[edge - 0.75, 0, 3.6], [edge - 1.6, 0, 4.9]])] }
  if (high[0]) return [A, ...way[to], B]
  if (high[1]) return [A, ...way[from].reverse(), B]
  const mid = floor(corner, ...s > 0 ? [[edge + 1.9, 0, 4.7]] : [[edge - 1.6, 0, 4.9]])
  return [A, ...from === 'shelf' ? mid : mid.reverse(), B]
}
const lengths = way => way.slice(1).map((q, i) => hypot(...q.p.map((v, k) => v - way[i].p[k])))
function along(way, far, d) {
  for (let i = 0; i < far.length; i++) {
    if (d <= far[i] || i === far.length - 1) { const t = clamp(d / (far[i] || 1)); return { p: mix(way[i].p, way[i + 1].p, t), n: mix(way[i].n, way[i + 1].n, t) } }
    d -= far[i]
  }
}
// She rounds her corners, and leans into them before she gets there.
function bend(way, far, total, d) {
  const near = (r, key) => { const q = [-1, -0.5, 0, 0.5, 1].map(k => along(way, far, clamp(d + k * r, 0, total))[key]); return [0, 1, 2].map(i => q.reduce((sum, v) => sum + v[i], 0) / q.length) }
  const a = along(way, far, clamp(d - 0.34, 0, total)).p, b = along(way, far, clamp(d + 0.34, 0, total)).p
  return { p: near(Math.min(0.28, d, total - d), 'p'), n: unit(near(0.42, 'n')), f: unit(b.map((v, i) => v - a[i])) }
}

const SETTLE = 1.6 * BEAT, RISE = 2.2 * BEAT, STRETCH = 2.6 * BEAT
const wishes = day => [[6.35, 0], [9.1, 1], [11.15, 2], [16.25, 3], [18.2, 'lamp']].map(([hour, what]) =>
  ({ t: EPOCH + (day * 24 + hour + 0.35 * hash(day * 5 + (what === 'lamp' ? 4 : what))) * HOUR, what: what === 'lamp' ? what : floor(hash(day * 9 + what + 0.5) * PERCHES.length) }))

// Everything she does from one noon to the next but one. Two days of run-up are enough for any start to come to the same thing.
const plans = new Map()
function plan(day, { slot, tank }) {
  const key = day * 6 + slot * 2 + tank
  if (plans.has(key)) return plans.get(key)
  const from = EPOCH + (day - 1.5) * DAY, to = EPOCH + (day + 1.5) * DAY
  const list = [-2, -1, 0, 1].flatMap(d => wishes(day + d)), wet = showers(from - 4 * HOUR, to)
  const want = t => wet.some(([a, b]) => t >= a + 4 * MINUTE && t < b + 14 * MINUTE) ? 'shelf' : list.findLast(w => w.t <= t).what
  const turns = [...list.map(w => w.t), ...wet.flatMap(([a, b]) => [a + 4 * MINUTE, b + 14 * MINUTE])].filter(t => t > from && t < to).sort((a, b) => a - b)
  const stays = [{ where: want(from), from: null, a: from, b: from }]
  let free = from
  for (const t of turns) {
    const start = Math.max(t, free), here = stays.at(-1), next = want(start + 80 * MINUTE)
    // It is not worth getting up for a place she would leave again within the hour.
    const what = want(start) === 'shelf' ? 'shelf' : next === 'shelf' && here.where !== 'shelf' ? here.where : next
    if (what === here.where) continue
    const sleepy = posture(here, start, start).curl > 0.5, go = start + RISE + (sleepy ? STRETCH : 0)
    const far = lengths(route(here.where, what, { loft: { x: LOFT.left[slot], z: 0 }, slot, tank })).reduce((a, b) => a + b, 0)
    const stop = go + far / PACE * 1000 + 1.2 * BEAT
    here.leave = start; here.sleepy = sleepy
    stays.push({ where: what, from: here.where, start, sleepy, go, far, stop, a: stop, b: stop + SETTLE })
    free = stop + SETTLE + 8 * MINUTE
  }
  if (plans.size > 12) plans.clear()
  plans.set(key, stays)
  return stays
}

// What she is doing while she stays somewhere: a new idea every forty minutes or so, and sound asleep at night.
const LONG = 42 * MINUTE
function posture(stay, t) {
  const idea = n => {
    const at = n * LONG
    if (at < stay.b) return 'sit'
    const hour = (at - EPOCH) % DAY / HOUR, r = hash(n * 1.37)
    if (hour > 22.2 || hour < 5) return 'curl'
    return r < 0.3 ? 'loaf' : r < 0.58 ? 'sit' : r < 0.76 ? 'wash' : 'curl'
  }
  const n = floor(t / LONG), k = ease((t - n * LONG) / (1.8 * BEAT)), now = idea(n), was = idea(n - 1)
  return now === was ? { [now]: 1 } : { [was]: 1 - k, [now]: k }
}
const shift = (pose, name, k) => { const out = {}; for (const key in pose) out[key] = pose[key] * (1 - k); out[name] = (out[name] ?? 0) + k; return out }

// Where she is and how she holds herself. `birds` says where the flock is, and how far it has taken to the air.
export function whereabouts(time, yard, birds, still) {
  // Reduced motion shows the same day as held poses, a new one every ten seconds.
  const t = still ? floor(time / (10 * BEAT)) * 10 * BEAT : time
  const stays = plan(floor((t - EPOCH) / DAY), yard), i = Math.max(0, stays.findLastIndex(s => (s.start ?? s.a) <= t)), now = stays[i], beat = (t - EPOCH) / BEAT
  const rest = place(now.where, yard), facing = a => [sin(a), 0, cos(a)]
  let p = rest.p, n = rest.n, f = facing(rest.face), gone = 0, go = 0, pose, moving = false, idle = ease((t - now.b) / BEAT)
  if (now.start !== undefined && t < now.b) {
    const from = stays[i - 1], was = place(from.where, yard), way = route(from.where, now.where, yard), far = lengths(way), total = far.reduce((a, b) => a + b, 0)
    const whole = now.stop - now.go, soft = 1.2 * BEAT, u = clamp(t - now.go, 0, whole)
    const run = u < soft ? u * u / (2 * soft) : u > whole - soft ? whole - soft - (whole - u) ** 2 / (2 * soft) : u - soft / 2
    gone = total * run / (whole - soft)
    const here = bend(way, far, total, gone)
    p = here.p; n = here.n; f = here.f
    go = ease(u / (0.5 * BEAT)) * ease((whole - u) / (0.5 * BEAT)); moving = true; idle = 1 - ease((t - now.start) / BEAT)
    // She turns on her feet before she sets off and after she gets there.
    const spin = (a, b, k) => { const x = atan2(a[0], a[2]), y = atan2(b[0], b[2]), d = ((y - x) % (2 * PI) + 3 * PI) % (2 * PI) - PI; return facing(x + d * k) }
    if (t < now.go) f = spin(facing(was.face), f, ease((t - now.go + 1.3 * BEAT) / (1.3 * BEAT)))
    if (t > now.stop) f = spin(f, facing(rest.face), ease((t - now.stop) / (1.1 * BEAT)))
    const up = ease((t - now.start) / (1.5 * BEAT)), bow = now.sleepy ? ease((t - now.start - 0.8 * BEAT) / BEAT) * ease((now.go - 1.4 * BEAT - t) / BEAT) : 0
    pose = shift(shift(posture(from, now.start), 'stand', up), 'bow', bow)
    pose = shift(pose, 'creep', ease((0.8 - n[1]) / 0.5))
    if (t > now.stop) pose = shift({ stand: 1 }, 'sit', ease((t - now.stop - 0.4 * BEAT) / (1.2 * BEAT)))
  } else pose = posture(now, t)

  const N = unit(n), F = unit(f.map((v, k) => v - N[k] * dot(f, N))), A = cross(N, F)
  let turn = 0, tilt = 0
  const calm = 1 - (pose.curl ?? 0)
  // Now and then she looks at something else. When the flock is up she follows it round.
  const glance = k => (hash(k * 3.1) - 0.5) * 1.5, k = floor(beat / 9)
  turn = calm * (0.25 + 0.75 * idle) * (glance(k - 1) + (glance(k) - glance(k - 1)) * ease((beat / 9 - k) * 9 / 0.9))
  const watch = birds.up * idle
  if (watch > 0) {
    const d = birds.at.map((v, j) => v - p[j] - (j === 1 ? 0.4 : 0)), yaw = atan2(dot(d, A), dot(d, F)), lift = atan2(dot(d, N), hypot(dot(d, A), dot(d, F)))
    pose = shift(pose, 'sit', watch)
    turn += (clamp(yaw, -1.25, 1.25) - turn) * watch; tilt = -0.75 * clamp(lift, 0, 1) * watch
  }
  const sway = still ? 0 : calm * (0.8 * sin(beat * 0.55) + 0.5 * sin(beat * 0.23 + 1))
  return { p, A, N, F, moving, where: now.where, pose: { mix: pose, gone: gone / SIZE, go, turn, tilt, tail: sway, breath: still ? 0 : 0.03 * sin(beat * 1.3), lick: still ? 0 : (pose.wash ?? 0) * (0.5 + 0.5 * sin(beat * 5)) } }
}

// Her shape in the picture: flat pieces to paint, and outlines that throw her shadow.
export function cat(time, yard, birds, still) {
  const her = whereabouts(time, yard, birds, still), { p, A, N, F } = her
  const set = ([a, b, c]) => p.map((v, i) => v + SIZE * (A[i] * a + N[i] * b + F[i] * c))
  const pieces = build(her.pose, 6).map(({ faces }) => faces.map(f => ({ tone: f.tone, points: f.p.map(set) })))
  return { faces: pieces.flat(), parts: pieces.map(faces => faces.flatMap(f => f.points)), inFront: p[1] < 0.3 && p[2] - yard.loft.z > 3.65 }
}
