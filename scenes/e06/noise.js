// Keyed randomness and smooth value noise for the painted surfaces.
export function rng(key) {
  let h = 2166136261
  for (const ch of String(key)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6D2B79F5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const table = new Float32Array(65536)
{ const r = rng('pigment'); for (let i = 0; i < 65536; i++) table[i] = r() }

export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y)
  let fx = x - xi, fy = y - yi
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
  const a = (yi & 255) << 8, b = ((yi + 1) & 255) << 8, l = xi & 255, r = (xi + 1) & 255
  const top = table[a | l] + (table[a | r] - table[a | l]) * fx
  const low = table[b | l] + (table[b | r] - table[b | l]) * fx
  return top + (low - top) * fy
}
export const grain = i => table[(i * 40503) & 65535]
