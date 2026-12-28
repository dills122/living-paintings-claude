import * as THREE from 'three'
import { ARCHES } from './world.js'

export const R = 22, WALL = 7.5, KX = 0, STACK = 30
export const SPAN = 8.8, TALL = 30

export function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function merge(parts) {
  let count = 0, tris = 0
  const flat = parts.map(({ geo, tint = [1, 1, 1], index = 0, local }) => {
    const g = geo.index ? geo.toNonIndexed() : geo
    count += g.attributes.position.count
    return { g, tint, index, local }
  })
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3)
  const col = new Float32Array(count * 3), idx = new Float32Array(count)
  let o = 0
  for (const { g, tint, index, local } of flat) {
    if (!g.attributes.normal) g.computeVertexNormals()
    pos.set(g.attributes.position.array, o * 3)
    nor.set(g.attributes.normal.array, o * 3)
    for (let i = 0; i < g.attributes.position.count; i++) {
      col.set(local ? [local[i], tint[1], 0] : tint, (o + i) * 3)
      idx[o + i] = index
    }
    o += g.attributes.position.count
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  out.setAttribute('tint', new THREE.BufferAttribute(col, 3))
  out.setAttribute('idx', new THREE.BufferAttribute(idx, 1))
  return out
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler()
export function place(geo, x, y, z, ry = 0, rx = 0, rz = 0, s = 1) {
  Q.setFromEuler(E.set(rx, ry, rz, 'YXZ'))
  return geo.applyMatrix4(M.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(s, s, s)))
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0)
export const rod = (r0, r1, h, n = 7) => new THREE.CylinderGeometry(r1, r0, h, n).translate(0, h / 2, 0)

// A bar between two points.
export function bar(a, b, r = 0.12, n = 5) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A)
  const g = new THREE.CylinderGeometry(r, r, d.length(), n)
  Q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())
  return g.applyMatrix4(M.compose(A.add(B).multiplyScalar(0.5), Q, new THREE.Vector3(1, 1, 1)))
}

export function gable(w, h, d, roof, over = 0.7) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h); s.lineTo(0, h + roof); s.lineTo(w / 2, h); s.lineTo(w / 2, 0)
  const body = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2)
  const k = roof / (w / 2), t = 0.35, e = w / 2 + over
  const r = new THREE.Shape()
  r.moveTo(-e, h - over * k); r.lineTo(0, h + roof); r.lineTo(e, h - over * k)
  r.lineTo(e, h - over * k + t); r.lineTo(0, h + roof + t); r.lineTo(-e, h - over * k + t)
  const top = new THREE.ExtrudeGeometry(r, { depth: d + 2 * over, bevelEnabled: false }).translate(0, 0, -d / 2 - over)
  return [body, top]
}

// The viaduct starts near the right edge and curves away over the fen.
export const line = (() => {
  const out = []
  let x = 96, z = -30
  for (let i = 0; i <= ARCHES + 1; i++) {
    const a = (44 - 14 * i / (ARCHES - 1)) * Math.PI / 180   // eases round so every arch stays open to us
    out.push({ x, z, a })
    x -= SPAN * Math.cos(a); z -= SPAN * Math.sin(a)
  }
  return out
})()

export function viaduct() {
  const parts = []
  for (let i = 0; i < ARCHES; i++) {
    const { x, z, a } = line[i]
    const far = Math.min(1, Math.max(0, (i - 14) / 14)), deep = 2.8 - 1.8 * far  // slimmer far off, so the arches stay open
    const s = new THREE.Shape()
    // Open arches below, blind arches above, so a gale's stripe has a whole wall to show on.
    const half = SPAN / 2 + 0.05, open = 2.9 + 0.4 * far, low = 10.4, sill = 19.4, high = 22.6
    s.moveTo(-half, 0); s.lineTo(-half, TALL); s.lineTo(half, TALL); s.lineTo(half, 0)
    s.lineTo(open, 0); s.lineTo(open, low)
    s.absarc(0, low, open, 0, Math.PI, false)
    s.lineTo(-open, 0); s.lineTo(-half, 0)
    const upper = new THREE.Path()
    upper.moveTo(open, sill); upper.lineTo(open, high); upper.absarc(0, high, open, 0, Math.PI, false); upper.lineTo(-open, sill); upper.lineTo(open, sill)
    s.holes.push(upper)
    const g = new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false, curveSegments: 14 }).translate(-SPAN / 2, 0, -deep / 2)
    // Remember each point's place along its own arch, so a band can end in toothed brick.
    const lay = (geo, shade = 1) => {
      const flat = geo.index ? geo.toNonIndexed() : geo, p = flat.attributes.position
      const local = Float32Array.from({ length: p.count }, (_, n) => p.getX(n))
      parts.push({ geo: place(flat, x, 0, z, -a), index: i, local, tint: [0, shade, 0] })
    }
    lay(g)
    lay(new THREE.BoxGeometry(2 * open, high + open - sill, deep * 0.55).translate(-SPAN / 2, (sill + high + open) / 2, 0), 0.62)
    lay(new THREE.BoxGeometry(1.0, TALL, deep + 1).translate(-0.55, TALL / 2, 0))   // pilaster between days
    for (const [y, h, d] of [[sill - 0.3, 0.5, deep + 1.1], [TALL - 1.7, 0.5, deep + 1.3], [TALL - 0.35, 0.5, deep + 1.2]]) {
      lay(new THREE.BoxGeometry(SPAN + 0.1, h, d).translate(-SPAN / 2, y, 0))
    }
  }
  return merge(parts)
}

export function drum() {
  const p = [[R + 0.9, 0], [R + 0.9, 0.8], [R + 0.35, 0.9], [R, WALL - 1.1], [R + 0.45, WALL - 1], [R + 0.45, WALL - 0.35], [R + 0.2, WALL - 0.3], [R + 0.2, WALL + 0.55], [R - 0.5, WALL + 0.55], [R - 0.5, WALL]]
  const pts = []
  for (let i = 0; i < p.length - 1; i++) {           // split rings so edges stay hard
    pts.push([p[i], p[i + 1]])
  }
  return merge(pts.map(([a, b]) => ({ geo: new THREE.LatheGeometry([new THREE.Vector2(...a), new THREE.Vector2(...b)], 144) })))
}

export function buttresses() {
  const parts = []
  for (let k = 0; k < 12; k++) {
    for (const off of [-0.5 + 0.17, 0.5 - 0.17]) {
      const a = (k + 0.5 + off * 0.0 + (off < 0 ? -0.13 : 0.13)) * Math.PI / 6
      const s = new THREE.Shape()
      s.moveTo(-0.5, 0); s.lineTo(2.3, 0); s.lineTo(1.7, 2.6); s.lineTo(0.35, WALL - 1.2); s.lineTo(-0.5, WALL - 1.2)
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false }).translate(R, 0, -0.45)
      parts.push({ geo: place(g, 0, 0, 0, Math.PI / 2 - a), tint: [1, 1, 1] })
    }
  }
  return merge(parts)
}

export function chimney() {
  const s = [[3.6, 0], [3.6, 3.2], [2.9, 3.6], [2.0, STACK - 3], [2.45, STACK - 2.4], [2.45, STACK - 1.5], [2.1, STACK - 1.2], [2.1, STACK]]
  const parts = []
  for (let i = 0; i < s.length - 1; i++) {
    parts.push({ geo: new THREE.LatheGeometry([new THREE.Vector2(...s[i]), new THREE.Vector2(...s[i + 1])], 28).translate(0, WALL, 0) })
  }
  return merge(parts)
}

export function person(tool = '', lean = 0) {
  const c = [0.55, 0.5, 0.45], parts = []
  const add = (geo, tint = c) => parts.push({ geo, tint })
  add(rod(0.17, 0.15, 0.95).rotateZ(0.14).translate(0.2, 0, 0))
  add(rod(0.17, 0.15, 0.95).rotateZ(-0.12).translate(-0.18, 0, 0))
  add(rod(0.3, 0.38, 0.85, 8).rotateX(lean).translate(0, 0.88, 0))
  const hy = 0.88 + 0.98 * Math.cos(lean), hz = 0.98 * Math.sin(lean)
  add(new THREE.SphereGeometry(0.19, 8, 6).translate(0, hy + 0.1, hz), [0.9, 0.65, 0.5])
  add(rod(0.32, 0.3, 0.05, 9).translate(0, hy + 0.18, hz)); add(rod(0.2, 0.16, 0.18, 8).translate(0, hy + 0.2, hz))
  if (tool === 'rake') {
    add(bar([-0.35, 1.6, 0.1], [-0.3, 1.05, 0.7], 0.09)); add(bar([0.35, 1.6, 0.1], [0.1, 1.0, 0.75], 0.09))
    add(bar([-0.9, 1.9, 0.2], [0.9, 0.1, 1.7], 0.05))
  } else if (tool === 'barrow') {
    add(bar([-0.35, 1.55, 0], [-0.35, 0.85, 0.7], 0.09)); add(bar([0.35, 1.55, 0], [0.35, 0.85, 0.7], 0.09))
    add(bar([-0.35, 0.85, 0.6], [-0.25, 0.45, 2.6], 0.05)); add(bar([0.35, 0.85, 0.6], [0.25, 0.45, 2.6], 0.05))
    add(box(0.95, 0.8, 1.1).translate(0, 0.65, 1.7), [1.1, 0.55, 0.35])
    add(new THREE.CylinderGeometry(0.33, 0.33, 0.1, 10).rotateZ(Math.PI / 2).translate(0, 0.33, 2.6))
  } else {
    add(bar([-0.36, 1.6, 0], [-0.5, 0.95, 0.1], 0.09)); add(bar([0.36, 1.6, 0], [0.45, 0.95, 0.15], 0.09))
  }
  return merge(parts)
}

export const rim = x => 26.2 + 2.2 * Math.sin(x * 0.075 + 0.6) + 1.1 * Math.sin(x * 0.21 + 1)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export function height(x, z) {
  const side = smooth(64, 50, Math.abs(x - 2) + 3 * Math.sin(z * 0.2))
  const wall = smooth(0, 1.0, z - rim(x)) * 0.5 + smooth(1.0, 2.4, z - rim(x)) * 0.5
  const lump = 0.12 * Math.sin(x * 0.9 + z * 0.4) * Math.sin(z * 1.1 - x * 0.3)
  const far = Math.min(1, Math.max(0, (Math.hypot(x, z) - 27) / 20))
  return -3.6 * wall * side + lump * far
}

export function ground() {
  const xs = [], zs = []
  for (let i = -110; i <= 110; i++) xs.push(Math.sinh(i / 110 * 4.6) * 34)
  for (let j = 0; j <= 170; j++) { const t = j / 170; zs.push(62 - 86 * t - 3000 * Math.pow(t, 9)) }
  const pos = [], index = []
  for (const z of zs) for (const x of xs) pos.push(x, height(x, z), z)
  const n = xs.length
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i
    index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(index); g.computeVertexNormals()
  return g
}

// A bare tree on the lip. Every twig comes from one fixed seed.
export function tree(x, y, z, size, seed) {
  const r = rng(seed), parts = []
  const grow = (p, dir, len, rad, depth) => {
    let a = p, d = dir
    for (let i = 0; i < 3; i++) {
      d = d.clone().add(new THREE.Vector3((r() - 0.5) * 0.42, (r() - 0.32) * 0.26, (r() - 0.5) * 0.3)).normalize()
      const b = a.clone().addScaledVector(d, len / 3)
      parts.push({ geo: bar(a.toArray(), b.toArray(), rad * (1 - i * 0.16), depth > 3 ? 6 : 4) })
      a = b
      if (depth > 0 && (i > 0 || depth < 4)) {
        const side = d.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6))
        side.z += (r() - 0.5) * 0.7
        grow(a, side.normalize(), len * (0.55 + r() * 0.25), rad * 0.55, depth - 1)
      }
    }
    if (depth > 0) grow(a, d, len * 0.7, rad * 0.62, depth - 1)
  }
  grow(new THREE.Vector3(x, y, z), new THREE.Vector3(0.12, 1, 0), size, size * 0.055, 4)
  return parts
}

export function horse() {
  const c = [0.4, 0.3, 0.22], parts = []
  const add = (geo, tint = c) => parts.push({ geo, tint })
  add(new THREE.CapsuleGeometry(0.42, 1.25, 4, 9).rotateX(Math.PI / 2).translate(0, 1.42, 0))
  add(bar([0, 1.6, 0.75], [0, 2.3, 1.35], 0.24, 7)); add(bar([0, 2.36, 1.25], [0, 2.02, 1.85], 0.15, 7))
  add(bar([0, 1.55, -0.95], [0, 0.8, -1.2], 0.08))
  for (const [lx, lz, k] of [[-0.25, 0.7, 0.18], [0.25, 0.65, -0.12], [-0.25, -0.75, -0.2], [0.25, -0.7, 0.14]]) add(bar([lx, 1.3, lz], [lx, 0, lz + k], 0.11))
  return merge(parts)
}
export function cart() {
  const t = [0.2, 0.13, 0.08], parts = []
  const add = (geo, tint = t) => parts.push({ geo, tint })
  add(box(1.7, 0.75, 2.9).translate(0, 0.95, -3.3)); add(box(1.5, 0.5, 2.6).translate(0, 1.6, -3.3), [0.42, 0.17, 0.1])
  for (const s of [-1, 1]) {
    add(new THREE.TorusGeometry(0.78, 0.09, 5, 18).rotateY(Math.PI / 2).translate(0.98 * s, 0.82, -3.4))
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; add(bar([0.98 * s, 0.82 + 0.75 * Math.sin(a), -3.4 + 0.75 * Math.cos(a)], [0.98 * s, 0.82 - 0.75 * Math.sin(a), -3.4 - 0.75 * Math.cos(a)], 0.05)) }
    add(bar([0.45 * s, 1.25, -2], [0.45 * s, 1.35, 0.6], 0.06))
  }
  return merge(parts)
}

// Once the line is finished a lit train crosses it at night.
export function train() {
  const dark = [0.05, 0.045, 0.05], lit = [2, 1.2, 0.5], cars = []
  for (let i = 0; i < 7; i++) {
    const parts = [], add = (geo, tint = dark) => parts.push({ geo, tint })
    if (i === 0) {
      add(new THREE.CylinderGeometry(1.05, 1.05, 5.4, 10).rotateZ(Math.PI / 2).translate(-0.9, 2.3, 0)); add(box(2.2, 3.6, 2.5).translate(2.7, 0.6, 0))
      add(rod(0.3, 0.42, 1.7).translate(-3, 3, 0)); add(box(7.6, 0.9, 2.2).translate(0, 0.3, 0)); add(box(0.4, 1, 1.4).translate(3.7, 1.7, 0), lit)
    } else {
      add(box(7.8, 2.6, 2.6).translate(0, 0.7, 0)); add(box(8, 0.35, 2.9).translate(0, 3.3, 0))
      for (let w = 0; w < 5; w++) add(box(0.95, 0.95, 2.7).translate(-3 + w * 1.5, 1.7, 0), lit)
    }
    cars.push(merge(parts))
  }
  return cars
}
export function along(distance) {   // a point on the deck, measured in arches from the near end
  const i = Math.min(ARCHES - 1, Math.max(0, Math.floor(distance))), u = distance - i, a = line[i], b = line[i + 1]
  return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, a: a.a + (b.a - a.a) * Math.min(1, Math.max(0, u)) }
}
