// Lists every surface and model for the game: node tools/gfx/index.mjs. Run it after adding or removing files in public/gfx.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
const root = join(import.meta.dirname, '../..'), gfx = join(root, 'public/gfx')
const mats = Object.fromEntries(readdirSync(join(gfx, 'mat')).filter(f => f.endsWith('.json')).sort().map(f => [f.slice(0, -5), JSON.parse(readFileSync(join(gfx, 'mat', f), 'utf8'))]))
const models = readdirSync(join(gfx, 'models')).filter(f => f.endsWith('.glb')).sort().map(f => f.slice(0, -4))
writeFileSync(join(root, 'src/three/gfx-index.json'), JSON.stringify({ mats, models }, null, 1) + '\n')
console.log(Object.keys(mats).length, 'surfaces,', models.length, 'model files,', Math.round(models.reduce((n, m) => n + statSync(join(gfx, 'models', m + '.glb')).size, 0) / 1e6), 'MB of models')
