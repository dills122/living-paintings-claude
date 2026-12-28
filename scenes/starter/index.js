// Diagnostic readout only. The first contestant deliverable is a pitch.
export function mount(canvas) {
  const ctx = canvas.getContext('2d')
  return {
    resize({ widthCss, heightCss, dpr }) {
      canvas.width = Math.round(widthCss * dpr)
      canvas.height = Math.round(heightCss * dpr)
    },
    draw({ time, state, signals }) {
      const { width: w, height: h } = canvas
      const unit = Math.min(w / 22, h / 13)
      ctx.fillStyle = '#142f32'
      ctx.fillRect(0, 0, w, h)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#eeb77a'
      ctx.font = unit * 0.72 + 'px monospace'
      ctx.fillText('GULLHAVEN   /   ENGINE CHECK', w / 2, h / 2 - 3 * unit)
      ctx.fillText(new Date(time).toISOString(), w / 2, h / 2 + 3.5 * unit)
      ctx.fillStyle = '#f7f4ec'
      ctx.font = unit * 1.25 + 'px Georgia, serif'
      ctx.fillText('Lamp ' + signals.lamp + '   ·   Parcel ' + state.parcel, w / 2, h / 2)
      ctx.font = unit * 0.8 + 'px monospace'
      ctx.fillText('Rain ' + signals.weather.rain.toFixed(2) + '    Fog ' +
        signals.weather.fog.toFixed(2), w / 2, h / 2 + 1.6 * unit)
    },
    dispose() {}
  }
}
