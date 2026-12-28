// The trace: a gale overburns the chambers it catches, and seven days later their
// bricks go into the viaduct as black bands that never leave.
//   node --test scenes/e03/trace.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import manifest from './manifest.json' with { type: 'json' }
import definition, { ARCHES, BANDS, LAG } from './world.js'
import { DAY, HOUR } from '../../engine/living-timeline.js'
import { buildWorld, worldTime } from '../../jam/runtime.js'

const epoch = Date.parse(manifest.epoch)
const fresh = () => buildWorld(manifest, definition)
const [before, during, after] = manifest.reviewUTC.map(Date.parse)
const gales = (from, to) => fresh().events(from, to).filter(event => event.type === 'gale')

// Which chambers did these gales overburn? Worked out from the gales alone, not from the state.
function burntDays(list) {
  const days = new Set()
  for (const { start, end } of list) {
    const first = Math.floor((start - epoch) / DAY)
    for (let day = first; epoch + day * DAY < end; day++) days.add(day)
  }
  return [...days]
}

test('every black band matches a gale seven days earlier, and no other band is black', () => {
  const until = epoch + 900 * DAY
  const { state } = fresh().at(until)
  const expected = burntDays(gales(epoch, until)).map(day => day + LAG).filter(band => band < state.laid)
  assert.ok(expected.length > 40, 'the seed should bring plenty of gales')
  assert.deepEqual(state.black, expected.sort((a, b) => a - b))
})

test('the review gale is absent before, blowing during, over after, and its stripe remains', () => {
  const world = fresh()
  const a = world.at(before), b = world.at(during), c = world.at(after)
  assert.equal(a.signals.gale, 0)
  assert.ok(b.signals.gale > 0.99)
  assert.equal(c.signals.gale, 0)
  assert.equal(c.active.length, 0)
  // The gale blowing in the middle frame. A later one may already be on its way into the wall.
  const review = gales(before, after).filter(({ start, end }) => start <= during && during < end)
  assert.equal(review.length, 1)
  const stripe = burntDays(review).map(day => day + LAG)
  assert.ok(stripe.length >= 3)
  assert.ok(stripe.every(band => !a.state.black.includes(band) && a.state.laid <= band))
  assert.ok(stripe.every(band => c.state.black.includes(band)))
  assert.equal(a.signals.hour, c.signals.hour)                                    // same place on the dial
  assert.equal(Math.floor(c.state.laid / BANDS) - Math.floor(a.state.laid / BANDS), 3) // three arches longer
  // Still there a month of real time later, on a direct seek, and when played there day by day.
  const later = after + 30 * 24 * DAY, direct = fresh().at(later)
  assert.ok(stripe.every(band => direct.state.black.includes(band)))
  for (let t = after; t < later; t += DAY) world.at(t)
  assert.deepEqual(world.at(later), direct)
})

test('one band is laid each world day until forty-eight arches stand', () => {
  for (const day of [0, 1, 24, 341, ARCHES * BANDS - 1, ARCHES * BANDS + 50]) {
    assert.equal(fresh().at(epoch + day * DAY + 11 * HOUR).state.laid, Math.min(day + 1, ARCHES * BANDS))
  }
})

test('smoke never jumps when the wind changes', () => {
  // A quarter of a viewer's second at a time for an hour either side of each change in the gale's
  // curve (start, full strength, easing, end), and ten times wider steps through the rest of it.
  const [gale] = gales(before, after), world = fresh(), quarter = 6000, length = gale.end - gale.start
  const turns = [0, 0.2, 0.8, 1].map(p => gale.start + p * length)
  let t = gale.start - HOUR, last = world.at(t).signals, fastest = 0, turn = 0
  while (t < gale.end + HOUR) {
    const wide = turns.some(at => Math.abs(t - at) <= HOUR + 10 * quarter) ? 1 : 10
    t += wide * quarter
    const next = world.at(t).signals
    assert.ok(next.blown >= last.blown - 1e-9)
    fastest = Math.max(fastest, (next.blown - last.blown) / wide)
    turn = Math.max(turn, Math.abs(next.gale - last.gale) / wide, Math.abs(next.breeze - last.breeze) / wide)
    last = next
  }
  assert.ok(fastest <= 0.2501, `drift per quarter second ${fastest}`)
  assert.ok(turn < 0.005, `lean per quarter second ${turn}`)
})

test('a fresh read is quick at the freeze and thirty days later', () => {
  for (const now of ['2026-12-28T05:26:00Z', '2027-01-27T05:26:00Z']) {
    const start = performance.now()
    const { state } = fresh().at(worldTime(manifest, Date.parse(now)))
    const ms = performance.now() - start
    console.log(`fresh read at ${now}: ${ms.toFixed(1)} ms, ${state.laid} bands, ${state.black.length} black`)
    assert.ok(ms < 5000)
  }
})
