// Run from the workspace root: node --test scenes/e08/trace.test.js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildWorld } from '../../jam/runtime.js'
import definition, { HOUSES, MOON } from './world.js'

const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'))
const DAY = 86_400_000, epoch = Date.parse(manifest.epoch)
const fresh = () => buildWorld(manifest, definition)
const fullMoon = moon => epoch + moon * MOON * DAY + DAY / 24 // one in the morning
const VISIBLE = 0.26 // bleaching the painting shows clearly; see run in shaders.js

test('every missing stripe is in the house that kept it', () => {
  const world = fresh()
  let kept = 0
  for (let moon = 0; moon <= 120; moon++) {
    const { slices, held } = world.at(fullMoon(moon)).state
    for (let i = 0; i < HOUSES; i++) assert.equal(slices[i], held[i] ? 'house' : 'sky')
    kept += held.filter(Boolean).length
  }
  assert.ok(kept > 60, 'refusals happen often enough to be seen')
})

test('a house stays bleached after it gives its slice back', t => {
  const world = fresh()
  let last = world.at(fullMoon(0)).state, found
  for (let moon = 1; moon < 60 && !found; moon++) {
    const { state } = world.at(fullMoon(moon))
    const house = last.held.findIndex((moons, i) => moons >= 3 && state.held[i] === 0)
    if (house >= 0) found = { moon, house, moons: last.held[house] }
    last = state
  }
  assert.ok(found, 'a long refusal ends within sixty moons')
  const { moon, house, moons } = found
  assert.equal(world.at(epoch).state.pale[house], 0, 'the wall starts unbleached')
  const after = fresh().at(fullMoon(moon)).state
  assert.equal(after.slices[house], 'sky')
  assert.ok(after.pale[house] > 0.5)
  const later = fresh().at(fullMoon(moon + 5)).state
  assert.ok(later.pale[house] > VISIBLE, 'still visible five moons later')
  t.diagnostic(`house ${house + 1} refused for ${moons} moons, gave in before full moon ${moon}, ` +
    `bleached ${after.pale[house].toFixed(2)} then and ${later.pale[house].toFixed(2)} five moons on`)
})

test('the three review stills differ only by history', t => {
  const [before, during, after] = manifest.reviewUTC.map(at => fresh().at(Date.parse(at)).state)
  const marked = state => state.pale.map((p, i) => p > VISIBLE ? i + 1 : 0).filter(Boolean)
  const holding = state => state.held.map((m, i) => m ? i + 1 : 0).filter(Boolean)
  assert.deepEqual([marked(before), holding(before)], [[], []])
  assert.ok(holding(during).length > 0)
  assert.deepEqual(holding(after), [])
  assert.ok(after.slices.every(where => where === 'sky'))
  assert.ok(marked(after).length >= 3)
  t.diagnostic(`during: houses ${holding(during)} hold a slice; after: none do, houses ${marked(after)} stay bleached`)
})

test('a fresh read is under five seconds at the freeze and thirty days on', t => {
  for (const [name, wall] of [['freeze', '2026-12-28T05:26:00Z'], ['thirty days on', '2027-01-27T05:26:00Z']]) {
    const at = epoch + (Date.parse(wall) - epoch) * manifest.speed, start = performance.now()
    const { day } = fresh().at(at)
    const ms = performance.now() - start
    assert.ok(ms < 5000)
    t.diagnostic(`${name}: night ${day}, ${ms.toFixed(0)} ms`)
  }
})
