// Fifteen sealed fronts drawn once into two atlases.
// Tone: painted value around mid grey. Light: red is window glass, green is its halo, blue is the doorway.
export const CELL_W = 256
export const CELL_H = 768

const hash = (a, b = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return s - Math.floor(s)
}

export function drawFacades(count) {
  const make = () => {
    const c = document.createElement('canvas')
    c.width = CELL_W * count
    c.height = CELL_H
    return [c, c.getContext('2d')]
  }
  const [toneCanvas, tone] = make()
  const [lightCanvas, light] = make()
  tone.fillStyle = 'rgb(128,128,128)'
  tone.fillRect(0, 0, toneCanvas.width, CELL_H)
  light.fillStyle = '#000'
  light.fillRect(0, 0, lightCanvas.width, CELL_H)
  light.globalCompositeOperation = 'lighter'

  for (let i = 0; i < count; i++) {
    const x0 = i * CELL_W
    for (const ctx of [tone, light]) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(x0, 0, CELL_W, CELL_H)
      ctx.clip()
      ctx.translate(x0, 0)
    }
    // Vertical chalk strokes, then broken courses of brick.
    for (let k = 0; k < 900; k++) {
      const r = hash(i + 3, k), y = hash(k, i) * CELL_H, len = 30 + 120 * hash(k, i + 9)
      const v = hash(k + 7, i) > 0.5 ? 255 : 0
      tone.fillStyle = `rgba(${v},${v},${v},${0.018 + 0.03 * hash(k, 5)})`
      tone.fillRect(r * CELL_W, y, 1.5 + 3 * hash(k, 2), len)
    }
    for (let y = 8, row = 0; y < CELL_H; y += 9, row++) {
      for (let x = -(row % 2) * 11; x < CELL_W; x += 22) {
        const r = hash(x + row * 31, i + 40)
        if (r < 0.45) continue
        const v = r > 0.75 ? 235 : 20
        tone.fillStyle = `rgba(${v},${v},${v},${0.03 + 0.07 * hash(row, x + i)})`
        tone.fillRect(x + 1, y + 1, 20, 7)
      }
    }
    const mid = CELL_W / 2
    const arch = (ctx, x, y, w, h) => {
      ctx.beginPath()
      ctx.moveTo(x, y + h)
      ctx.lineTo(x, y + w / 2)
      ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0)
      ctx.lineTo(x + w, y + h)
      ctx.closePath()
    }
    const opening = (x, y, w, h, glow, cols, rows) => {
      tone.fillStyle = 'rgba(225,225,225,.55)'
      arch(tone, x - 9, y - 9, w + 18, h + 14)
      tone.fill()
      tone.fillRect(x - 15, y + h + 2, w + 30, 9) // sill
      tone.fillStyle = 'rgba(0,0,0,.35)'
      tone.fillRect(x - 13, y + h + 11, w + 26, 6)
      tone.fillStyle = 'rgb(26,26,26)'
      arch(tone, x, y, w, h)
      tone.fill()
      if (glow) {
        light.fillStyle = `rgb(${Math.round(255 * glow)},0,0)`
        arch(light, x, y, w, h)
        light.fill()
        const cx = x + w / 2, cy = y + h / 2, reach = h * 1.25
        const g = light.createRadialGradient(cx, cy, 4, cx, cy, reach)
        g.addColorStop(0, `rgba(0,255,0,${0.85 * glow})`)
        g.addColorStop(0.35, `rgba(0,255,0,${0.34 * glow})`)
        g.addColorStop(1, 'rgba(0,255,0,0)')
        light.fillStyle = g
        light.fillRect(0, 0, CELL_W, CELL_H)
      }
      // Glazing bars stay dark whether or not the room behind is lit.
      tone.strokeStyle = 'rgb(70,70,70)'
      tone.lineWidth = 4
      light.save()
      light.globalCompositeOperation = 'source-over'
      for (let c = 1; c < cols; c++) {
        const bx = x + (w * c) / cols
        tone.beginPath(); tone.moveTo(bx, y + 3); tone.lineTo(bx, y + h); tone.stroke()
        if (glow) { light.fillStyle = 'rgb(40,130,0)'; light.fillRect(bx - 2, y + 2, 4, h) }
      }
      for (let r = 1; r < rows; r++) {
        const by = y + (h * r) / rows
        tone.beginPath(); tone.moveTo(x, by); tone.lineTo(x + w, by); tone.stroke()
        if (glow) { light.fillStyle = 'rgb(40,130,0)'; light.fillRect(x, by - 2, w, 4) }
      }
      light.restore()
    }

    // The gable takes the top fifth of the cell; geometry cuts its slope.
    tone.fillStyle = 'rgba(235,235,235,.28)'
    tone.fillRect(0, 168, CELL_W, 9)
    tone.fillRect(0, 520, CELL_W, 7)
    tone.fillStyle = 'rgba(0,0,0,.22)'
    tone.fillRect(0, 177, CELL_W, 6)
    tone.fillRect(0, 527, CELL_W, 5)
    tone.fillRect(0, 0, 5, CELL_H)
    tone.fillRect(CELL_W - 4, 0, 4, CELL_H)

    // The tall window where a slice of moon is kept, and a door.
    const tall = 74 + Math.round(hash(i, 77) * 12)
    opening(mid - tall / 2, 214 + Math.round(hash(i, 12) * 14), tall, 262, 1, 2, 6)
    // Walled-up openings, felt more than seen.
    for (const [x, y, w, h] of [[mid - 82, 566, 42, 84], [mid + 40, 566, 42, 84], [mid - 15, 96, 30, 46]]) {
      if (hash(x + i * 5, y) < 0.3) continue
      tone.fillStyle = 'rgba(0,0,0,.20)'
      arch(tone, x, y, w, h); tone.fill()
      tone.fillStyle = 'rgba(255,255,255,.13)'
      tone.fillRect(x - 5, y + h, w + 10, 6)
    }
    const dw = 50, dx = mid - dw / 2 + (hash(i, 8) > 0.5 ? 46 : -46)
    tone.fillStyle = 'rgba(225,225,225,.45)'
    arch(tone, dx - 7, 657, dw + 14, 114); tone.fill()
    tone.fillStyle = 'rgb(38,38,38)'
    arch(tone, dx, 664, dw, 110); tone.fill()
    light.fillStyle = 'rgb(0,0,255)'
    arch(light, dx, 664, dw, 110); light.fill()
    tone.fillStyle = 'rgba(0,0,0,.3)'
    tone.fillRect(0, 742, CELL_W, 26)
    tone.restore()
    light.restore()
  }
  return { toneCanvas, lightCanvas }
}
