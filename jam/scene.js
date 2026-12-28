import { existsSync, readFileSync } from 'node:fs'
import { worldTime, version } from './runtime.js'

export function scene(id = 'starter') {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error('Pass a scene ID, e.g. starter')
  const folder = './scenes/' + id
  const manifest = JSON.parse(readFileSync(folder + '/manifest.json', 'utf8'))
  const { epoch, reviewUTC, seed, engine } = manifest
  const instant = value => typeof value === 'string' && value.endsWith('Z') && Number.isFinite(Date.parse(value))
  if (manifest.id !== id || !seed || engine !== version || !instant(epoch)) {
    throw new Error('Check id, seed, engine and UTC epoch in manifest.json')
  }
  worldTime(manifest)
  if (!Array.isArray(reviewUTC) || reviewUTC.length !== 3 ||
      !reviewUTC.every((value, i) => instant(value) && (i === 0
        ? Date.parse(value) >= Date.parse(epoch)
        : Date.parse(value) > Date.parse(reviewUTC[i - 1])))) {
    throw new Error('Supply three increasing reviewUTC instants on or after the epoch')
  }
  const modulePath = name => folder + '/' + name + (existsSync(folder + '/' + name + '.ts') ? '.ts' : '.js')
  return { manifest, world: modulePath('world'), entry: modulePath('index') }
}
