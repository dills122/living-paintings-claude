// Builds the gallery into gallery/dist: npm run build
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { version } from '../jam/runtime.js'

const here = dirname(fileURLToPath(import.meta.url)), root = dirname(here), dist = join(here, 'dist')
const ids = ['e01', 'e02', 'e03', 'e04', 'e05', 'e06', 'e07', 'e08', 'e09', 'e10']
rmSync(dist, { recursive: true, force: true })
mkdirSync(join(dist, 'entries'), { recursive: true })

const worlds = await Promise.all(ids.map(async id => {
  const { title, style, engine, seed, epoch, speed, zone, reviewUTC } = JSON.parse(readFileSync(join(root, 'scenes', id, 'manifest.json'), 'utf8'))
  if (engine !== version) throw new Error('Unexpected engine version for ' + id)
  await build({
    stdin: { resolveDir: root, contents: `
      import definition from './scenes/${id}/world.js'
      import { buildWorld, worldTime } from './jam/runtime.js'
      export { mount } from './scenes/${id}/index.js'
      const manifest = ${JSON.stringify({ id, seed, engine, epoch, speed })}
      import { playback } from './gallery/playback.js'
      export const open = now => playback(manifest, () => buildWorld(manifest, definition), worldTime, now)` },
    outfile: join(dist, 'entries', id + '.js'), format: 'esm', bundle: true, minify: true, legalComments: 'eof'
  })
  return [id, { title: title.replaceAll("'", '’'), style, epoch, speed, zone, review: reviewUTC }]
}))
const page = readFileSync(join(here, 'index.html'), 'utf8')
writeFileSync(join(dist, 'index.html'), page.replace('/*WORLDS*/{}', JSON.stringify(Object.fromEntries(worlds)).replaceAll('<', '\\u003c')))
cpSync(join(here, 'player.js'), join(dist, 'player.js'))
cpSync(join(here, 'stills'), join(dist, 'stills'), { recursive: true })
const text = path => readFileSync(join(root, path), 'utf8').trim()
writeFileSync(join(dist, 'credits.txt'), `Living Paintings\n\nEvery painting is drawn by code. No outside images, sounds or models are used.\nThe typefaces are Gloock and Figtree, loaded from Google Fonts.\n\nOrdinary Hours ${version}\n\n${text('node_modules/ordinary-hours/LICENSE')}\n\nThree.js 0.185.1\n\n${text('node_modules/three/LICENSE')}\n`)
console.log(`Built ${worlds.length} paintings into ${dist}`)
