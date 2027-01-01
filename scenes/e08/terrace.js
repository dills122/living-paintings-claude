import * as THREE from 'three'
import { HOUSES } from './world.js'

export const POOL = 10.6 // radius of the water
export const RING = 14.6 // radius of the house fronts
export const EAVES = 0.78 // share of a front below its gable
const DEPTH = 2.5
export const QUAY = 18.2 // where the paving gives out into the sea

const jitter = i => {
  const s = Math.sin(i * 91.7 + 4.2) * 43758.5453
  return s - Math.floor(s)
}

// `reach` is half the terrace's sweep in radians. Narrow screens use a shallower arc
// and `stretch` the houses upward, so their fronts keep enough room to show a stain.
export const layHouses = (reach, stretch = 1) => Array.from({ length: HOUSES }, (_, i) => {
  const a = ((i + 0.5) / HOUSES * 2 - 1) * reach
  const half = reach / HOUSES
  const at = angle => [RING * Math.sin(angle), -RING * Math.cos(angle)]
  // Low at the back and tall at the horns, so the roofs cup the sky.
  const height = stretch * (9.3 + 3.9 * Math.pow(Math.abs(a) / reach, 1.8) + (jitter(i) - 0.5) * 1.3)
  return { a, left: at(a - half), right: at(a + half), out: [Math.sin(a), -Math.cos(a)], height }
})

export function terraceGeometry(houses) {
  const position = [], uv = [], house = [], kind = [], tall = [], index = []
  const face = (points, uvs, i, k) => {
    const base = position.length / 3
    points.forEach((p, n) => { position.push(...p); uv.push(...uvs[n]); house.push(i); kind.push(k); tall.push(houses[i].height) })
    for (let n = 1; n < points.length - 1; n++) index.push(base, base + n, base + n + 1)
  }
  houses.forEach(({ left: l, right: r, out: [ox, oz], height: h }, i) => {
    const e = h * EAVES, m = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]
    const back = ([x, z]) => [x + ox * DEPTH, z + oz * DEPTH]
    const L = back(l), R = back(r), M = back(m), q = [[0, 0], [1, 0], [1, 1], [0, 1]]
    face([[l[0], 0, l[1]], [r[0], 0, r[1]], [r[0], e, r[1]], [m[0], h, m[1]], [l[0], e, l[1]]],
      [[0, 0], [1, 0], [1, EAVES], [0.5, 1], [0, EAVES]], i, 0)
    face([[l[0], 0, l[1]], [L[0], 0, L[1]], [L[0], e, L[1]], [l[0], e, l[1]]], q, i, 1)
    face([[r[0], 0, r[1]], [R[0], 0, R[1]], [R[0], e, R[1]], [r[0], e, r[1]]], q, i, 1)
    face([[l[0], e, l[1]], [L[0], e, L[1]], [M[0], h, M[1]], [m[0], h, m[1]]], q, i, 2)
    face([[r[0], e, r[1]], [R[0], e, R[1]], [M[0], h, M[1]], [m[0], h, m[1]]], q, i, 2)
    face([[L[0], 0, L[1]], [R[0], 0, R[1]], [R[0], e, R[1]], [M[0], h, M[1]], [L[0], e, L[1]]],
      [[0, 0], [1, 0], [1, EAVES], [0.5, 1], [0, EAVES]], i, 1)
    // A plain chimney on some roofs, set back along the ridge.
    if (jitter(i + 11) < 0.42 || i === (HOUSES - 1) / 2) return
    const side = jitter(i + 30) > 0.5 ? 1 : -1
    const c = [m[0] + ox * 1.4 + oz * 0.55 * side, m[1] + oz * 1.4 - ox * 0.55 * side]
    const w = 0.19, y0 = e, y1 = h + 0.6 + jitter(i + 60) * 0.5
    const corner = [[-w, -w], [w, -w], [w, w], [-w, w]].map(([x, z]) => [c[0] + x, c[1] + z])
    for (let n = 0; n < 4; n++) {
      const a = corner[n], b = corner[(n + 1) % 4]
      face([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], q, i, 1)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aHouse', new THREE.Float32BufferAttribute(house, 1))
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1))
  g.setAttribute('aTall', new THREE.Float32BufferAttribute(tall, 1))
  g.setIndex(index)
  return g
}

const flat = (inner, outer, y) => {
  const g = new THREE.RingGeometry(inner, outer, 160, 6)
  g.rotateX(-Math.PI / 2)
  g.translate(0, y, 0)
  return g
}
const wall = (radius, y0, y1) => {
  const g = new THREE.CylinderGeometry(radius, radius, y1 - y0, 160, 1, true)
  g.translate(0, (y0 + y1) / 2, 0)
  return g
}
export const LIP = 0.34
export const groundGeometries = () => [
  flat(POOL + 0.9, QUAY + 1.2, 0), flat(POOL, POOL + 0.9, LIP), wall(POOL, -0.3, LIP), wall(POOL + 0.9, 0, LIP)
]
export const waterGeometry = () => {
  const g = new THREE.CircleGeometry(POOL + 0.02, 160)
  g.rotateX(-Math.PI / 2)
  g.translate(0, -0.12, 0)
  return g
}
