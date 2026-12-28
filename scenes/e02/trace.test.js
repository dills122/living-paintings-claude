// The lasting trace: what leaves the ship is on the hill, and nowhere else.
//   node --test scenes/e02/trace.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildWorld, worldTime } from '../../jam/runtime.js'
import { DAY, HOUR } from '../../engine/living-timeline.js'
import definition from './world.js'
import { PARTS, GALLERY } from './ship.js'

const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'))
const epoch = Date.parse(manifest.epoch), fresh = () => buildWorld(manifest, definition)
const [before, during, after] = manifest.reviewUTC.map(Date.parse)
const count = (state, where) => [...state.where].filter(x => x === where).length
const onHill = state => state.houses.reduce((n, h) => n + h.n, 0) + state.repairs

test('every load is in exactly one place, through one whole wreck and into the next', () => {
  const world = fresh()
  let last = -1
  for (let t = epoch; t < epoch + 260 * DAY; t += 2 * HOUR) {
    const { state } = world.at(t)
    assert.equal(state.where.length, PARTS.length)
    assert.match(state.where, /^[slbkh]+$/)
    assert.ok(count(state, 'l') <= 1, 'one sledge')
    assert.deepEqual(state.sand.map(x => x.part).sort(), [...state.where].flatMap((x, i) => x === 'b' ? [i] : []).sort())
    assert.deepEqual([...state.stack].sort(), [...state.where].flatMap((x, i) => x === 'k' ? [i] : []).sort())
    assert.equal(onHill(state), state.hull * PARTS.length + count(state, 'h'), 'the village is made only of what left the ships')
    assert.ok(onHill(state) >= last, 'the village never loses a load'); last = onHill(state)
  }
})

test('the stern is aboard, then crossing, then a lit hall on the hill', () => {
  const world = fresh(), hall = s => s.houses.filter(h => h.kind === 'gallery').length
  const [a, b, c] = [before, during, after].map(t => structuredClone(world.at(t).state))
  assert.deepEqual([a.where[GALLERY], b.where[GALLERY], c.where[GALLERY]], ['s', 'l', 'h'])
  assert.deepEqual([hall(a), hall(b), hall(c)], [0, 0, 1])
  assert.ok(count(a, 's') > count(b, 's') && count(c, 's') === 0)
  assert.ok(a.houses.length < b.houses.length && b.houses.length < c.houses.length)
  // The work is over. A month later the hall still stands and the bare keel is still in the sand.
  const later = world.at(after + 30 * DAY).state
  assert.equal(hall(later), 1); assert.deepEqual(later.keels, [0])
})

test('a load dropped for the cutter stays where it fell until the next big tide', () => {
  const cutters = fresh().events(epoch, epoch + 180 * DAY).filter(e => e.type === 'cutter'), world = fresh()
  let seen = 0
  for (const { start, end } of cutters) {
    const was = world.at(start - 1).state, now = world.at(start).state
    assert.equal(now.dark, true)
    if (!was.where.includes('l')) continue
    seen++
    const load = now.sand.at(-1)
    assert.equal(now.where[load.part], 'b')
    assert.deepEqual(world.at(end + 12 * HOUR).state.sand.find(x => x.part === load.part), load, 'still there next day')
    assert.equal(world.at(start + 40 * DAY).state.where[load.part] ?? 'h', 'h', 'fetched and built in the end')
  }
  assert.ok(seen >= 3, 'the cutter has caught them ' + seen + ' times')
})

test('sledge tracks last until the tide returns', () => {
  const world = fresh(), low = world.events(epoch, epoch + 20 * DAY).filter(e => e.type === 'lowwater').at(-2)
  assert.ok(world.at(low.end - 1).state.tracks.length > 0)
  assert.equal(world.at(low.end).state.tracks.length, 0)
})

test('the bay is never empty for more than three real minutes in the month after the freeze', () => {
  const world = fresh(), from = worldTime(manifest, Date.parse('2026-12-28T05:26:00Z')), to = from + 30 * 24 * DAY
  // `end` runs on from one event to the next, so any stretch with nobody about shows as a gap.
  let end = from, longest = 0
  for (const e of world.events(from - DAY, to)) {
    if (!['skiff', 'cockle', 'lowwater'].includes(e.type)) continue
    longest = Math.max(longest, e.start - end); end = Math.max(end, e.end)
  }
  const minutes = longest / manifest.speed / 60000
  console.log('longest stretch with nobody about: ' + minutes.toFixed(1) + ' real minutes')
  assert.ok(minutes < 3)
})

test('a fresh read is quick at the freeze and 30 days later', () => {
  for (const wall of ['2026-12-28T05:26:00Z', '2027-01-27T05:26:00Z']) {
    const start = performance.now()
    fresh().at(worldTime(manifest, Date.parse(wall)))
    const ms = performance.now() - start
    console.log('cold read for ' + wall + ': ' + ms.toFixed(0) + ' ms')
    assert.ok(ms < 5000)
  }
})
