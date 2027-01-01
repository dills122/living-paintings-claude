// A cat built from a few numbers. Poses are lists of points in metres on a real-sized cat, and any mix of poses is a pose.
// Points run [left, up, forward] from the spot on the ground under her middle.
const { sin, cos, hypot, PI, floor } = Math
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

// spine: rump, hips, waist, ribs, shoulders, neck. back: which way her back is there. wide, deep: half her width and depth.
// fore, hind: joint, bend and paw of the left leg. tail: root to tip. nod: how far her head hangs. ham: her haunches.
const ring = (deg, r, y) => [r * sin((deg - 45) * PI / 180), y, r * cos((deg - 45) * PI / 180)]
const level = Array(6).fill([0, 1, 0])
const stand = {
  spine: [[0, 0.208, -0.2], [0, 0.205, -0.15], [0, 0.2, -0.045], [0, 0.192, 0.055], [0, 0.205, 0.135], [0, 0.25, 0.2]],
  back: [...level.slice(0, 5), [0, 0.8, -0.6]], wide: [0.03, 0.054, 0.05, 0.054, 0.048, 0.036], deep: [0.036, 0.06, 0.052, 0.064, 0.062, 0.042],
  head: [0, 0.3, 0.245], nod: 0.1, look: 0, fore: [[0.034, 0.17, 0.13], [0.036, 0.075, 0.122], [0.032, 0.012, 0.135]], off: [[0.034, 0.17, 0.13], [0.036, 0.075, 0.122], [0.032, 0.012, 0.135]],
  hind: [[0.038, 0.185, -0.15], [0.045, 0.075, -0.17], [0.04, 0.012, -0.175]], ham: [[0.03, 0.17, -0.145], [0.036, 0.06, 0.05]],
  tail: [[0, 0.215, -0.19], [0, 0.258, -0.3], [0, 0.34, -0.355], [0, 0.43, -0.36], [0, 0.49, -0.315]]
}
export const POSES = {
  stand,
  sit: {
    spine: [[0, 0.05, -0.125], [0, 0.09, -0.092], [0, 0.155, -0.05], [0, 0.216, -0.012], [0, 0.268, 0.018], [0, 0.302, 0.038]],
    back: [[0, 0.5, -1], [0, 0.5, -1], [0, 0.45, -1], [0, 0.4, -1], [0, 0.3, -1], [0, 0.2, -1]], wide: [0.055, 0.088, 0.084, 0.07, 0.056, 0.038], deep: [0.045, 0.082, 0.082, 0.07, 0.056, 0.038],
    head: [0, 0.345, 0.066], nod: 0.05, look: 0, fore: [[0.03, 0.2, 0.045], [0.03, 0.08, 0.066], [0.026, 0.012, 0.085]], off: [[0.03, 0.2, 0.045], [0.03, 0.08, 0.066], [0.026, 0.012, 0.085]],
    hind: [[0.06, 0.08, -0.06], [0.082, 0.06, -0.01], [0.07, 0.012, 0.045]], ham: [[0.06, 0.066, -0.045], [0.038, 0.064, 0.078]],
    tail: [[0, 0.035, -0.13], [0.07, 0.02, -0.2], [0.14, 0.018, -0.14], [0.155, 0.017, -0.03], [0.115, 0.017, 0.055]]
  },
  loaf: {
    spine: [[0, 0.06, -0.205], [0, 0.078, -0.155], [0, 0.084, -0.05], [0, 0.086, 0.045], [0, 0.105, 0.115], [0, 0.155, 0.15]],
    back: [...level.slice(0, 5), [0, 0.7, -0.7]], wide: [0.04, 0.08, 0.082, 0.074, 0.056, 0.036], deep: [0.04, 0.072, 0.076, 0.076, 0.062, 0.038],
    head: [0, 0.205, 0.178], nod: 0.1, look: 0, fore: [[0.036, 0.06, 0.1], [0.042, 0.022, 0.12], [0.03, 0.014, 0.19]], off: [[0.036, 0.06, 0.1], [0.042, 0.022, 0.12], [0.03, 0.014, 0.19]],
    hind: [[0.06, 0.06, -0.12], [0.088, 0.045, -0.07], [0.08, 0.014, -0.03]], ham: [[0.055, 0.06, -0.12], [0.04, 0.058, 0.07]],
    tail: [[0, 0.045, -0.2], [0.08, 0.024, -0.25], [0.145, 0.02, -0.17], [0.155, 0.018, -0.06], [0.125, 0.018, 0.03]]
  },
  curl: { // asleep, nose under her tail
    spine: [ring(-158, 0.086, 0.06), ring(-122, 0.084, 0.078), ring(-72, 0.08, 0.088), ring(-22, 0.08, 0.084), ring(24, 0.084, 0.07), ring(62, 0.09, 0.056)],
    back: level, wide: [0.056, 0.084, 0.088, 0.084, 0.066, 0.044], deep: [0.054, 0.078, 0.087, 0.082, 0.064, 0.044],
    head: ring(96, 0.108, 0.06), nod: 0.3, look: 1.1, fore: [ring(40, 0.09, 0.04), ring(60, 0.06, 0.03), ring(95, 0.06, 0.02)], off: [ring(40, -0.02, 0.04), ring(60, -0.04, 0.03), ring(95, -0.05, 0.02)],
    hind: [ring(-130, 0.06, 0.05), ring(-170, 0.08, 0.04), ring(160, 0.08, 0.02)], ham: [ring(-128, 0.03, 0.055), [0.05, 0.055, 0.06]],
    tail: [ring(-172, 0.125, 0.035), ring(160, 0.145, 0.026), ring(132, 0.15, 0.024), ring(104, 0.158, 0.024), ring(80, 0.15, 0.024)]
  },
  bow: { // the long stretch after a sleep
    ...stand, spine: [[0, 0.232, -0.2], [0, 0.225, -0.148], [0, 0.17, -0.045], [0, 0.115, 0.05], [0, 0.092, 0.125], [0, 0.125, 0.185]],
    head: [0, 0.16, 0.232], nod: -0.1, fore: [[0.038, 0.08, 0.125], [0.042, 0.03, 0.17], [0.036, 0.012, 0.275]], off: [[0.038, 0.08, 0.125], [0.042, 0.03, 0.17], [0.036, 0.012, 0.275]],
    tail: [[0, 0.24, -0.19], [0, 0.31, -0.28], [0, 0.4, -0.3], [0, 0.475, -0.27], [0, 0.52, -0.215]]
  }
}
// Close to whatever she is climbing.
POSES.creep = {
  ...stand, spine: [[0, 0.125, -0.205], [0, 0.128, -0.155], [0, 0.118, -0.045], [0, 0.11, 0.06], [0, 0.118, 0.14], [0, 0.15, 0.205]],
  head: [0, 0.175, 0.25], nod: -0.05, fore: [[0.04, 0.1, 0.13], [0.075, 0.06, 0.13], [0.06, 0.012, 0.165]], off: [[0.04, 0.1, 0.13], [0.075, 0.06, 0.13], [0.06, 0.012, 0.165]],
  hind: [[0.045, 0.11, -0.15], [0.085, 0.07, -0.13], [0.066, 0.012, -0.185]], ham: [[0.036, 0.11, -0.145], [0.036, 0.05, 0.055]],
  tail: [[0, 0.13, -0.185], [0, 0.145, -0.3], [0, 0.18, -0.4], [0, 0.235, -0.47], [0, 0.3, -0.49]]
}
// Sitting up with one paw at her face.
POSES.wash = { ...POSES.sit, head: [-0.012, 0.335, 0.082], nod: 0.5, look: -0.25, off: [[0.032, 0.2, 0.05], [0.05, 0.185, 0.115], [0.02, 0.29, 0.128]] }

const blend = list => {
  const first = list[0][0]
  if (typeof first === 'number') return list.reduce((sum, [v, k]) => sum + v * k, 0)
  return first.map((_, i) => blend(list.map(([v, k]) => [v[i], k])))
}

// A paw on the ground stays where it is while she passes over it. Three paws are always down.
const DOWN = 0.72
const paw = (u, far) => {
  u -= floor(u)
  if (u < DOWN) return [far * (DOWN / 2 - u), 0]
  const v = (u - DOWN) / (1 - DOWN), e = v * v * (3 - 2 * v)
  return [far * DOWN * (e - 0.5), sin(PI * v)]
}

// How she holds herself, as flat-sided pieces. `mix` gives each pose its share. gone: how far she has walked. go: how much of a walk it is.
export function build({ mix, gone = 0, go = 0, tilt = 0, turn = 0, tail = 0, breath = 0, lick = 0 }, sides = 8) {
  const shares = Object.entries(mix).filter(([, k]) => k > 1e-4), sum = shares.reduce((a, [, k]) => a + k, 0)
  const P = {}
  for (const key in stand) P[key] = blend(shares.map(([name, k]) => [POSES[name][key], k / sum]))
  const pieces = [], n = P.spine.length
  const spine = P.spine.map(p => [...p]), FAR = 0.36, ph = gone / FAR, bob = 0.005 * go * sin(ph * 4 * PI)
  spine[1][1] += bob; spine[4][1] -= bob
  const tube = (kind, pts, ups, wide, deep, tone, k = sides) => {
    const rings = pts.map((p, i) => {
      const T = unit(add(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)], -1)), U = unit(add(ups[i], T, -dot(ups[i], T))), A = cross(U, T)
      return Array.from({ length: k }, (_, j) => { const f = 2 * PI * (j + 0.5) / k; return add(add(p, A, wide[i] * sin(f)), U, deep[i] * cos(f)) })
    })
    const faces = []
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < k; j++) faces.push({ p: [rings[i][j], rings[i + 1][j], rings[i + 1][(j + 1) % k], rings[i][(j + 1) % k]], tone: tone(i, cos(2 * PI * (j + 1) / k)) })
    faces.push({ p: [...rings[0]].reverse(), tone: tone(0, 0) }, { p: rings.at(-1), tone: tone(rings.length - 2, 0) })
    pieces.push({ kind, faces })
  }
  const ball = (kind, c, [A, U, F], [a, b, d], tone, lon = sides, lat = 4) => {
    const at = (i, j) => { const t = PI * i / lat, f = 2 * PI * (j + 0.5) / lon; return add(add(add(c, A, a * sin(t) * sin(f)), U, b * cos(t)), F, d * sin(t) * cos(f)) }
    const faces = []
    for (let i = 0; i < lat; i++) for (let j = 0; j < lon; j++) faces.push({ p: i === 0 ? [at(0, 0), at(1, j), at(1, j + 1)] : i === lat - 1 ? [at(i, j), at(lat, 0), at(i, j + 1)] : [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], tone })
    pieces.push({ kind, faces })
  }
  const asleep = (mix.curl ?? 0) > 0.6 * sum // curled up, she hides her white front
  const up = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], fur = () => 0
  tube('body', spine, P.back, P.wide.map((w, i) => w * (1 + (i > 0 && i < 4 ? breath : 0))), P.deep.map((w, i) => w * (1 + (i > 0 && i < 4 ? breath : 0))), (i, high) => i > 2 && high < -0.3 && !asleep ? 1 : 0)
  for (const s of [1, -1]) ball('ham', [P.ham[0][0] * s, P.ham[0][1], P.ham[0][2]], up, P.ham[1], 0, 6, 4)
  // Hind left, fore left, hind right, fore right: the order cats walk in.
  for (const [s, leg, off] of [[1, P.hind, 0], [1, P.fore, 0.25], [-1, P.hind, 0.5], [-1, P.off, 0.75]]) {
    const [z, lift] = paw(ph + off, FAR), m = ([a, b, c]) => [a * s, b, c], top = m(leg[0]), foot = add(m(leg[2]), [0, 0.035 * lift * go, z * go])
    if (leg === P.off) foot[1] += 0.02 * lick
    const knee = add(m(leg[1]), [0, 0.012 * lift * go, z * go * (leg === P.hind ? 0.3 : 0.55) + 0.02 * lift * go])
    tube('leg', [top, knee, add(foot, [0, 0.006, 0])], [[0, 0, 1], [0, 0, 1], [0, 0, 1]], leg === P.hind ? [0.03, 0.019, 0.015] : [0.024, 0.018, 0.015], leg === P.hind ? [0.034, 0.02, 0.015] : [0.026, 0.018, 0.015], i => i, 5)
    ball('paw', add(foot, [0, 0.002, 0.01]), up, [0.018, 0.014, 0.026], 1, 5, 3)
  }
  // Her head on its own little axes, turned and tipped.
  const yaw = P.look + turn, nod = P.nod + tilt, F = [sin(yaw) * cos(nod), -sin(nod), cos(yaw) * cos(nod)], A = [cos(yaw), 0, -sin(yaw)], U = cross(F, A), H = add(P.head, [0, 0.004 * go * sin(ph * 4 * PI + 1) - 0.008 * lick, 0])
  const on = (a, b, c) => add(add(add(H, A, a), U, b), F, c)
  tube('neck', [spine[4], spine[5], on(0, -0.012, -0.014)], [P.back[4], P.back[5], U], [0.046, 0.037, 0.034], [0.05, 0.038, 0.034], (i, high) => high < -0.3 ? 1 : 0)
  ball('head', H, [A, U, F], [0.06, 0.051, 0.054], 0, sides, 5)
  ball('chin', on(0, -0.018, 0.042), [A, U, F], [0.029, 0.021, 0.024], 1, 6, 3)
  for (const s of [1, -1]) {
    const tip = on(0.045 * s, 0.097, -0.006), a = on(0.004 * s, 0.041, 0.012), b = on(0.06 * s, 0.016, 0.008), c = on(0.032 * s, 0.03, -0.03)
    const faces = [[a, b, tip], [b, c, tip], [c, a, tip]].map(p => ({ p: s > 0 ? p.reverse() : p, tone: 0 }))
    pieces.push({ kind: 'ear', faces })
  }
  const T = P.tail.map((p, i) => add(p, [tail * i * i * 0.006, 0, 0])), thin = [0.02, 0.019, 0.018, 0.017, 0.012]
  tube('tail', T, T.map(() => [0.3, 0.2, 1]), thin, thin, fur, 5)
  return pieces
}
