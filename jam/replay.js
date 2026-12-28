import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { scene } from './scene.js'
import { buildWorld } from './runtime.js'

const { manifest, world } = scene(process.argv[2])
const { default: definition } = await import(pathToFileURL(world))
const fresh = () => buildWorld(manifest, definition)
const [before, during, after] = manifest.reviewUTC.map(Date.parse)
const playback = fresh()
playback.at(before)
// Advance one cursor, including the exact middle frame, without drawing.
const step = Math.max(1, Math.ceil((after - before) / 1200))
for (const [from, to] of [[before, during], [during, after]]) {
  for (let t = from + step; t < to; t += step) playback.at(t)
  assert.deepEqual(playback.at(to), fresh().at(to), 'Playback differs from a cold seek')
}
const result = playback.at(after)
assert.deepEqual(playback.at(before), fresh().at(before), 'Rewind differs from a cold seek')
assert.deepEqual(playback.at(after), result, 'Replay differs after rewind')
console.log('PASS', manifest.id, manifest.seed, ...manifest.reviewUTC)
console.log('Snapshot equality checked. Inspect the lasting visual change separately.')
