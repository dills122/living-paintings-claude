// The entry's own trace: a glass goes over on the night of 23 June 2037, and the cloth never forgets it.
//   node --test scenes/e07/trace.test.js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildWorld } from '../../jam/runtime.js'
import { outline } from './sew.js'
import definition, { unpack } from './world.js'

const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'))
const fresh = () => buildWorld(manifest, definition)
const at = (world, iso) => world.at(Date.parse(iso))
const [before, during, after] = manifest.reviewUTC
const edge = s => Array.from({ length: 24 }, (_, i) => outline(s).edge(i / 24 * 2 * Math.PI).toFixed(6)).join()
const nearest = (state, s) => Math.min(...[...unpack(state.finished), ...state.waiting].map(f => Math.hypot(f.x - s.x, f.y - s.y) - f.r))

test('the spill leaves a flower with the same place and outline', () => {
  const world = fresh()
  const early = at(world, before), spill = at(world, during), late = at(world, after)
  const stain = spill.state.waiting.find(s => s.day === spill.state.tonight)
  assert.equal(early.state.tonight, -1, 'nothing has been spilled before')
  assert.ok(nearest(early.state, stain) > stain.r, 'the linen under the coming spill is bare')
  assert.ok(spill.signals.spreading > 0 && spill.signals.spreading < 1, 'the wine is still running')

  const flower = unpack(late.state.finished).find(s => s.day === stain.day)
  assert.ok(flower, 'a year later the stain has been embroidered')
  assert.equal(late.state.tonight, -1, 'and the accident itself is long over')
  assert.deepEqual(flower, stain)
  assert.equal(edge(flower), edge(stain), 'the flower follows the edge of the stain')
  console.log('stain', JSON.stringify(stain), 'flowers', early.state.count, '->', late.state.count)
})

test('mending passes through the hoop, and finished flowers are never lost', () => {
  const world = fresh()
  let last = '', half = 0
  for (let t = Date.parse(before); t <= Date.parse(after); t += 5 * 864e5) {
    const { state, signals } = world.at(t)
    assert.ok(state.finished.startsWith(last), 'history only grows')
    last = state.finished
    if (state.waiting[0]?.kind === 'wine' && signals.stitched > 0.3 && signals.stitched < 0.7) half++
  }
  assert.ok(half > 0, 'there are days when the flower is half sewn')
})

test('a cold visit after thirty more days agrees with one that kept watching', () => {
  const visit = days => Date.parse(manifest.epoch) + (Date.parse('2026-12-28T05:26:00Z') + days * 864e5 - Date.parse(manifest.epoch)) * manifest.speed
  const watched = fresh()
  for (let d = 0; d < 30; d += 0.5) watched.at(visit(d))
  const cold = fresh(), began = performance.now(), now = cold.at(visit(0)), t0 = performance.now() - began
  const start = performance.now(), later = fresh().at(visit(30)), t30 = performance.now() - start
  assert.deepEqual(watched.at(visit(30)), later)
  assert.ok(later.state.finished.startsWith(now.state.finished))
  assert.ok(t0 < 5000 && t30 < 5000, 'a fresh read stays under five seconds')
  console.log(`cold read at the freeze ${t0.toFixed(0)} ms, thirty days later ${t30.toFixed(0)} ms`)
})
