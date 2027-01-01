// The hamlet's cat, ginger with a white bib and white paws. On clear evenings she goes down to the pool to
// look at the moon in the water. Later she waits on the long bank for the keeper's lantern and follows it home.
// She is worked out from the time, the weather and who still lives here. Nothing in the history knows about her.
import { createWorld, DAY, HOUR } from 'ordinary-hours'
import manifest from './manifest.json' with { type: 'json' }
import { HOUSES, hash } from './land.js'
import { YEAR, almanac, clamp, smooth } from './season.js'

const { sin, cos, hypot, atan2, acos, abs, PI, floor, max, min } = Math
const EPOCH = Date.parse(manifest.epoch)
// One second as a visitor sees it at the painting's own pace. Her steps and stretches are timed in these,
// like the keeper's walk.
export const SECOND = manifest.speed * 1000
export const PACE = 1.3 // metres in one of those seconds
const LARGER = 1.35 // a little over life size, or nobody would find her

// The same weather as the world's own, which can be read ahead here. It has no rules, so a read costs nothing.
const sky = createWorld({ seed: manifest.seed, epoch: EPOCH, signals: ({ drift }) => ({ front: drift('front', 30 * HOUR) }) })
function rainAt(time) {
  const date = almanac((time - EPOCH) / DAY)
  return sky.at(max(EPOCH, floor(time))).signals.front + (date > 155 && date < 200 ? 0.10 : 0)
}
const fair = (day, from, to) => { for (let h = from; h <= to; h++) if (rainAt(EPOCH + day * DAY + h * HOUR) > 0.73) return false; return true }
// Is there a moon to look at this evening?
const moonlit = day => sin(PI * ((almanac(day + 0.9) / (YEAR / 12)) % 1)) > 0.45 && [20, 22].every(h => rainAt(EPOCH + day * DAY + h * HOUR) < 0.68)

// She lives where somebody does: the lit house nearest the pool.
const NEAREST = [0, 2, 1, 3, 5, 4]
const house = lit => NEAREST.find(i => lit[i]) ?? 0
export const homeWidth = (land, h) => (land.t(h.k) * 1.18 + 13) * (0.60 + 0.40 * land.q)
export const homeX = (land, h) => { const m = homeWidth(land, h) * 0.6 + 14; return clamp(land.xAt(h.k, h.s), m, land.W - m) }

// Places are [x, y, pixels to one of her metres]. They keep to banks, field edges and yards.
function map(land, home) {
  const { W, lip, xAt } = land, h = HOUSES[home], side = h.s > 0 ? 1 : -1
  const scale = k => (0.50 * land.t(k) + 5) / 1.6 * LARGER, on = (k, x, drop = k ? 0.06 : -0.03) => [x, lip(k, x) + drop * scale(k), scale(k)]
  // A bank is never straight, and she follows it.
  const bank = (k, a, b) => Array.from({ length: 13 }, (_, i) => on(k, a + (b - a) * i / 12))
  const moon = land.fields[0].moon, w = homeWidth(land, h), x = homeX(land, h), off = side > 0 ? W + 45 : -45
  const dam = side > 0 ? W * 0.77 : W * 0.23, sun = side > 0 ? W * 0.37 : W * 0.24, wait = xAt(2, side * 0.66), edge = clamp(xAt(2, side * 1.09), 34, W - 34)
  const by = moon.x + side * (moon.r + 0.36 * scale(0)), rim = [], m1 = side > 0 ? W - 30 : 30
  for (let k = h.k - 0.5; k > 1.2; k -= 0.6) rim.push(on(k, clamp(xAt(k, side * 1.09), 34, W - 34)))
  return {
    side, edge: m1, bank, rim: rim.filter(p => p[2] <= scale(2)), lane: rim,
    banks: { dam: bank(1, dam, off), terrace: bank(2, edge, wait), sun: bank(0, off, sun), moon: bank(0, off, by) },
    home: on(h.k, x - side * 0.17 * w, 0.07), door: on(h.k, x + side * 0.15 * w, 0.03),
    dam: on(1, dam), terrace: on(2, wait), moon: on(0, by), sun: on(0, sun)
  }
}
// The way from one place to another.
function way(m, from, to) {
  const down = ['home', 'terrace', 'dam', 'sun', 'moon'], a = down.indexOf(from), b = down.indexOf(to), { banks } = m
  if (from === 'door' || to === 'door') return [m[from], m[to]]
  if (a > b) return way(m, to, from).reverse()
  if (from === 'home' && to === 'terrace') return [m.home, ...m.rim, ...banks.terrace]
  const start = from === 'home' ? [m.home, ...m.lane] : from === 'terrace' ? [...banks.terrace].reverse() : []
  // The dam runs out of the picture, round the end of the pool and back along the near bank.
  if (to === 'dam') return [...start, ...[...banks.dam].reverse().filter(p => (p[0] - m.edge) * m.side < 0)]
  return [...(from === 'dam' ? banks.dam : start), ...banks[to]]
}
const legs = p => p.slice(1).map((q, i) => hypot(q[0] - p[i][0], q[1] - p[i][1]) * 2 / (q[2] + p[i][2]))
function along(p, each, d) {
  for (let i = 0; i < each.length; i++) {
    if (d <= each[i] || i === each.length - 1) { const k = clamp(d / (each[i] || 1)); return [0, 1, 2].map(n => p[i][n] + (p[i + 1][n] - p[i][n]) * k) }
    d -= each[i]
  }
}
// She rounds a corner instead of turning on the spot.
const bent = (p, each, L, d) => { const r = min(0.5, d, L - d), a = along(p, each, d - r), b = along(p, each, d), c = along(p, each, d + r); return [0, 1, 2].map(n => (a[n] + b[n] + c[n]) / 3) }

// Her day from five in the morning: where she goes, and when she sets off. Hours run on past midnight.
function outings(day, storm, moved) {
  const late = (name, span = 0.5) => (hash('cat', name, day) - 0.5) * span, list = []
  if (fair(day, 7, 16)) list.push([7.8 + late('a'), 'dam'], [11 + late('b'), 'sun'], [14.3 + late('c'), 'home'])
  else if (moved) list.push([12, 'home'])
  const bright = moonlit(day) && fair(day, 18, 24)
  if (bright) list.push([18 + late('d'), 'moon'], [23.4 + late('e'), fair(day, 23, 27) ? 'dam' : 'home'], [25.84, 'home'])
  else if (fair(day, 18, 27)) list.push([18.6 + late('d'), 'terrace'], [23.7 + late('e'), 'dam'], [25.84, 'home'])
  const all = list.map(([h, to]) => ({ at: EPOCH + day * DAY + h * HOUR, to }))
  if (!storm || storm.start < EPOCH + day * DAY || storm.start >= EPOCH + (day + 1) * DAY) return all
  // In a storm she is indoors until it has nearly blown over.
  return [...all.filter(s => s.at < storm.start), { at: storm.start, to: 'home' }, { at: storm.start + 1.5 * SECOND, to: 'door' }, { at: storm.end - 11 * SECOND, to: 'home' }]
}

const kept = new Map()
function diary({ day, state, active }, land) {
  const storm = active.find(e => e.type === 'storm'), noon = EPOCH + day * DAY + 12 * HOUR
  const key = [day, land.W, storm?.start, state.houses.map(h => +h.lit + '/' + (h.since >= day - 1 ? h.since : ''))].join()
  if (kept.has(key)) return kept.get(key)
  // Households come and go at noon. Undo that for the days before.
  const undone = since => state.houses.map(h => h.since > since && h.since > 0 ? !h.lit : h.lit)
  const homes = [house(undone(day - 2)), house(undone(day - 1)), house(undone(day))]
  const list = [{ place: 'home', home: homes[0], a: -Infinity, b: EPOCH + (day - 1) * DAY + 4 * HOUR }]
  for (const d of [day - 1, day]) for (const { at, to } of outings(d, storm, homes[d - day + 1] !== homes[d - day + 2])) {
    const last = list.at(-1), home = homes[d - day + (at >= EPOCH + d * DAY + 12 * HOUR ? 2 : 1)]
    if (last.place === to && last.home === home) continue
    const a = max(at, last.b + 2 * SECOND), from = map(land, last.home), into = map(land, home)
    // A cat whose people have left walks over to the neighbours.
    const over = () => [...way(from, last.place, 'dam'), ...from.bank(1, from.dam[0], into.dam[0]), ...way(into, 'dam', to)]
    const path = last.home === home ? way(into, last.place, to) : over()
    const each = legs(path), L = each.reduce((x, y) => x + y, 0), rise = naps(last.place) ? 3.2 : 1.1, walk = max(1.2, L / PACE + 0.6)
    list.push({ place: to, home, a, path, each, L, rise, walk, b: a + (rise + walk + 1.1) * SECOND })
  }
  if (kept.size > 12) kept.clear()
  kept.set(key, list)
  return list
}
const naps = place => place === 'home'
const turn = (a, b, k) => a + (((b - a) % (2 * PI) + 3 * PI) % (2 * PI) - PI) * k
const FACE = { home: s => s > 0 ? 0.35 : PI - 0.35, door: () => 0, dam: s => s > 0 ? PI - 0.4 : 0.4, terrace: s => s > 0 ? PI - 0.4 : 0.4, sun: s => s > 0 ? PI - 0.55 : 0.55, moon: s => s > 0 ? PI - 0.35 : 0.35 }

// How she holds herself when she has settled somewhere.
function settled(stay, time, land) {
  const m = map(land, stay.home), [x, y, s] = m[stay.place], since = (time - stay.b) / SECOND, q = { x, y, s, face: FACE[stay.place](m.side), S: 1, L: 0, C: 0, look: 0, t: time / SECOND % 86400, shown: stay.place === 'door' ? 0 : 1 }
  const beat = time / SECOND / 13, n = floor(beat), u = beat - n, pick = i => hash('mood', stay.place, i), swing = (f, last = 0.09) => { const k = smooth(0, last, u); return f(pick(n - 1)) * (1 - k) + f(pick(n)) * k }
  const fresh = smooth(1, 3, since), soft = (a, b) => smooth(a, a + 0.05, u) * (1 - smooth(b - 0.05, b, u))
  if (stay.place === 'home') { q.C = smooth(3, 5, since); q.L = smooth(1.5, 2.6, since) * (1 - q.C); q.S = 1 - q.L - q.C; return q }
  // By day she lies in the sun. Otherwise she sits, looks about, and washes a paw now and then.
  const lie = swing(v => +(stay.place === 'sun' ? v < 0.75 : v < 0.2)) * fresh
  q.L = lie; q.S = 1 - lie
  q.look = swing(v => (v * 7.3 % 1 - 0.5) * 1.1, 0.05) * fresh * (stay.place === 'moon' ? 0.4 : 1) * m.side
  const mood = pick(n)
  if (mood > 0.72) { q.lick = soft(0.25, 0.75) * q.S * fresh; q.nod = q.lick * (0.55 + 0.35 * sin(q.t * 3.2)) }
  // And sometimes she puts a paw to the moon.
  if (stay.place === 'moon' && mood > 0.2 && mood < 0.52) { const r = (u - 0.4) * 13 / 2.6; if (r > 0 && r < 1) { q.reach = sin(PI * r) ** 0.7 * fresh; q.nod = 0.5 * q.reach } if (r > 0.5 && r < 2.6) q.ring = (r - 0.5) / 2.1 }
  return q
}

/** Where she is and how she holds herself. `still` is for visitors who have asked for no motion. */
export function catAt(frame, land, still = false) {
  const { time } = frame, list = diary(frame, land)
  let i = list.length - 1
  while (i && list[i].a > time) i--
  const stay = list[i], last = list[i - 1]
  if (still) { const q = settled(time < stay.b ? last : stay, time, land); return { ...q, S: +(q.S >= 0.5), L: +(q.L > 0.5), C: +(q.S < 0.5 && q.L <= 0.5), t: 0, lick: 0, nod: 0, reach: 0, ring: 0, look: 0 } }
  if (time >= stay.b) return settled(stay, time, land)
  const was = settled(last, stay.a, land), u = (time - stay.a) / SECOND, { path, each, L, rise, walk } = stay
  const q = { ...was, ring: was.ring && was.ring + u / 2.1 < 1 ? was.ring + u / 2.1 : 0, t: time / SECOND % 86400 }, up = smooth(0, 1.1, u), drop = 1 - smooth(0, 0.5, u)
  q.L *= 1 - up; q.C *= 1 - up; q.S *= 1 - up; q.look *= 1 - up; q.lick = (was.lick ?? 0) * drop; q.nod = (was.nod ?? 0) * drop; q.reach = (was.reach ?? 0) * drop
  if (rise > 2) q.bow = sin(PI * clamp((u - 1.1) / 2)) ** 0.8 * (u > 1.1 && u < 3.1)
  const heading = d => { const a = bent(path, each, L, max(0, d - 0.15)), b = bent(path, each, L, min(L, d + 0.15)); return atan2((b[1] - a[1]) * 2.2, b[0] - a[0]) }
  const v = u - rise
  if (v > 0) {
    // She sets off and slows down over the better part of a second.
    const w = min(v, walk), e = 0.6, gone = w < e ? w * w / (2 * e) : w > walk - e ? walk - e - (walk - w) ** 2 / (2 * e) : w - e / 2, d = L * clamp(gone / (walk - e)), p = bent(path, each, L, d)
    Object.assign(q, { x: p[0], y: p[1], s: p[2], gone: d, go: smooth(0, 0.5, w) * (1 - smooth(walk - 0.5, walk, w)), face: turn(was.face, heading(d), smooth(0, 0.7, w)) })
  }
  const end = settled(stay, stay.b, land), down = smooth(0, 1, u - rise - walk)
  q.S += down * end.S; q.face = turn(q.face, end.face, smooth(0, 0.8, u - rise - walk))
  // Through the door and out again.
  q.shown = stay.place === 'door' ? 1 - smooth(0.45, 0.95, v / walk) : last.place === 'door' ? smooth(0.05, 0.55, v / walk) : 1
  return q
}

// Her poses, in metres, [forward, up]: hips, chest, head, fore paws, hind paws, three points of the tail,
// then how deep she is at the hips, the waist and the chest.
const POSE = {
  stand: [[-.125, .205], [.10, .205], [.205, .285], [.10, 0], [-.135, 0], [-.255, .25], [-.315, .33], [-.285, .42], .066, .058, .066],
  sit: [[-.055, .095], [.045, .205], [.085, .335], [.085, 0], [.01, 0], [-.19, .022], [-.265, .018], [-.33, .04], .088, .075, .066],
  lie: [[-.10, .078], [.085, .078], [.165, .135], [.15, .012], [-.03, .012], [-.19, .03], [-.13, .012], [-.02, .012], .080, .078, .072],
  curl: [[-.07, .078], [.045, .07], [.105, .058], [.06, .02], [0, .02], [-.13, .03], [-.03, .014], [.09, .018], .082, .088, .074],
  bow: [[-.135, .215], [.07, .105], [.165, .12], [.215, 0], [-.15, 0], [-.23, .30], [-.25, .40], [-.20, .47], .064, .056, .060],
  crouch: [[-.105, .135], [.09, .125], [.20, .165], [.11, 0], [-.09, 0], [-.23, .09], [-.33, .07], [-.41, .09], .070, .064, .064],
  air: [[-.14, .20], [.11, .215], [.215, .285], [.26, .09], [-.31, .07], [-.28, .22], [-.40, .25], [-.50, .30], .062, .056, .062]
}
export const STRIDE = .36
// A paw on its way: on the ground it stays put while she passes over it.
function paw(u) {
  const D = .62; u -= floor(u)
  if (u < D) return [STRIDE * (D / 2 - u), 0]
  const v = (u - D) / (1 - D)
  return [STRIDE * D * (v * v * (3 - 2 * v) - .5), sin(PI * v)]
}
function capsule(p, a, ra, b, rb) {
  const d = hypot(b[0] - a[0], b[1] - a[1]), t = atan2(b[1] - a[1], b[0] - a[0])
  if (d <= abs(ra - rb) + 1e-6) { const [c, r] = ra > rb ? [a, ra] : [b, rb]; p.moveTo(c[0] + r, c[1]); p.arc(c[0], c[1], r, 0, 7); return }
  const f = acos((ra - rb) / d)
  p.moveTo(a[0] + ra * cos(t + f), a[1] + ra * sin(t + f)); p.arc(a[0], a[1], ra, t + f, t - f + 2 * PI); p.arc(b[0], b[1], rb, t - f, t + f); p.closePath()
}
/** Draws her at q.x, q.y, q.s pixels to the metre. face: 0 goes right, a quarter turn towards us, a half turn left. look: how far her
    head is turned from that. S sitting, L lying, C curled up, the rest standing. gone: metres walked. lick: a paw at her mouth.
    far: seen from so far off that her head, ears and tail need a little help. */
export function drawCat(g, q, ink) {
  const { face = 0, look = 0, S = 0, L = 0, C = 0, bow = 0, crouch = 0, air = 0, go = 0, gone = 0, nod = 0, t = 0, reach = 0, lick = 0, far = 0 } = q
  const rest = clamp(1 - S - L - C), stand = rest * (1 - air) * (1 - crouch)
  const mix = [[POSE.sit, S], [POSE.lie, L], [POSE.curl, C], [POSE.air, rest * air], [POSE.crouch, rest * (1 - air) * crouch], [POSE.bow, stand * bow], [POSE.stand, stand * (1 - bow)]]
  const [hip, chest, head, fore, hind, t1, t2, t3, rh, rw, rc] = POSE.stand.map((v, j) => v.length ? [0, 1].map(n => mix.reduce((a, [p, k]) => a + p[j][n] * k, 0)) : mix.reduce((a, [p, k]) => a + p[j] * k, 0))
  const ph = gone / STRIDE, down = L + C, cf = cos(face), sf = sin(face), ch = cos(face + look), sh = sin(face + look)
  const bob = .007 * sin(ph * 4 * PI) * go; hip[1] += bob; chest[1] -= bob; head[1] += .005 * sin(ph * 4 * PI + 1) * go - nod * .06; head[0] += nod * .045 + .012 * far; head[1] -= .035 * far
  // Forward, up and to her left become across and up. What is nearer to us sits a little lower.
  const at = (f, up, left = 0) => [f * cf + left * sf, up - .14 * (f * sf - left * cf)]
  const H = at(head[0], head[1]), on = (f, up, left = 0) => [H[0] + f * ch + left * sh, H[1] + up]
  const hips = at(...hip), breast = at(...chest), waist = at((hip[0] + chest[0]) / 2 - .012 * S, (hip[1] + chest[1]) / 2 + .012 * (rest + S))
  const legs = [[1, 1, 0], [1, 0, .25], [-1, 1, .5], [-1, 0, .75]].map(([side, back, off]) => {
    const near = side * cf < 0 || (side > 0 && abs(cf) < 1e-6), [z, up] = paw(ph + off), [f, y] = back ? hind : fore, [bf, by] = back ? hip : chest, mine = !back && side < 0
    let end = [f + z * go + (mine ? reach * .14 : 0), y + .016 + .045 * up * go + (mine ? reach * .07 : 0)]
    if (mine && lick) end = [end[0] + (head[0] + .045 - end[0]) * lick, end[1] + (head[1] - .055 - end[1]) * lick]
    const from = [bf + (back ? 0 : .012), by - (back ? .01 : .02)], mid = [(from[0] + end[0]) / 2 + (back ? -.028 * (1 - S) * (1 - down) : .012 * (1 - S) + .03 * lick * mine), (from[1] + end[1]) / 2 + .005 - .03 * lick * mine]
    return { near, back, from: at(...from, side * .032), mid: at(...mid, side * .04), end: at(...end, side * .038), toe: at(end[0] + .016, end[1] - .002, side * .038) }
  })
  const leg = (p, l, w) => { capsule(p, l.from, (l.back ? .042 : .031) + w, l.mid, .021 + w); capsule(p, l.mid, .021 + w, l.end, .0155 + w); capsule(p, l.end, .0155 + w, l.toe, .014 + w) }
  const ears = (p, w) => { for (const e of [-1, 1]) {
    const a = on(-.006, .03, e * .034 - .016), b = on(-.006, .03, e * .034 + .016), c = on(-.012, .086 + .024 * far, e * (.042 + .02 * far)), m = (a[0] + b[0]) / 2 + .012 * far * e * abs(sh), half = max(.014, abs(b[0] - a[0]) / 2) + .006 * far + w * 1.3, y = a[1] - .016
    p.moveTo(m + half, y); p.quadraticCurveTo(m + half * .9, c[1] - .03, c[0], c[1] + w * 2); p.quadraticCurveTo(m - half * .8, c[1] - .024, m - half, y); p.closePath()
  } }
  const nose = on(.047, -.016), ball = (p, c, rx, ry) => { p.moveTo(c[0] + rx, c[1]); p.ellipse(c[0], c[1], rx, ry, 0, 0, 7) }
  const sway = .02 * sin(t * .7) + .012 * sin(t * .43 + 2), curve = [at(hip[0] - .06, hip[1] + .02 * (1 - down)), at(...t1), at(t2[0], t2[1] + sway * .3 * rest, -.02 * S), at(t3[0], t3[1] + abs(sway) * .5, sway * (rest + S) * 1.5 - .03 * S)]
  const tail = (p, w) => { w += .009 * far; let a = curve[0]; for (let i = 1; i <= 9; i++) { const u = i / 9, v = 1 - u, c = [0, 1].map(n => v * v * v * curve[0][n] + 3 * v * v * u * curve[1][n] + 3 * v * u * u * curve[2][n] + u * u * u * curve[3][n]); capsule(p, a, .0196 - .0006 * i + w, c, .019 - .0006 * i + w); a = c } }
  const body = (p, w) => {
    capsule(p, hips, rh + w, waist, rw + w); capsule(p, waist, rw + w, breast, rc + w); capsule(p, breast, rc * .86 + w, [H[0] - .012 * cf, H[1] - .012], .046 + w)
    if (S > .02) capsule(p, at(hip[0] + .025 * S, .075), .078 * S + w, at(hip[0] + .085 * S, .05), .05 * S + w)
    ball(p, H, .054 + .016 * far + w, .047 + .012 * far + w); ball(p, nose, .025 + w, .02 + w); ears(p, w)
  }
  g.save(); g.translate(q.x, q.y); g.scale(q.s, -q.s); if (q.pitch) { g.translate(0, .17); g.rotate(q.pitch * (cf < 0 ? -1 : 1)); g.translate(0, -.17) }
  const fill = (color, draw) => { if (!color) return; const p = new Path2D(); draw(p); g.fillStyle = color; g.fill(p) }
  const k = ink.line ?? 0, all = C < .7, front = smooth(-.55, -.1, sf), face_ = sh > -.3, behind = down < .5
  if (k) fill(ink.key, p => { tail(p, k); if (all) for (const l of legs) leg(p, l, k); body(p, k) })
  fill(ink.far, p => { if (all) for (const l of legs) if (!l.near) leg(p, l, 0) })
  fill(ink.fur, p => { if (behind) tail(p, 0); if (all) for (const l of legs) if (l.near) leg(p, l, 0); body(p, 0) })
  // White paws, bib and chin.
  fill(ink.white, p => {
    if (all) for (const l of legs) capsule(p, [l.end[0], l.end[1] + .006], .0145, l.toe, .0135)
    if (front > .05 && C < .9) { const b = front * (1 - C), a = at(chest[0] + rc * .52, chest[1] - .035), c = on(.02, -.05); capsule(p, a, .031 * b, [(a[0] + c[0]) / 2 + .004 * cf, (a[1] + c[1]) / 2 + .012], .027 * b) }
    if (face_) ball(p, on(.05, -.021), .019, .0135)
  })
  if (ink.eye && face_ && C < .5) fill(ink.eye, p => { for (const e of [-1, 1]) if (.044 * sh - e * .022 * ch > -.012) ball(p, on(.044, .005, e * .022), .0085, .0085 * (1 - .85 * (q.shut ?? 0))) })
  if (!behind) { if (k) fill(ink.key, p => tail(p, k * .8)); fill(ink.fur, p => tail(p, 0)) }
  g.restore()
}
