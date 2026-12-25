/** Draws the relic icons anew: node tools/relics/render.mjs [folder] [id ...]. They are kept in src/ui/relics. */
import { build } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const { chromium } = createRequire(import.meta.url)('playwright')
const here = dirname(fileURLToPath(import.meta.url)), [out = join(here, '../../src/ui/relics'), ...only] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const js = (await build({ entryPoints: [join(here, 'page.ts')], bundle: true, write: false, format: 'iife', logLevel: 'error' })).outputFiles[0].text
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const open = async () => { const p = await browser.newPage(); p.on('pageerror', e => console.log('error', String(e).slice(0, 300))); p.on('console', m => { if (m.type() === 'error') console.log(m.text().slice(0, 300)) }); await p.setContent('<body></body>'); await p.addScriptTag({ content: js }); return p }
const save = (name, url) => writeFileSync(join(out, `${name}.webp`), Buffer.from(url.split(',')[1], 'base64'))
const first = await open(), jobs = (await first.evaluate(() => ids)).filter(x => !only.length || only.includes(x)).map(x => ['object', x]).concat(!only.length || only.includes('shrine') ? [1, 2, 3].map(n => ['shrine', n]) : [])
await Promise.all([first, await open(), await open()].map(async p => { for (let j; (j = jobs.shift());) { try { const [k, x] = j; save(k === 'shrine' ? `shrine-${x}` : x, await p.evaluate(([k, x]) => (k === 'shrine' ? window.shrine(x, 320) : window.object(x, 288)), [k, x])) } catch (e) { console.log('failed', j[1], String(e).slice(0, 260)) } } }))
await browser.close()
