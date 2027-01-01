// The still parts of the painting: sky, mountain bowl, snowfield and crest rock.
import { curve, smooth } from './route.js'
import { noise, grain, rng } from './noise.js'

const mix = (a, b, t) => a + (b - a) * t
const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x

// One layout for every window. Portrait stands the crest marker at the left edge, a little
// smaller, so the line of markers has the rest of the width, and lets the wall rise above.
export function layout(W, H) {
  const tall = 1 - smooth(0.62, 1.3, W / H)
  const S = Math.min(H, 1.75 * W)
  const foot = H * mix(0.565, 0.59, tall), field = mix(0.34 * S, 0.31 * H, tall)
  const crest = mix(1, 0.9, tall)
  return {
    W, H, S, tall, foot, field,
    anchor: W * mix(0.355, 0.25, tall),
    spread: S * mix(1, 0.385, tall),
    u0: mix(0, 0.30, tall), u1: mix(1, 0.87, tall),
    ground: z => foot + field * Math.sqrt(2.3 / z),
    metre: z => 0.6667 * S / z * mix(crest, 1, smooth(2.3, 6, z))
  }
}

const RIM = [[-.1, .19], [0, .16], [.1, .105], [.19, .088], [.28, .125], [.38, .185], [.47, .20], [.55, .155], [.63, .075], [.69, .042], [.745, .062], [.83, .135], [.91, .125], [1, .165], [1.1, .2]]
const LEFT = [[-.1, .22], [0, .262], [.1, .315], [.2, .385], [.3, .455], [.4, .508], [.5, .542], [.6, .562], [.7, .575], [1.1, .6]]
const RIGHT = [[-.1, .62], [.5, .60], [.57, .565], [.65, .52], [.73, .45], [.81, .365], [.89, .295], [.95, .262], [1, .245], [1.1, .22]]

const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16))
const ramp = (...stops) => {
  const list = stops.map(([t, c]) => [t, hex(c)]), out = new Float32Array(257 * 3)
  for (let i = 0; i <= 256; i++) {
    const t = i / 256
    let k = 0
    while (k < list.length - 2 && t > list[k + 1][0]) k++
    const [t0, a] = list[k], [t1, b] = list[k + 1], f = clamp((t - t0) / (t1 - t0))
    for (let j = 0; j < 3; j++) out[i * 3 + j] = mix(a[j], b[j], f)
  }
  return out
}
export const NIGHT = {
  sky: ramp([0, '#0a1a3c'], [.42, '#143a63'], [.74, '#34727f'], [1, '#86bda4']),
  wall: ramp([0, '#0f2d6c'], [.3, '#235199'], [.62, '#4a86c6'], [.85, '#80b4e0'], [1, '#b9dcf2']),
  left: ramp([0, '#0a2058'], [.5, '#183f86'], [1, '#3468b2']),
  right: ramp([0, '#091d52'], [.5, '#14387a'], [1, '#2c5da6']),
  fell: ramp([0, '#0e2659'], [.6, '#17386f'], [1, '#2f5f9f']),
  snow: ramp([0, '#0f2658'], [.35, '#214a8c'], [.7, '#3f74b4'], [1, '#7fb0dc']),
  rock: ramp([0, '#03060f'], [.5, '#080f22'], [.75, '#14264c'], [1, '#4a7ab6'])
}

export const DAY = {
  sky: ramp([0, '#5b8bb9'], [.42, '#7fabcb'], [.74, '#a9cbd6'], [1, '#d3e6d6']),
  wall: ramp([0, '#4a79b0'], [.3, '#719fcb'], [.62, '#a3c7e4'], [.85, '#cfe3f1'], [1, '#f1f7fa']),
  left: ramp([0, '#2e5891'], [.5, '#4b7bb3'], [1, '#7ca9d2']),
  right: ramp([0, '#2b538a'], [.5, '#4673aa'], [1, '#739fca']),
  fell: ramp([0, '#2d5384'], [.6, '#3e699d'], [1, '#759ec8']),
  snow: ramp([0, '#5583b7'], [.35, '#80abd2'], [.7, '#b6d3e9'], [1, '#edf5fa']),
  rock: ramp([0, '#0d1628'], [.5, '#1d2d48'], [.75, '#3a577f'], [1, '#bdd4e8'])
}

// The upper edge of the crest rock, for whoever stands on it.
export function crest({ S, anchor, ground }, x) {
  const t = x / S, d = (x - anchor) / S
  return ground(2.3) + S * (.012 - .016 * smooth(.24, .15, Math.abs(d)) + .10 * smooth(.14, .62, d) + .022 * smooth(.16, .30, -d) - .045 * smooth(.34, .62, -d) +
    .03 * (noise(t * 6, 31) - .5) + .012 * (noise(t * 24, 33) - .5) + .005 * (noise(t * 80, 35) - .5))
}

// Two finished sheets, one by night and one by day, from the same marks.
export function paintPlates(L, scale) {
  const palettes = [NIGHT, DAY]
  const { W, H, S, foot, field, anchor, u0, u1 } = L
  const w = Math.round(W * scale), h = Math.round(H * scale)
  const sheet = (w, h) => {
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(w, h)
    return { canvas, ctx, image, px: image.data }
  }
  const wide = [sheet(w, h), sheet(w, h)]
  const unit = foot / 0.565
  const col = Array.from({ length: 6 }, () => new Float32Array(w))
  for (let i = 0; i < w; i++) {
    const x = (i + .5) / scale, u = mix(u0, u1, x / W), t = x / S
    col[0][i] = unit * (curve(RIM, u) + .030 * Math.abs(noise(u * 17, 3) - .5) + .010 * (noise(u * 48, 4) - .5) + .005 * (noise(u * 130, 5) - .5))
    col[1][i] = unit * (curve(LEFT, u) + .014 * (noise(u * 15, 9) - .5) + .003 * (noise(u * 80, 7) - .5))
    col[2][i] = unit * (curve(RIGHT, u) + .014 * (noise(u * 14, 12) - .5) + .003 * (noise(u * 80, 14) - .5))
    col[3][i] = foot - S * (.004 + .040 * noise(t * 2.3 + 4, 21) ** 2 + .014 * noise(t * 9, 22))
    col[5][i] = foot + S * (.004 + .020 * noise(t * 1.9 + 8, 25) + .005 * noise(t * 8, 26))
    col[4][i] = crest(L, x)
  }
  // Long snow drifts, each a lit crest with a blue hollow behind it.
  const drifts = Array.from({ length: 12 }, () => new Float32Array(w))
  for (let i = 0; i < w; i++) {
    const t = ((i + .5) / scale - anchor) / S
    for (let d = 0; d < 6; d++) {
      const deep = [.10, .20, .33, .50, .72, .98][d], slope = [.010, .018, .030, .022, .050, .062][d]
      drifts[d][i] = foot + field * deep + S * (slope * t + (.014 + .055 * deep) * (noise(t * (3.0 - d * .22) + d * 7, 40 + d) - .5) * 2 + .004 * noise(t * 14, 50 + d))
      drifts[d + 6][i] = smooth(.30, .72, noise(t * 1.7 + d * 3.3, 60 + d)) * mix(1, .45, smooth(.3, .8, t))
    }
  }
  const bowlX = W * (.56 - u0) / (u1 - u0), bowlY = foot * 1.05
  const span = W / (u1 - u0)
  const nearTop = Math.max(0, Math.floor(col[4].reduce((a, b) => Math.min(a, b)) * scale) - 2)
  const near = [sheet(w, Math.max(1, h - nearTop)), sheet(w, Math.max(1, h - nearTop))]
  const mixed = new Float32Array(6)
  const lay = (colors, tone, a) => {
    const n = Math.round(clamp(tone) * 256) * 3, one = palettes[0][colors], two = palettes[1][colors]
    mixed[0] += a * one[n]; mixed[1] += a * one[n + 1]; mixed[2] += a * one[n + 2]
    mixed[3] += a * two[n]; mixed[4] += a * two[n + 1]; mixed[5] += a * two[n + 2]
  }
  for (let j = 0, p = 0; j < h; j++) {
    const y = (j + .5) / scale
    for (let i = 0; i < w; i++, p += 4) {
      const x = (i + .5) / scale
      let open = 1
      mixed.fill(0)
      const weave = (noise(x * .42, y * .012) - .5) * .022 + (noise(x * .11, y * .006 + 40) - .5) * .022
      for (let k = 4; k >= -1 && open > .002; k--) {
        let cover = 1, tone, colors
        if (k === 3) {
          // Snowfield sits between the crest rock and the dark fell at the mountain's foot.
          cover = clamp((y - col[5][i]) * scale + .5)
          if (cover > 0) {
            const near = Math.max(0, (y - foot) / field), root = Math.sqrt(near), at = (x - anchor) / S
            const nx = at / (.12 + .60 * near), calm = smooth(.20, .70, at)
            // Long swells first, lit from the glow side, then wind-cut ridges that run at a slant.
            const sx = nx * .62 + root * 1.7, sy = root * 6.2 - nx * .20
            const swell = noise(sx, sy) - noise(sx + .16, sy + .34)
            const cut = noise(nx * 2.1 + root * 5, root * 25 - nx * 1.25), cut2 = noise(nx * 2.1 + root * 5, root * 25 - nx * 1.25 + .42)
            const fine = noise(nx * 9 + root * 12, root * 80 - nx * 4)
            tone = .72 - .32 * near + swell * mix(.40, .26, calm) + (cut - cut2) * mix(.15, .06, calm) * smooth(.9, .2, near) + (fine - .5) * mix(.06, .03, calm)
            for (let d = 0; d < 6; d++) {
              const gone = (y - drifts[d][i]) / S, force = drifts[d + 6][i]
const lit = smooth(-1.6, 1.6, gone * S * scale)
              tone += lit * force * .22 * Math.exp(-Math.max(0, gone) / (.014 + .024 * d)) - (1 - lit) * force * .17 * Math.exp(Math.min(0, gone) / (.010 + .016 * d))
            }
            tone += .16 * Math.exp(-((at - .66) ** 2) / .12) * (1 - near) - .30 * smooth(.50, 1.25, near) + weave
            const a = open * cover; open -= a
            lay('snow', tone, a)
          }
          if (open <= .002) break
        }
        const edge = k === -1 ? -9 : col[k === 4 ? 4 : k][i]
        cover = k === -1 ? 1 : clamp((y - edge) * scale + .5)
        if (cover <= 0) continue
        const below = (y - edge) / unit
        if (k === 4) {
          // Tilted slabs: each lit along its upper lip, with snow lying in the hollows.
          const X = x / S, Y = y / S, bend = noise(X * 8, Y * 10) * .8
          const sx = X * 13 + bend, sy = Y * 46 - X * 11 + bend * 2
          const slab = noise(sx, sy) - noise(sx + .08, sy + .55), chip = noise(X * 58, Y * 130 - X * 34) - noise(X * 58, Y * 130 - X * 34 + .6)
          const lie = noise(X * 6 + 3, Y * 24 - X * 3 + 60) + .16 * (noise(X * 30, Y * 80) - .5) + .10 * (noise(X * 90, Y * 160) - .5)
          tone = .30 + .95 * slab + .26 * chip + .34 * smooth(.007, 0, below) - 2.6 * Math.max(0, below - .012)
          tone += (.86 - 4.2 * below + .10 * slab - tone) * smooth(.600, .622, lie) * smooth(.080, .035, below)
          colors = 'rock'
        } else if (k === 3) {
          tone = .62 - 10 * below + .5 * (noise(x / S * 30, below * 60) - .5) + weave; colors = 'fell'
        } else if (k === 2 || k === 1) {
          const s = k === 1 ? 1 : -1
          const fall = x / span * s - below * .95, rib = noise(fall * 17, below * 3 + 70 * k), rib2 = noise(fall * 17 + .30, below * 3 + 70 * k)
          const thin = noise(fall * 62, below * 9 + 30 * k)
          tone = .80 - 1.9 * below + (rib - rib2) * .62 * smooth(0, .06, below) + (thin - .5) * .10 * smooth(.01, .08, below)
          tone += .34 * smooth(.42, .565, y / unit) - .26 * smooth(.62, .70, noise(fall * 120, below * 40 + 11 * k) * .7 + noise(fall * 20, below * 9 + 5 * k) * .3) * smooth(.01, .04, below) * smooth(.24, .10, below) + weave
          colors = k === 1 ? 'left' : 'right'
        } else if (k === 0) {
          // Flutes run down the wall and gather in the floor of the bowl.
          const dx = (x - bowlX) / span, dy = (bowlY - y) / unit
          const turn = dx / (.20 + dy * 1.05), sway = noise(turn * 5, dy * 6) * .10
          const big = noise(turn * 4.2 + sway, dy * 2.2 + 50), big2 = noise(turn * 4.2 + sway + .30, dy * 2.2 + 50)
          const rib = noise(turn * 17 + sway * 4, dy * 4 + 90), rib2 = noise(turn * 17 + sway * 4 + .34, dy * 4 + 90)
          const thin = noise(turn * 70, dy * 9 + 20), steep = smooth(.005, .07, below) * mix(.35, 1, smooth(.06, .26, dy))
          tone = .90 - 1.02 * below + (big - big2) * .74 * steep + (rib - rib2) * .30 * steep + (thin - .5) * .07 * steep
          // Outcrops too steep to hold snow: broken streaks, thickest under the summits.
          const patch = noise(turn * 8 + 3, dy * 6 + 8), streak = noise(turn * 105 + sway * 26, dy * 21 + 5) * .6 + noise(turn * 190, dy * 58) * .4
          const bare = smooth(.625, .70, streak + .42 * (patch - .52)) * smooth(.006, .03, below) * smooth(.27, .12, below)
          tone += .24 * smooth(.32, .54, y / unit) - .16 * smooth(.02, .42, dx) - .30 * bare + weave
          if (tone > .74) tone = .74 + .24 * (1 - Math.exp(-(tone - .74) / .24))
          colors = 'wall'
        } else {
          const v = y / unit, u = mix(u0, u1, x / W)
          tone = .02 + 1.02 * smooth(-.03, .235, v) - .34 * smooth(.10, .52, Math.abs(u - .47)) + (noise(u * 3.2, v * 24) - .5) * .09 + weave
          colors = 'sky'
        }
        const a = open * cover; open -= a
        lay(colors, tone, a)
      }
      const tooth = (grain(j * w + i) - .5) * 3.2 + weave * 40
      const rockCover = clamp((y - col[4][i]) * scale + .5), o = ((j - nearTop) * w + i) * 4
      for (let m = 0; m < 2; m++) {
        const px = wide[m].px, r = mixed[m * 3] + tooth * .7, g = mixed[m * 3 + 1] + tooth, b = mixed[m * 3 + 2] + tooth
        px[p] = r; px[p + 1] = g; px[p + 2] = b; px[p + 3] = 255
        if (rockCover > 0 && j >= nearTop) {
          const np = near[m].px
          np[o] = r; np[o + 1] = g; np[o + 2] = b; np[o + 3] = rockCover * 255
        }
      }
    }
  }
  for (const s of [...wide, ...near]) { s.ctx.putImageData(s.image, 0, 0); s.image = s.px = null }
  const ctx = wide[0].ctx
  const star = rng('stars')
  for (let i = 0; i < 26; i++) {
    const x = star() * W, y = star() * .17 * unit, c = Math.round(x * scale)
    if (y > col[0][Math.min(w - 1, c)] - .02 * unit) continue
    ctx.fillStyle = `rgba(200,224,240,${.25 + .5 * star()})`
    ctx.beginPath(); ctx.arc(x * scale, y * scale, scale * (.5 + .7 * star()), 0, 7); ctx.fill()
  }
  return {
    night: wide[0].canvas, day: wide[1].canvas, nearNight: near[0].canvas, nearDay: near[1].canvas,
    nearY: nearTop / scale, nearH: (h - nearTop) / scale
  }
}
