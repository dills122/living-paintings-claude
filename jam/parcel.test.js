import test from 'node:test'
import assert from 'node:assert/strict'
import fixture from './parcel.json' with { type: 'json' }
import manifest from '../scenes/starter/manifest.json' with { type: 'json' }
import timeline from '../scenes/starter/world.js'
import { buildWorld, worldTime } from './runtime.js'

const fresh = () => buildWorld(manifest, timeline)

test('the published samples show before, during and after', () => {
  const world = fresh()
  assert.equal(world.seed, fixture.seed)
  assert.equal(manifest.epoch, fixture.epoch)
  assert.deepEqual(manifest.reviewUTC, fixture.samples.map(s => s.at))
  for (const sample of fixture.samples) {
    const { state, signals } = world.at(Date.parse(sample.at))
    assert.equal(state.parcel, sample.parcel)
    assert.equal(signals.lamp, sample.lamp)
    assert.equal(signals.sunDeg, sample.sunDeg)
    assert.deepEqual(signals.weather, sample.weather)
  }
})

test('arrival and pickup are inclusive, persist after rewind and match a fresh read', () => {
  const world = fresh()
  const start = Date.parse(fixture.arrival)
  const end = Date.parse(fixture.pickup)
  assert.equal(world.at(start - 1).state.parcel, 'absent')
  assert.equal(world.at(start).state.parcel, 'present')
  assert.equal(world.at(end - 1).state.parcel, 'present')
  const pickup = world.at(end)
  assert.equal(pickup.state.parcel, 'collected')
  assert.deepEqual(fresh().at(end), pickup)
  assert.equal(world.at(start).state.parcel, 'present')
  assert.deepEqual(world.at(end), pickup)
  assert.equal(world.at(end + 86400000).state.parcel, 'collected')
  assert.deepEqual(world.events(start, end + 1).map(e => e.type), ['arrival', 'pickup'])
})

test('time away counts once at a constant rate and detached drawing data is harmless', () => {
  const epoch = Date.parse(manifest.epoch)
  const now = epoch + 60000
  assert.equal(worldTime({ ...manifest, speed: 60 }, now), epoch + 3600000)
  const world = fresh()
  const time = Date.parse(fixture.pickup)
  const frame = world.at(time)
  frame.state.parcel = 'changed by drawing'
  assert.deepEqual(world.at(time), fresh().at(time))
  assert.throws(() => world.at(epoch - 1), RangeError)
})
