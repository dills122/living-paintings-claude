import pkg from '../package.json' with { type: 'json' }
import { createWorld, HOUR } from 'ordinary-hours'

export const version = pkg.dependencies['ordinary-hours']

export function worldTime({ epoch, speed }, now = Date.now()) {
  const origin = Date.parse(epoch)
  if (!Number.isFinite(speed) || speed <= 0 || !Number.isFinite(origin)) {
    throw new RangeError('Use a UTC epoch and positive constant speed')
  }
  return origin + Math.floor((now - origin) * speed)
}

// A shared artistic baseline. Scenes can derive local light and weather in signals.
export function buildWorld(manifest, definition) {
  const { seed, epoch, engine } = manifest
  if (engine !== version || !seed) throw new Error('Check the engine version and explicit seed')
  return createWorld({
    ...definition,
    seed,
    epoch: Date.parse(epoch),
    signals(ctx) {
      const environment = {
        light: Math.max(0, -Math.cos(2 * Math.PI * ctx.dayProgress)),
        rain: Math.max(0, 2 * ctx.drift('weather/rain', 3 * HOUR) - 1),
        fog: ctx.drift('weather/fog', 6 * HOUR)
      }
      return { environment, ...definition.signals?.({ ...ctx, environment }) }
    }
  })
}
