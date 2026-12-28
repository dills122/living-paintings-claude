// The fixed part of the picture, as a list of strokes on the shared picture plane.
import { FACADE_Y, hasher, project as flat } from './geometry.js'

export const hex = c => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255]
const clamp01 = v => Math.max(0, Math.min(1, v))
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

const WALLS = [0xf0c3a6, 0xf2d08c, 0xf6e4c4, 0xe9a994, 0xc4d3dc, 0xf4d9b0, 0xeec0b4, 0xf7ead2]
const ROOFS = [0xd9805c, 0xc96a50, 0xe39a70, 0xb65f58, 0xd08a78]
const AWNINGS = [0xcf6a5c, 0xf4ead6, 0x6b9fa3, 0xe3b362]

export function town(seed) {
  const h = hasher(seed + '/town')
  let n = 0
  const r = () => h(n++, 7, 3)
  const out = []
  // Each stroke remembers its place, so the tower can throw its shadow on walls and roofs too.
  // kind -1 is sky and water, 0 is masonry, 1 to 2 a window, 3 to 4 an arcade; the fraction decides who lights up when.
  let place = [0, 0, -999], kind = -1
  const project = (x, y, z = 0) => { place = [x, y, z]; return flat(x, y, z) }
  const seg = (a, b, w, color, alpha = .95, wob = .07) =>
    out.push([a[0], a[1], b[0], b[1], w, ...color.map(v => v + (r() - .5) * wob), r(), alpha, ...place, kind])
  const around = (x, y, len, w, ang, color, alpha, wob) => {
    const c = Math.cos(ang) * len, s = Math.sin(ang) * len
    seg([x - c, y - s], [x + c, y + s], w, color, alpha, wob)
  }

  // A thin first coat, so no bare ground shows through the sky.
  const mark = n
  n = 1e6
  for (let j = 0; j < 22; j++) for (let i = 0; i < 26; i++) {
    const Y = .43 + j * .024
    around(-1.35 + i * .108 + .05 * (j % 2), Y, .085, .030, (r() - .5) * .15, mix(hex(0xf3e6d2), hex(0xb9d3e4), clamp01((Y - .47) * 2.6)), 1)
  }
  n = mark
  // Sky, far bank, river: loose level strokes, all close in value.
  for (let i = 0; i < 3400; i++) {
    const X = (r() * 2 - 1) * 1.35, Y = .425 + r() ** 1.15 * .5
    around(X, Y, .018 + .024 * r(), .0100, (r() - .5) * .5, mix(hex(0xf7ecd6), hex(0xb9d3e4), Math.min(1, (Y - .47) * 2.6 + (r() - .5) * .5)), .85)
  }
  for (let i = 0; i < 1000; i++) {
    const X = (r() * 2 - 1) * 1.35, k = r()
    around(X, .416 + .034 * k + .012 * Math.sin(X * 4.2 + 1) * k, .018 + .02 * r(), .0055, (r() - .5) * .3, mix(hex(0xa9b4cf), hex(0xd9cfd6), k + (r() - .5) * .5), .9)
  }
  for (let i = 0; i < 1100; i++) {
    const X = (r() * 2 - 1) * 1.35, Y = .345 + .078 * r()
    around(X, Y, .02 + .025 * r(), .0045, (r() - .5) * .08, mix(hex(0xb5cbdc), hex(0xfbf0da), r() ** 1.3), .9)
  }

  kind = 0
  // Roofs climbing down to the river, far to near.
  for (let row = 0; row < 3; row++) {
    const y = 134 - row * 12, haze = .52 - row * .09
    for (let x = -330; x < 330;) {
      const w = 8 + 9 * r(), z = 9 + 7 * r(), roof = hex(ROOFS[Math.floor(r() * 5)]), wall = hex(WALLS[Math.floor(r() * 8)])
      const [X0, Y0, d] = project(x, y, 0), [X1] = project(x + w, y, 0), [, Yt] = project(x, y, z), [, Yr] = project(x, y + 7, z + 3), mid = [x + w / 2, y, z]
      if (Math.abs(X0) < 1.4) {
        place = mid
        const step = .011, cool = hex(0x8f86b4)
        for (let X = X0; X < X1; X += step * .7) {
          around(X, (Y0 + Yt) / 2 + (r() - .5) * .012, (Yt - Y0) * .5, step * .55, 1.5 + (r() - .5) * .2, r() < .25 ? cool : mix(wall, hex(0xd8c9d0), .25 + haze * .5), .95)
          if (r() < .3) around(X, (Y0 + Yt) / 2, .005, .003, 1.57, hex(0x6f6c9c), .8)
        }
        for (let i = 0; i < (X1 - X0) / step * 3.6; i++) {
          const X = X0 + (X1 - X0) * r(), k = r()
          around(X, Yt + (Yr - Yt) * k, .0075 + .005 * r(), .0046, .12 + (r() - .5) * .7, mix(r() < .2 ? hex(0xa5708c) : mix(roof, hex(0xf3b98a), r() * .45), hex(0xdcc3cb), haze), .95, .06)
        }
        if (r() < .16) { const c = project(x + w * r(), y + 3, z + 5), b = project(x, y + 3, z + 1); seg([c[0], b[1]], [c[0], c[1]], .004, mix(hex(0xb0574c), hex(0xdcc3cb), haze), .95) }
      }
      x += w + (r() < .16 ? 3 : .2)
    }
  }

  // The north side of the square, sunlit, one house at a time.
  const y = FACADE_Y + 3
  for (let x = -150; x < 150;) {
    const w = 11 + 8 * r(), z = 13 + 6 * r(), wall = hex(WALLS[Math.floor(r() * 8)]), roof = hex(ROOFS[Math.floor(r() * 5)])
    const P = (px, pz, py = y) => project(px, py, pz)
    const area = w * z
    for (let i = 0; i < area * 1.5; i++) {
      const c = P(x + w * r(), z * r())
      around(c[0], c[1], .010 + .006 * r(), .0052, 1.57 + (r() - .5) * .5, mix(wall, r() < .5 ? hex(0xfff3d8) : hex(0xd6b9c6), r() * .35), .95)
    }
    // eaves, then the roof plane going back
    for (let i = 0; i < w * 6; i++) {
      const c = project(x + w * r(), y + 9 * r(), z + 2.6 * r())
      around(c[0], c[1], .0095, .0050, .1 + (r() - .5) * .7, mix(r() < .22 ? hex(0x9d5a72) : mix(roof, hex(0xf0a878), r() * .5), hex(0xe6c9c4), .28), .95, .07)
    }
    for (let i = 0; i < w * .8; i++) { const c = P(x + w * r(), z - .5 * r()); around(c[0], c[1], .005 + .006 * r(), .0034, (r() - .5) * .5, mix(hex(0x8d78a6), wall, r() * .5), .8) }
    const bays = Math.round(w / (2.9 + r())), floors = Math.floor((z - 4.6) / 3.4), shutter = hex([0x7fa898, 0x7d9bb9, 0xa98aa6, 0x74a094][Math.floor(r() * 4)])
    for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
      if (r() < .07) continue
      const bx = x + (b + .5 + (r() - .5) * .14) * w / bays, bz = 5.6 + f * 3.4 + (r() - .5) * .25
      kind = 1 + r() * .999
      seg(P(bx, bz), P(bx, bz + 2), .0062, mix(hex(0x6e739f), hex(0xa3a8c4), r() * .6), .95)
      kind = 0
      seg(P(bx - .8, bz), P(bx - .8, bz + 2), .0030, shutter, .9); seg(P(bx + .8, bz), P(bx + .8, bz + 2), .0030, shutter, .9)
      if (r() < .4) seg(P(bx - 1.2, bz - .3), P(bx + 1.2, bz - .3), .0028, hex(0x5d5a86), .85)
    }
    // Light and shutter-shadow laid back over the drawing, so no window stays a window for long.
    for (let i = 0; i < area * .34; i++) {
      const c = P(x + w * r(), 4.4 + (z - 4.6) * r()), k = r()
      around(c[0], c[1], .004 + .005 * r(), .0036, 1.2 + (r() - .5) * 1.2, k < .55 ? mix(wall, hex(0xfff6e0), .5) : k < .8 ? mix(wall, hex(0xb7a3c6), .6) : mix(wall, hex(0xf0a98a), .5), .9, .1)
    }
    for (let b = 0; b < bays; b++) {
      const bx = x + (b + .5 + (r() - .5) * .12) * w / bays
      kind = 3 + r() * .999
      seg(P(bx, 0), P(bx, 2.6 + .7 * r()), .0085 + .003 * r(), mix(hex(0x4d4a78), hex(0x7a5674), r()), .95)
      kind = 0
    }
    if (r() < .62) {
      const col = AWNINGS[Math.floor(r() * 4)], stripes = Math.round(w / 1.1)
      for (let s = 0; s < stripes; s++) {
        const sx = x + (s + .5) * w / stripes
        seg(P(sx, 3.9), project(sx, y - 3, 2.8), .0062, hex(s % 2 ? 0xf8efdc : col), .97)
      }
    }
    if (r() < .3) {
      // a street running away between houses, already in shade
      const g = 5.5
      for (let i = 0; i < 130; i++) { const c = P(x + w + g * r(), 12 * r() ** 1.2); around(c[0], c[1], .009, .005, 1.57 + (r() - .5) * .8, mix(hex(0xa196bf), hex(0xe3c6bc), r() ** .8), .95) }
      x += g
    }
    x += w
  }
  return out
}
