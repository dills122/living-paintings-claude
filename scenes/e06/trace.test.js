// The trace of this piece: a marker stands where somebody was once lost.
// Run from the repository root: node --test scenes/e06/trace.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildWorld, worldTime } from '../../jam/runtime.js'
import definition, { gap, MOST, SIGHT, SLOTS } from './world.js'
import { lateral, natural, track, walk } from './route.js'
import { PACE, catAt } from './cat.js'

const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'))
const fresh = () => buildWorld(manifest, definition)
const [before, during, after] = manifest.reviewUTC.map(Date.parse)
const HOUR = 3600000, DAY = 24 * HOUR, epoch = Date.parse(manifest.epoch)

test('a marker stands where the lantern stopped, long after the storm and the traveler are gone', () => {
  const world = fresh(), one = world.at(before), two = world.at(during), three = world.at(after)
  const lost = two.active.find(e => e.type === 'crossing' && walk(e.data, e.progress).resting?.build !== undefined)
  assert.ok(lost, 'somebody is stranded in the middle picture')
  assert.equal(two.signals.storm, 1, 'in a full whiteout')
  const { q } = walk(lost.data, lost.progress), place = track(lost.data, q, two.state.cairns)
  const near = s => s.state.cairns.filter(c => c.id !== 0 && Math.abs(c.q - q) < SIGHT / 2)

  assert.equal(near(one).length, 0, 'nothing marked this ground before')
  const [a, b] = gap(two.state.cairns)
  assert.ok(b - a >= SIGHT && q > a && q < b, 'they were lost in the widest gap')
  assert.equal(near(three).length, 1, 'one marker stands there afterward')
  const [marker] = near(three)
  assert.equal(marker.q, q)
  assert.ok(Math.abs(natural(q) + marker.off - place) < 1e-9, 'on the very spot')
  assert.ok(Math.abs(lateral(q, three.state.cairns) - place) < 1e-9, 'and the path now runs through it')
  assert.ok(marker.stones.length > 30, 'later travelers have added to it')
  assert.ok(marker.stones.some(laid => laid > two.day), 'with stones laid after that night')
  assert.equal(three.signals.storm, 0)
  assert.ok(!three.active.some(e => e.id === lost.id))
})

test('each traveler leaves at most one stone, and only storms take stones away', () => {
  const world = fresh()
  let last = world.at(epoch), checked = 0
  const count = s => s.state.cairns.reduce((n, c) => n + c.stones.length, 0)
  for (let t = epoch + HOUR; t < epoch + 200 * DAY; t += HOUR) {
    const now = world.at(t), calm = !last.active.some(e => e.type === 'whiteout') && !now.active.some(e => e.type === 'whiteout')
    const added = count(now) - count(last), built = now.state.lost - last.state.lost
    if (calm) { assert.ok(added >= 0, new Date(t).toISOString()); checked++ }
    assert.ok(added - 14 * built <= 2)
    last = now
  }
  assert.ok(checked > 3000)
})

test('years later the pass is still marked, still changing and quick to open', () => {
  const freeze = worldTime(manifest, Date.parse('2026-12-28T05:26:00Z'))
  const month = worldTime(manifest, Date.parse('2027-01-27T05:26:00Z'))
  for (const [name, at] of [['freeze', freeze], ['30 days later', month]]) {
    const world = fresh(), start = performance.now()
    world.at(at)
    const spent = performance.now() - start
    console.log(`fresh read at ${name}: day ${Math.floor((at - epoch) / DAY)}, ${spent.toFixed(0)} ms`)
    assert.ok(spent < 5000)
  }
  const world = fresh()
  let old = ''
  for (let t = freeze; t < month; t += 30 * DAY) {
    const { cairns } = world.at(t).state, sign = JSON.stringify(cairns)
    assert.ok(cairns.length >= 2 && cairns.length <= MOST)
    assert.ok(cairns.every(c => c.stones.length <= SLOTS))
    assert.notEqual(sign, old, 'a month on the pass always leaves a mark')
    old = sign
  }
})

test('walking through the story and jumping straight to it give the same pass', () => {
  const slow = fresh()
  for (let t = before; t <= after; t += 7 * HOUR + 13 * 60000) slow.at(t)
  assert.deepEqual(slow.at(after), fresh().at(after))
})

test('the cat strolls, goes out of sight only behind the crest marker, and is the same cat to a newcomer', () => {
  const from = before - 30 * DAY, to = before + 60 * DAY, step = 20000, storms = fresh().events(from - DAY, to).filter(e => e.type === 'whiteout')
  const cat = at => catAt(at, storms.find(e => e.start <= at && e.end > at), true)
  let last = cat(from), seen = 0, all = 0, sheltered = 0
  for (let t = from + step; t < to; t += step) {
    const now = cat(t), when = new Date(t).toISOString()
    assert.ok(Math.abs(now.x - last.x) <= PACE * step * 1.01, 'no jump at ' + when)
    if (now.seen || last.seen) for (const k of ['sit', 'loaf', 'curl', 'bow']) assert.ok(Math.abs(now[k] - last[k]) < .6, 'no sudden ' + k + ' at ' + when)
    if (now.seen !== last.seen) assert.ok(Math.abs(now.x) < .05 && Math.abs(last.x) < .2, 'she is behind the stones at ' + when)
    if (storms.some(e => t > e.start + HOUR && t < e.end - HOUR)) { assert.equal(now.seen, false, 'sheltered at ' + when); sheltered++ }
    seen += now.seen; all++; last = now
  }
  const world = fresh()
  for (let t = from; t < to; t += 11 * HOUR) for (const w of [world, ...(t < from + 8 * DAY ? [fresh()] : [])]) assert.deepEqual(catAt(t, w.at(t).active.find(e => e.type === 'whiteout'), true), cat(t))
  assert.ok(sheltered > 0)
  console.log(`the cat is on view ${Math.round(100 * seen / all)}% of the time`)
  assert.ok(seen / all > .5)
})
