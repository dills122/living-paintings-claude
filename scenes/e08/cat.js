import { HOUR, MINUTE, DAY } from 'ordinary-hours'
import { HOUSES, MOON, errand } from './world.js'
import { RING, EAVES } from './terrace.js'
import { POSES, build } from './catbody.js'

// The cat goes from gable to gable, one house a night, to sit above the porter while he is at the door.
// After the fifteenth house she walks the whole terrace home to the first. All of it follows from the
// time, so she changes nothing in the history.
//
// The water keeps the first night, when she was on the middle roof. There she has never left it.

const { sin, cos, PI, floor, sign, hypot } = Math
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = t => { const v = clamp(t); return v * v * (3 - 2 * v) }
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const unit = a => { const l = hypot(...a) || 1; return a.map(v => v / l) }
const hash = n => { const s = sin(n * 78.233 + 12.9) * 43758.5453; return s - floor(s) }
const shift = (pose, name, k) => { const out = {}; for (const key in pose) out[key] = pose[key] * (1 - k); out[name] = (out[name] ?? 0) + k; return out }
const angle = (a, b, k) => a + (((b - a) % (2 * PI) + 3 * PI) % (2 * PI) - PI) * k

const BEAT = 6 * MINUTE // one second as the viewer sees it
export const PACE = 0.55 / 360 // her own metres for each second of world time, a stroll at 360x
const SIZE = 1.87 // times the porter's scale
const BACK = 0.3 // she keeps this far behind the edge of the fronts
const MIDDLE = (HOUSES - 1) / 2

// On a ridge her tail has nothing to lie on, so it hangs.
const hang = [[0, 0.035, -0.13], [0.02, -0.01, -0.19], [0.045, -0.08, -0.225], [0.05, -0.16, -0.225], [0.02, -0.225, -0.2]]
POSES.perch = { ...POSES.sit, tail: hang }
POSES.clean = { ...POSES.wash, tail: hang }
POSES.lie = { ...POSES.loaf, tail: hang.map(([a, b, c]) => [a, b, c - 0.07]) }
POSES.doze = { ...POSES.lie, head: [0.01, 0.115, 0.2], nod: 0.35, spine: [...POSES.loaf.spine.slice(0, 4), [0, 0.085, 0.115], [0, 0.1, 0.16]] }

// Her road over the roofs, as points an even step apart: up one side of each gable and down the other.
// Where the next eaves are higher she hops up before she gets there.
const roads = new WeakMap()
function road(houses, size) {
  if (roads.has(houses)) return roads.get(houses)
  const points = [], seats = [], hop = 0.3 * size
  const out = ([x, z]) => [x * (1 + BACK / RING), z * (1 + BACK / RING)]
  houses.forEach(({ left, right, out: [ox, oz], height }, i) => {
    const e = height * EAVES, l = out(left), r = out(right)
    const m = [(left[0] + right[0]) / 2 + ox * BACK, (left[1] + right[1]) / 2 + oz * BACK]
    const before = i ? Math.max(0, houses[i - 1].height * EAVES - e) : 0
    const after = i < HOUSES - 1 ? Math.max(0, houses[i + 1].height * EAVES - e) : 0
    for (const [a, b, up, step] of [[l, m, true, before], [m, r, false, after]]) {
      const wide = hypot(b[0] - a[0], b[1] - a[1])
      for (let k = up && i ? 1 : 0; k <= 40; k++) {
        if (!up && k === 0) { seats.push(points.length - 1); continue }
        const t = k / 40, share = up ? t : 1 - t // 0 at the eaves, 1 on the ridge
        points.push([a[0] + (b[0] - a[0]) * t, e + (height - e) * share + step * ease(1 - share * wide / hop), a[1] + (b[1] - a[1]) * t])
      }
    }
  })
  const far = [0]
  for (let i = 1; i < points.length; i++) far.push(far[i - 1] + hypot(...points[i].map((v, j) => v - points[i - 1][j])))
  const at = d => {
    let lo = 0, hi = far.length - 1
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (far[m] > d) hi = m; else lo = m }
    return mix(points[lo], points[hi], clamp((d - far[lo]) / (far[hi] - far[lo])))
  }
  const made = { at, seats: seats.map(i => far[i]) }
  roads.set(houses, made)
  return made
}

// Night n's walk takes her to that night's house. She sets out in the small hours, or as soon as
// the porter has gone when it is the long way home.
const HOME = 1.2 * HOUR
const house = n => n < 0 ? MIDDLE : errand(n % MOON).house
const leaves = n => n * DAY + (n === 0 ? 6 * HOUR : house(n) === 0 ? -HOME : (1 + 6 * hash(n)) * HOUR)
const turned = n => n < 0 ? 1 : (hash(n + 0.7) < 0.5 ? -1 : 1) * (0.75 + 0.5 * hash(n + 0.2)) // how far she sits aslant to the ridge
const LONG = 80 * MINUTE

function walk(n, houses, size) {
  const { seats } = road(houses, size), from = seats[house(n - 1)], to = seats[house(n)], far = Math.abs(to - from) / size
  const a = leaves(n), go = a + 2.6 * BEAT, stop = go + far / PACE * 1000 + BEAT
  return { a, go, stop, b: stop + 1.8 * BEAT, from, to, far }
}
function posture(t, arrived) {
  const idea = n => {
    if (arrived === undefined || n * LONG < arrived) return 'perch'
    const hour = (n * LONG % DAY) / HOUR, r = hash(n * 1.91 + 0.4)
    if (hour > 11 && hour < 21.5) return r < 0.72 ? 'perch' : r < 0.86 ? 'lie' : 'clean' // he is at the door
    return r < 0.35 ? 'perch' : r < 0.5 ? 'clean' : r < 0.7 ? 'lie' : 'doze'
  }
  const n = floor(t / LONG), now = idea(n), was = idea(n - 1), k = ease((t - n * LONG) / (1.9 * BEAT))
  return now === was ? { [now]: 1 } : { [was]: 1 - k, [now]: k }
}

// `time` is counted from the first night. `lift` says how far up the sky tonight's slice is, 0 to 1.
// `then` is the cat in the water: the first night, for ever.
export function whereabouts(time, houses, man, lift = 0, still = false, then = false) {
  const size = SIZE * man, t = still ? floor(time / HOUR + 1e-6) * HOUR : time, beat = t / BEAT
  const night = Math.max(0, floor((t + HOME) / DAY)), n = then ? -1 : t < leaves(night) ? night - 1 : night
  const { at, seats } = road(houses, size), slant = man > 1.5 ? 0.55 : 1 // narrow gables leave less room
  const inward = i => houses[i].out.map(v => -v)
  const ridge = seat => Math.atan2(...inward(seat)), lying = pose => (pose.lie ?? 0) + (pose.doze ?? 0)
  const sitting = (k, seat, pose) => ridge(seat) + turned(k) * slant * (1 - 0.4 * lying(pose))
  const w = n < 0 ? null : walk(n, houses, size), seat = house(n)
  let p = at(seats[seat]), pose = posture(t, w?.b), heading = sitting(n, seat, pose), gone = 0, go = 0, afoot = 0, slope = 0, reach = null
  let idle = w ? ease((t - w.b) / BEAT) : 1
  const moving = !!w && t < w.b
  if (moving) {
    const way = sign(w.to - w.from), whole = w.stop - w.go, soft = BEAT, u = clamp(t - w.go, 0, whole)
    gone = w.far * (u < soft ? u * u / (2 * soft) : u > whole - soft ? whole - soft - (whole - u) ** 2 / (2 * soft) : u - soft / 2) / (whole - soft)
    go = ease(u / (0.5 * BEAT)) * ease((whole - u) / (0.5 * BEAT))
    idle = 1 - ease((t - w.a) / BEAT)
    afoot = t < w.stop ? ease((t - w.go + 1.5 * BEAT) / (1.5 * BEAT)) : 1 - ease((t - w.stop) / (1.3 * BEAT))
    // She stands on the roof with all four feet: level over a ridge, aslant on a side.
    const here = w.from + way * gone * size, foot = c => at(here + way * c * size), middle = mix(mix(foot(-0.15), foot(0.15), 0.5), foot(0), 0.55)
    // The steeper the gables, the earlier she leans into the turn at the top.
    const lead = man > 1.5 ? 0.3 : 0.18, a = foot(-lead), d = unit(foot(lead).map((v, i) => v - a[i])), level = hypot(d[0], d[2])
    slope = Math.atan2(d[1], level) * afoot
    p = mix(at(t < w.stop ? w.from + way * gone * size : w.to), middle, afoot)
    const up = [-sin(slope) * d[0] / level, cos(slope), -sin(slope) * d[2] / level]
    reach = [-0.3, -0.15, 0, 0.15, 0.3].map(c => foot(c).reduce((sum, v, i) => sum + (v - p[i]) * up[i], 0) / size * afoot)
    pose = shift(posture(w.a, n ? walk(n - 1, houses, size).b : undefined), 'stand', ease((t - w.a) / (1.7 * BEAT)))
    if (t > w.stop) pose = shift({ stand: 1 }, 'perch', ease((t - w.stop - 0.4 * BEAT) / (1.4 * BEAT)))
    heading = angle(t < w.stop ? sitting(n - 1, house(n - 1), pose) : sitting(n, seat, pose), Math.atan2(d[0], d[2]), afoot)
  }
  const F = [sin(heading) * cos(slope), sin(slope), cos(heading) * cos(slope)], N = [-sin(heading) * sin(slope), cos(slope), -cos(heading) * sin(slope)], A = [cos(heading), 0, -sin(heading)]
  const calm = 1 - (pose.doze ?? 0), glance = k => hash(k * 2.3) < 0.4 ? 0 : (hash(k * 3.7) - 0.5) * 1.7, k = floor(beat / 11)
  const aside = glance(k - 1) + (glance(k) - glance(k - 1)) * ease((beat / 11 - k) * 11), up = lift * idle * calm
  // At rest she straddles the ridge, and her feet find the slopes on either side.
  const perch = houses[moving && t < w.stop ? house(n - 1) : seat], half = hypot(perch.right[0] - perch.left[0], perch.right[1] - perch.left[1]) / 2
  const aslant = heading - Math.atan2(-perch.out[0], -perch.out[1]), fall = perch.height * (1 - EAVES) / half * (1 - afoot), sunk = 0.06 * (1 - afoot)
  const ground = (a, c) => {
    const k = clamp((c + 0.3) / 0.15, 0, 3.999), i = floor(k)
    return sunk - Math.min(0.17, fall * Math.abs(a * cos(aslant) + c * sin(aslant))) + (reach ? Math.max(-0.17, reach[i] + (reach[i + 1] - reach[i]) * (k - i)) : 0)
  }
  return {
    moving, house: seat, p: p.map((v, i) => i === 1 ? v - sunk * size : v), A, N, F, size, ground,
    pose: {
      mix: pose, gone, go, turn: n < 0 ? 0 : calm * (0.25 + 0.75 * idle) * aside * (1 - up), tilt: -0.55 * up,
      tail: still ? 0 : calm * (0.6 * sin(beat * 0.6) + 0.4 * sin(beat * 0.25 + 1)), breath: still ? 0 : 0.03 * sin(beat * 1.3), lick: still ? 0 : (pose.clean ?? 0) * (0.5 + 0.5 * sin(beat * 5))
    }
  }
}

// Her form as triangles for the painter: place, facing and whether that bit of her is white.
export function cat(time, houses, man, lift, still, then) {
  const { p, A, N, F, size, ground, pose } = whereabouts(time, houses, man, lift, still, then), place = [], facing = [], white = []
  for (const { kind, faces } of build(pose)) {
    const leg = kind === 'leg' || kind === 'paw'
    const set = ([a, b, c]) => {
      if (leg) b += ground(a, c) * (1 - clamp(b / 0.2))
      return p.map((v, i) => v + size * (A[i] * a + N[i] * b + F[i] * c))
    }
    for (const face of faces) {
      const q = face.p.map(set)
      for (let i = 1; i < q.length - 1; i++) {
        const u = q[i].map((v, j) => v - q[0][j]), v = q[i + 1].map((w, j) => w - q[0][j])
        const n = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]])
        for (const c of [q[0], q[i], q[i + 1]]) { place.push(...c); facing.push(...n); white.push(face.tone) }
      }
    }
  }
  return { place, facing, white, roof: p[1] }
}
