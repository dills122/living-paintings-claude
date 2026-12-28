// The trace of The Low Rows: who was saved, who was lost, and where the young trees stand.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildWorld } from '../../jam/runtime.js'
import definition, { promise } from './world.js'
import { COUNT, coverage, browned, exposure } from './orchard.js'

const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'))
const DAY = 86400000, epoch = Date.parse(manifest.epoch), last = Date.parse(manifest.reviewUTC[2])
const fresh = () => buildWorld(manifest, definition)
const log = fresh().events(epoch, last)
const of = type => log.filter(e => e.type === type)

test('blossom browns only where the smoke did not reach', () => {
  const world = fresh(), nights = of('frost').slice(-24)
  let saved = 0, lost = 0
  for (const night of nights) {
    const before = world.at(night.end - 1).state.bloom, after = world.at(night.end).state.bloom
    const cover = coverage(night.data)
    for (let i = 0; i < COUNT; i++) {
      const expected = Math.round(before[i] * (1 - browned(night.data.cold, i, cover[i])) * 1000) / 1000
      assert.equal(after[i], expected, `tree ${i} after ${night.id}`)
      if (before[i] < 0.05 || exposure(i) === 0) continue
      if (cover[i] > 0.95) saved++
      if (cover[i] < 0.2 && after[i] < before[i]) lost++
    }
  }
  assert.ok(saved > 0 && lost > 0, 'the sample needs both outcomes')
  console.log(`  ${nights.length} nights: ${saved} tree-nights fully covered, ${lost} left open and browned`)
})

test('without the smoke, the same nights would leave less blossom', () => {
  const world = fresh(), nights = of('frost')
  let withSmoke = 0, without = 0
  for (const night of nights.slice(-24)) {
    const cover = coverage(night.data), before = world.at(night.end - 1).state.bloom
    before.forEach((b, i) => { withSmoke += b * browned(night.data.cold, i, cover[i]); without += b * browned(night.data.cold, i, 0) })
  }
  assert.ok(withSmoke < without * 0.8, `${withSmoke} against ${without}`)
  console.log(`  loss with smoke ${withSmoke.toFixed(2)}, without ${without.toFixed(2)}`)
})

test('a tree is given a ladder only if its blossom lived', () => {
  const world = fresh(), picks = of('picking').slice(-60)
  assert.ok(picks.length > 0)
  for (const pick of picks) {
    const { state } = world.at(pick.start)
    assert.ok(state.bloom[pick.data.tree] >= 0.2, `tree ${pick.data.tree} was picked with no blossom`)
  }
})

test('every young tree stands where a recorded tree was felled, and mostly in the low corner', () => {
  const { state } = fresh().at(last)
  const felled = of('fell'), planted = of('plant'), young = []
  assert.equal(state.felled, felled.length)
  for (let i = 0; i < COUNT; i++) {
    if (state.planted[i] < 0) {
      assert.ok(!planted.some(e => e.data.tree === i), `tree ${i} was replanted but looks original`)
      continue
    }
    const planting = planted.filter(e => e.data.tree === i).at(-1)
    assert.equal(Math.floor((planting.start - epoch) / DAY), state.planted[i])
    assert.ok(felled.some(e => e.data.tree === i && e.start < planting.start), `tree ${i} has no felling before it`)
    if ((last - epoch) / DAY - state.planted[i] < 9 * 365) young.push(i)
  }
  const mean = list => list.reduce((s, i) => s + exposure(i), 0) / list.length
  const old = Array.from({ length: COUNT }, (_, i) => i).filter(i => !young.includes(i))
  assert.ok(young.length > 0 && mean(young) > mean(old) + 0.3)
  console.log(`  ${felled.length} felled, ${young.length} young now. Mean exposure: young ${mean(young).toFixed(2)}, old ${mean(old).toFixed(2)}`)
  assert.ok(young.every(i => promise(state.planted[i], state.planted[i]) < 0.2))
})
