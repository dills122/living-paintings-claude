// A ginger cat keeps the pass as well, and she keeps an eye on the raven. Where she is follows from
// the clock and the weather alone, like the raven, so she never touches the world's history.
// Lengths are metres and angles radians. An angle of 0 looks away from us into the picture, a quarter turn looks right.
import { noise, rng } from './noise.js'
import { smooth as ramp } from './route.js'

const MINUTE = 60000                  // one real second
const WATCH = 100 * MINUTE            // she thinks about moving this often
export const PACE = .5 / MINUTE       // her stroll, in metres a millisecond
const { sin, cos, hypot, atan2, floor, min, max, PI } = Math
const mix = (a, b, t) => a + (b - a) * t
const turn = (a, b, t) => a + (((b - a) % (2 * PI) + 3 * PI) % (2 * PI) - PI) * t

// Two places on bare rock beside the crest marker, and one behind it where the wind cannot reach.
// turn: which side of her is towards us when she curls up there.
export const SPOTS = { right: { x: .76, f: -1.75, turn: 1 }, left: { x: -.98, f: 1.75, turn: -1 }, lee: { x: 0, f: -1.75, turn: 1 } }

const plan = n => {
  const r = rng('cat/' + n), where = r(), how = r()
  return { at: n * WATCH + r() * 50 * MINUTE, spot: where < .56 ? 'right' : where < .85 ? 'left' : 'lee', way: how < .55 ? 'sit' : how < .72 ? 'loaf' : 'curl' }
}
const latest = time => { const n = floor(time / WATCH); return plan(n).at > time ? n - 1 : n }

// Where she was last, and where she has gone since. A whiteout sends her behind the stones until it thins.
function stays(time, storm) {
  const n = latest(time), now = { was: plan(n - 1), now: plan(n) }
  if (!storm || time <= storm.start) return now
  const out = storm.start + 10 * MINUTE, back = storm.end - 30 * MINUTE, settled = back + 12 * MINUTE
  const first = latest(storm.start), lee = { spot: 'lee', way: 'curl' }
  if (time < out) return { was: plan(first - 1), now: plan(first) }
  if (time < back) return { was: plan(first), now: { ...lee, at: out } }
  if (time < settled) return { was: lee, now: { ...plan(latest(settled)), at: back } }
  return now.now.at < settled ? { was: lee, now: { ...now.now, at: back } } : now
}

const upright = { sit: 0, loaf: 0, curl: 0, bow: 0 }

// Her place and her pose at a moment: how far she sits, lies or sleeps, and the rest of her stands.
export function catAt(time, storm, full) {
  if (!full) return { ...upright, sit: 1, ...SPOTS.right, gone: 0, go: 0, seen: true }
  const { was, now } = stays(time, storm), A = SPOTS[was.spot], B = SPOTS[now.spot], t = (time - now.at) / MINUTE
  const pose = { ...upright }, far = Math.abs(B.x - A.x)
  if (!far) {
    const k = ramp(0, 2.2, t)
    pose[was.way] += 1 - k; pose[now.way] += k
    return { ...pose, ...B, gone: 0, go: 0, seen: now.spot !== 'lee' }
  }
  // She gets up, stretches if she was asleep, strolls over and takes her time settling.
  const rise = 1.4, stretch = was.way === 'curl' ? 2.4 : 0, walk = far / (PACE * MINUTE) + .8, off = rise + stretch, sat = off + walk
  const u = min(max(t - off, 0), walk), gone = u < .8 ? u * u / 1.6 : u > walk - .8 ? walk - .8 - (walk - u) ** 2 / 1.6 : u - .4
  const d = far * gone / (walk - .8), way = B.x > A.x ? PI / 2 : -PI / 2, settle = ramp(sat, sat + 1.9, t)
  pose[was.way] += 1 - ramp(0, rise, t); pose[now.way] += settle
  if (stretch && t > rise && t < off) pose.bow = ramp(rise, rise + .9, t) * (1 - ramp(off - .9, off, t))
  return {
    ...pose, x: A.x + Math.sign(B.x - A.x) * d, f: turn(turn(A.f, way, ramp(.3, off + .5, t)), B.f, settle), turn: mix(A.turn, B.turn, ramp(off, sat, t)), gone: d,
    go: ramp(off, off + .7, t) * (1 - ramp(sat - .7, sat, t)), seen: now.spot !== 'lee' || t < sat
  }
}

// hip, middle, chest, head, fore paw, hind paw, three bits of tail: across, up, forward. Then her girth fore and aft.
const POSES = {
  stand: [[0, .198, -.135], [0, .192, -.02], [0, .200, .090], [0, .292, .190], [.032, 0, .095], [.038, 0, -.140], [0, .235, -.25], [.01, .33, -.325], [.02, .435, -.315], .074, .068],
  sit: [[0, .088, -.070], [0, .148, -.045], [0, .208, .008], [0, .330, .046], [.026, 0, .080], [.066, 0, .030], [.06, .030, -.170], [.13, .026, -.195], [.19, .032, -.125], .092, .074],
  loaf: [[0, .080, -.105], [0, .094, -.02], [0, .088, .075], [0, .192, .135], [.034, .004, .150], [.06, 0, .0], [.06, .034, -.190], [.12, .030, -.15], [.15, .028, -.04], .088, .074],
  curl: [[-.02, .080, -.100], [-.095, .082, .0], [-.045, .070, .090], [.05, .115, .150], [.05, .012, .10], [.05, .012, -.02], [.075, .036, -.135], [.150, .032, -.06], [.145, .034, .05], .088, .072],
  bow: [[0, .225, -.150], [0, .165, -.03], [0, .105, .085], [0, .165, .190], [.036, 0, .235], [.04, 0, -.155], [0, .295, -.245], [.01, .40, -.275], [.02, .485, -.235], .074, .068]
}
const STRIDE = .34
// A paw on the ground stays where it is while she passes over it.
const paw = u => { u -= floor(u); if (u < .64) return [STRIDE * (.32 - u), 0]; const v = (u - .64) / .36; return [STRIDE * .64 * (v * v * (3 - 2 * v) - .5), sin(PI * v)] }

// Her body as a list of tapered limbs, far ones first.
function limbs(q, look, time) {
  const rest = max(0, 1 - q.sit - q.loaf - q.curl - q.bow), share = { ...q, stand: rest }
  const K = POSES.stand.map((v, i) => Object.keys(POSES).reduce((sum, name) => {
    const k = share[name]
    return Array.isArray(v) ? sum.map((s, j) => s + k * POSES[name][i][j]) : sum + k * POSES[name][i]
  }, Array.isArray(v) ? [0, 0, 0] : 0))
  const [hip, mid, chest, head, fore, hind, t1, t2, t3, rump, girth] = K, beat = q.gone / STRIDE, calm = time / MINUTE
  const breath = 1 + .022 * sin(calm * (1.5 - .5 * q.curl)) * (1 - q.go), bob = .005 * sin(beat * 4 * PI) * q.go
  for (const p of [hip, mid, chest, head, t1, t2, t3]) p[0] *= q.turn
  hip[1] += bob; chest[1] -= bob
  // across, up, forward in her own frame to right, up, away in ours
  const s = sin(q.f), c = cos(q.f), at = ([a, b, d]) => { const x = -a * c + d * s; return [x, b - q.slope * x * max(0, 1 - b / .34), a * s + d * c] }
  const list = [], put = (a, b, ra, rb, tone, lift = 0, kind) => list.push({ a, b, ra, rb, tone, kind, far: (a[2] + b[2]) / 2 - lift })
  const low = 1 - max(q.curl, q.loaf)
  put(at(hip), at(mid), rump * breath, mix(rump, girth, .4) * breath, 'fur', 0, 'back'); put(at(mid), at(chest), mix(rump, girth, .6) * breath, girth * breath, 'fur', 0, 'back')
  for (const [side, back, off] of [[1, 1, 0], [1, 0, .25], [-1, 1, .5], [-1, 0, .75]]) {
    const [z, up] = paw(beat + off), r = back ? hind : fore, foot = [r[0] * side, r[1] + .014 + .045 * up * q.go, r[2] + z * q.go], root = back ? hip : chest
    const top = [root[0] + side * (back ? .036 : .034), root[1] - .01, root[2]], knee = top.map((v, i) => (v + foot[i]) / 2 + [0, .008, (back ? .026 : -.012) * rest][i])
    if (back && q.sit > .02) put(at([side * .062, .062 + .02 * (1 - q.sit), -.02]), at([side * .060, .05, .01]), .056 * q.sit, .048 * q.sit, 'fur', 0, 'haunch')
    if (q.curl < .9 && !(back && q.loaf > .9)) { put(at(top), at(knee), mix(.036, .030, 1 - back) * low + .01, .021, 'fur'); put(at(knee), at(foot), .020, .0165, 'fur'); put(at(foot), at([foot[0], foot[1] - .001, foot[2] + .016]), .0175, .015, 'white', .01) }
  }
  // Her bib
  put(at([chest[0], chest[1] - .012, chest[2] + .030]), at([chest[0], chest[1] - .06 * (1 - .4 * q.curl), chest[2] + .034 - .012 * q.sit]), .050, .034, 'white', -.004)
  // Her head turns on its own
  const yaw = look.f + .36 * q.curl * Math.sign(sin(q.f)), pitch = look.up - .12 * q.curl, sy = sin(yaw), cy = cos(yaw), sp = sin(pitch), cp = cos(pitch), h = at(head)
  const on = (a, b, d) => { const fwd = d * cp - b * sp; return [h[0] - a * cy + fwd * sy, h[1] + b * cp + d * sp, h[2] + a * sy + fwd * cy] }
  put(at(chest), on(0, -.012, -.012), .054, .044, 'fur')
  put(on(0, .002, -.006), on(0, 0, .010), .060, .057, 'fur', 0, q.curl > .5 ? 'haunch' : ''); put(on(0, -.021, .036), on(0, -.021, .048), .028, .022, 'white'); put(on(0, .004, .036), on(0, -.008, .062), .021, .009, 'fur', .002)
  if (q.curl < .6) for (const side of [1, -1]) put(on(side * .029, .010, .040), on(side * .029, .012, .041), .0085, .008, 'eye', .012)
  else for (const side of [1, -1]) put(on(side * .019, .007, .047), on(side * .040, .001, .036), .0045, .0038, 'eye', .03)
  const prick = .09 * (noise(calm * .21, 77) - .5)
  for (const side of [1, -1]) put(on(side * .034, .030, -.006), on(side * (.050 + prick * side * .2), .086, -.008), .030, .005, 'fur')
  // And her tail has a mind of its own.
  const sway = (noise(calm * .19, 31) - .5) * .11 * (1 - .8 * q.curl), b0 = [hip[0], hip[1] + .01 - .03 * q.curl, hip[2] - .065 + .05 * q.curl]
  const tip = [t3[0] + sway, t3[1] + Math.abs(sway) * .3 * rest, t3[2]], half = [t2[0] + sway * .45, t2[1], t2[2]]
  // One soft bend from root to tip, in short pieces that are drawn together.
  const knots = [b0, t1, half, tip].map(at), bend = t => {
    const i = min(2, floor(t)), u = t - i, [p, a, b, d] = [-1, 0, 1, 2].map(j => knots[max(0, min(3, i + j))])
    return a.map((v, n) => v + .5 * u * (b[n] - p[n] + u * (2 * p[n] - 5 * v + 4 * b[n] - d[n] + u * (3 * (v - b[n]) + d[n] - p[n]))))
  }
  const thick = t => mix(.027, .031, min(1, t)) - .009 * max(0, t - 2), pieces = []
  for (let i = 0; i < 12; i++) pieces.push({ a: bend(i / 4), b: bend((i + 1) / 4), ra: thick(i / 4), rb: thick((i + 1) / 4), kind: 'tail', bar: i % 2 === 1 })
  list.push({ pieces, tone: 'fur', kind: 'tail', far: (knots[0][2] + 2 * knots[1][2] + 2 * knots[2][2] + knots[3][2]) / 6 })
  return list.sort((a, b) => b.far - a.far)
}

// Where she looks, as an angle and a height: at the raven first, and at a lantern while it goes by. Both are in the picture's own places.
export function gaze(L, q, x, bird, walkers) {
  const awake = (q.sit + q.loaf) * (1 - q.go), own = q.f
  let f = own, up = .12 * q.sit
  const aim = (px, z, high, k) => {
    if (k <= 0) return
    const across = (px - L.W / 2) / L.metre(z) - (x - L.W / 2) / L.metre(2.3), away = z - 2.3
    const to = atan2(across, away), turned = ((to - own) % (2 * PI) + 3 * PI) % (2 * PI) - PI
    f = turn(f, own + 1.35 * Math.tanh(turned / 1.35), k); up = mix(up, min(.95, atan2(high - .36, hypot(across, away))), k)
  }
  if (bird) aim(bird.x, bird.z, bird.high + .1, bird.seen)
  for (const p of walkers) aim(p.x, p.z, 1, ramp(.66, .80, p.q) * (1 - ramp(.98, 1.1, p.q)) * .9)
  // On the move she keeps half an eye on us.
  const us = Math.sign(sin(own)) * PI / 2
  return { f: turn(f, us + Math.sign(us) * .42, 1 - awake), up: up * awake, k: 1 }
}

// The outline around two circles of different size.
function taper(c, a, b, ra, rb, k, grow = 0) {
  const x = a[0] * k, y = -a[1] * k, X = b[0] * k, Y = -b[1] * k, r = ra * k + grow, R = rb * k + grow, d = hypot(X - x, Y - y)
  c.beginPath()
  if (d <= Math.abs(r - R) + .01) { const [u, v, w] = r > R ? [x, y, r] : [X, Y, R]; c.arc(u, v, w, 0, 7) } else {
    const way = atan2(Y - y, X - x), open = Math.acos((r - R) / d)
    c.arc(x, y, r, way + open, way - open + 2 * PI); c.arc(X, Y, R, way - open, way + open); c.closePath()
  }
  c.fill()
}

// Darker bars across her back and around her tail.
function bars(c, { a, b, ra, rb, kind, bar }, k, color) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = hypot(dx, dy) || 1, across = dx < 0 ? [dy / d, -dx / d] : [-dy / d, dx / d], low = kind === 'tail' ? -.9 : .25
  if (d < .02 && kind !== 'tail' || bar === false) return
  c.globalCompositeOperation = 'source-atop'; c.strokeStyle = color; c.globalAlpha = .30; c.lineCap = 'round'; c.lineWidth = .013 * k
  for (const t of kind === 'tail' ? [.5] : [.12, .45, .78]) {
    const r = mix(ra, rb, t), x = a[0] + dx * t, y = a[1] + dy * t, lean = .010
    c.beginPath(); c.moveTo((x + across[0] * r) * k, -(y + across[1] * r * .96) * k); c.lineTo((x + across[0] * r * low + lean) * k, -(y + across[1] * r * low) * k); c.stroke()
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'
}

const shade = (a, b, t) => `rgb(${a.map((v, i) => Math.round(mix(v, b[i], t))).join(',')})`

// lamp: warm light from one side, as it reaches the marker beside her. sheet and rim: two small canvases to work on.
export function drawCat(ctx, q, x, y, m, look, time, sun, lamp, [sheet, rim], k) {
  const size = m * 1.3, c = sheet.getContext('2d'), side = Math.ceil(size * k)
  if (sheet.width !== side) sheet.width = sheet.height = rim.width = rim.height = side
  const list = limbs(q, look, time), edge = max(1, m * .0062)
  const fur = shade([44, 27, 28], [146, 84, 48], sun), dim = shade([25, 16, 22], [98, 59, 42], sun), dark = shade([12, 9, 18], [76, 41, 31], sun), white = shade([70, 94, 132], [214, 224, 234], sun)
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, side, side)
  c.setTransform(k, 0, 0, k, size * .5 * k, size * .78 * k)
  for (const p of list) {
    // A dark seam keeps her tail and her haunch apart from the rest of her.
    if (p.kind === 'tail' || p.kind === 'haunch') { c.globalCompositeOperation = 'source-atop'; c.globalAlpha = .55; c.fillStyle = dark; for (const q of p.pieces ?? [p]) taper(c, q.a, q.b, q.ra, q.rb, m, edge * .8); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over' }
    c.fillStyle = p.tone === 'white' ? white : p.tone === 'eye' ? dark : p.far > .03 && !p.kind ? dim : fur
    for (const q of p.pieces ?? [p]) taper(c, q.a, q.b, q.ra, q.rb, m)
    if (p.kind === 'back' || p.kind === 'tail') for (const q of p.pieces ?? [p]) bars(c, q, m, dark)
  }
  c.globalCompositeOperation = 'source-atop'
  const fall = c.createLinearGradient(0, -m * .36, 0, 0)
  fall.addColorStop(0, `rgba(${Math.round(mix(60, 190, sun))},${Math.round(mix(96, 200, sun))},${Math.round(mix(160, 226, sun))},.16)`); fall.addColorStop(.45, 'rgba(20,20,40,0)'); fall.addColorStop(1, 'rgba(6,8,22,.46)')
  c.fillStyle = fall; c.fillRect(-size, -size, 2 * size, 2 * size); c.globalCompositeOperation = 'source-over'
  // Cold light from the open sky lies along her back, and the lantern warms the side it is on.
  const e = rim.getContext('2d'), line = (color, dx, dy) => {
    e.setTransform(1, 0, 0, 1, 0, 0); e.globalCompositeOperation = 'copy'; e.drawImage(sheet, 0, 0)
    e.globalCompositeOperation = 'source-in'; e.fillStyle = color; e.fillRect(0, 0, side, side)
    e.globalCompositeOperation = 'destination-out'; e.drawImage(sheet, dx * k, dy * k)
  }
  const marks = [[`rgba(${Math.round(mix(104, 236, sun))},${Math.round(mix(146, 214, sun))},${Math.round(mix(204, 196, sun))},${mix(.42, .5, sun)})`, 0, edge]]
  if (lamp?.power > .03) {
    const across = Math.tanh(lamp.dx * 1.6)
    marks.push([`rgba(255,172,84,${min(.95, lamp.power)})`, -across * edge * 1.3, (.2 + 1.1 * (1 - Math.abs(across))) * edge])
  }
  for (const [color, dx, dy] of marks) { line(color, dx, dy); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(rim, 0, 0) }
  ctx.fillStyle = `rgba(2,4,12,${.5 - .15 * sun})`
  ctx.beginPath(); ctx.ellipse(x, y + m * .004, m * (.15 + .03 * q.curl), m * .016, atan2(q.slope, 1), 0, 7); ctx.fill()
  ctx.drawImage(sheet, x - size * .5, y - size * .78, size, size)
}
