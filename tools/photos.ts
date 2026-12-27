// Photographs the 3D shop without starting the game:
//   npx tsx tools/photos.ts <folder> [low|medium|high|lineup|items|sheet|study|live|model] [comma list of spots] [own=all] [season=winter] [golems]
// Pictures go to shots/<folder>. "live" plays on and photographs customers close by. "study" shows faces, steps and gestures. "lineup" shows every character, "items" all goods, "sheet" their pictures in the ledger.
import { build } from 'esbuild'
import { copyFileSync, existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { looks } from './looks'
import { deserialize } from '../src/sim/save'
import type { GameState } from '../src/sim/types'
import { solo } from '../src/bots/solo'
import { ALL_UPGRADES, applyShop, tickShop } from '../src/sim/shop'
import { ITEMS } from '../src/sim/catalog'
import { phase, sought, waitingAt } from '../src/sim/night'
import { PLINTHS } from '../src/sim/layout'
import { SEASON_IDS, seasonOf } from '../src/sim/seasons'
import { DAY, dayOf } from '../src/sim/state'
import { addStock } from '../src/sim/stock'
const [dir, quality = 'high', only = ''] = process.argv.slice(2)
const root = join(import.meta.dirname, '..'), here = join(root, 'shots')
mkdirSync(here, { recursive: true })
if (!existsSync(here + '/state.json')) {
  const { s } = solo(3, 80, { haggles: true, slow: 5, hires: true, feeds: true, deals: true, hero: true, far: true })
  for (const id of ['training', 'orderbook', 'tools', 'beds', 'loft', 'bunks', 'hall', 'golems']) applyShop(s, { type: 'upgrade', id })
  applyShop(s, { type: 'buildGolem' }); applyShop(s, { type: 'buildGolem' })
  while (s.world!.helpers.length < s.world!.slots && s.world!.candidates.length) if (!applyShop(s, { type: 'hire', id: s.world!.candidates[0].id }).ok) break
  s.world!.helpers.forEach((h, i) => applyShop(s, { type: 'setJob', helper: h.id, job: (['craft', 'carry', 'counter', 'carry'] as const)[i % 4] }))
  for (let i = 0; i < 130; i++) tickShop(s)
  writeFileSync(here + '/state.json', JSON.stringify(s))
}
const kept = deserialize(readFileSync(here + '/state.json', 'utf8'))
if (!kept.ok) throw new Error(kept.error)
const s: GameState = kept.state
// A market evening, with buyers before your stall.
if (only.includes('night')) {
  s.gold = Math.max(s.gold, 3000)
  while (phase(s) !== 'before') tickShop(s)
  applyShop(s, { type: 'rentNight' })
  for (const i of ITEMS) if (sought(s, dayOf(s.tick)).includes(i.category) && i.basePrice > 30) { addStock(s, i.id, 3, 5); applyShop(s, { type: 'stockNight', item: i.id, qty: 3 }) }
  applyShop(s, { type: 'fillNight' })
  while (phase(s) !== 'open' || waitingAt(s.world!.night.stall).length < 3) tickShop(s)
}
// "own=all", "own=none" or "own=rack+vault" says which upgrades the shop has, to see them come and go.
const own = process.argv.find(x => x.startsWith('own='))?.slice(4)
if (own) { const all = ALL_UPGRADES.map(u => u.id); s.upgrades = own === 'all' ? [...new Set([...s.upgrades, ...all])] : [...s.upgrades.filter(id => !all.includes(id) || id === 'workshop'), ...(own === 'none' ? [] : own.split('+'))] }
// "season=winter" moves the shop on by whole days to that time of year. Only what the pictures need goes along: everything else that waits for a moment is long due.
const season = process.argv.find(x => x.startsWith('season='))?.slice(7)
if (season) {
  if (!SEASON_IDS.includes(season as never)) throw new Error('season is one of ' + SEASON_IDS.join(', '))
  const from = s.tick
  while (seasonOf(s) !== season) s.tick += DAY
  const by = s.tick - from
  for (const h of s.world!.helpers) { h.t0 += by; h.t1 += by; h.until += by }
  for (const c of s.world!.customers) c.until += by
}
// "golems" gives the shop one of each body, standing on its stone.
if (process.argv.includes('golems')) {
  s.upgrades = [...new Set([...s.upgrades, 'golems', 'plinth2', 'plinth3'])]
  const first = s.world!.helpers.find(h => h.kind === 'golem')!
  s.world!.helpers = [...s.world!.helpers.filter(h => h.kind !== 'golem'), ...(['porter', 'smith', 'guardian'] as const).map((body, i) => ({ ...first, id: `golem${i}`, look: i, body, path: [PLINTHS[i]], task: null, hands: null, stopped: '' as const, t0: s.tick, t1: s.tick, until: s.tick }))]
}
const P = Math.PI
const spots = [['blaze', 5.1, 9.7, P, 0.08], ['well', 9.4, 10.4, P - 0.1, 0.1], ['recess', 12.2, 7.6, 0.1, 0.12], ['stallup', 12.9, 8.9, P + 0.25, 0.1], ['loft', -2.2, -7.2, P - 0.45, -0.05], ['vault', -0.3, -4.9, -0.45, 0.1], ['cases', 3, 1.2, -0.45, 0.02], ['eastwall', 4, 1.6, -P / 2, 0.02], ['bell', -3, 0.6, P / 2, 0.02], ['coach', -4.5, 9.4, P / 2 + 0.05, 0.02], ['crier', -3.2, 8.8, P * 0.82, 0.02], ['counter', 6.7, 0.9, P / 2, 0.2], ['shop', -1, 5.4, 0.35, 0.15], ['shelves', -3.6, -0.6, -P * 0.75 + P, 0.1], ['store', -1.2, -5, 0.6 - P / 2 + P, 0.25], ['faces', -2.2, -2.1, 2.9, 0.05], ['queue', 1.6, 4.4, -0.9, 0.05], ['gobs', -3, -7.3, 3.0, 0.1], ['hatch', -0.9, -6.6, P * 0.1, 0.75], ['work', -7.6, -5.6, -P / 2 + P, 0.15], ['yard', 3, -5.2, 0.4, 0.2], ['street', 1, 9.6, P + 0.4 - P, 0.1], ['door', -2, 8.8, 0.1, 0.05], ['till', 2.5, 1.2, -P / 2, 0.1], ['east', 4, 9.4, -P / 2, 0.08], ['market', 12.6, 8.4, -P / 2 - 0.25, 0.12], ['rival', 19.2, 9.3, 0, 0.06], ['prices', 15.6, 8.5, 0.05, 0.02], ['stall', 25.6, 8.6, P, 0.08], ['home', 24, 9, P / 2 - 0.05, 0.1], ['fire', 3.2, 8.6, P + 0.05, 0.06], ['hens', 5, -7.6, P + 0.55, 0.3], ['lane', 8.3, 9.3, P * 2 - 0.25 - P, 0.06], ['race', -2, 9.6, P, 0.05, null, 70.2], ['cart', -1.5, 9.6, P + 0.2, 0.05, null, 15], ['cat', -3.6, 10, P, 0.25], ['dog', 6.2, 10.1, P * 0.72, 0.4], ['front', -1, 10.9, 0.12, 0.02], ['night', 14.2, 7.9, P - 0.35, 0.08], ['nightback', 14.9, 10.95, 0.25, 0.12], ['nightstreet', 10.4, 8.7, -P / 2, 0.1], ['nightfar', 25.8, 8.6, P / 2, 0.08], ['plinths', -9.7, -5.1, P / 2 - 0.42, 0.08], ['yard2', 2.6, -8.8, P + 0.9, 0.05], ['west', -2.4, 9.8, P / 2 - 0.45, 0], ['market2', 26, 8.3, P / 2 - 0.2, 0.08], ['outlook', -2, 3.4, P, 0.05], ['title', 0, 0, 0, 0]].filter(x => !only || only.split(',').includes(x[0] as string))
const { outputFiles } = await build({ entryPoints: [join(root, 'tools/photo-page.ts')], bundle: true, format: 'iife', write: false, nodePaths: [join(root, 'node_modules')] })
// The page has no address, so the fonts go in with it.
const fonts = [...readFileSync(join(root, 'src/ui/tavern.css'), 'utf8').matchAll(/@font-face \{.*\}/g)].map(m => m[0].replace(/url\('\.(.*?)'\)/, (_, f) => `url(data:font/woff2;base64,${readFileSync(join(root, 'src/ui', f)).toString('base64')})`)).join('')
// At most two sets of pictures are drawn at a time on this computer, however many people work on it: more only makes everyone wait.
const locks = join(tmpdir(), 'shop-ledger-photos')
mkdirSync(locks, { recursive: true })
const mineAt = await (async () => { for (;;) { for (const n of [0, 1]) { const f = join(locks, String(n)); try { writeFileSync(f, String(process.pid), { flag: 'wx' }); return f } catch { try { process.kill(Number(readFileSync(f, 'utf8')), 0) } catch { rmSync(f, { force: true }) } } } await new Promise(r => setTimeout(r, 500)) } })()
process.on('exit', () => rmSync(mineAt, { force: true }))
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
mkdirSync(`${here}/${dir}`, { recursive: true })
await Promise.all([0].map(async k => {
  const mine = spots; if (!(mine.length || quality === 'model') || ((quality === 'lineup' || quality === 'study' || quality === 'live' || quality === 'items' || quality === 'sheet') && k)) return
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('console', m => { if (m.type() !== 'log') console.log(m.text().slice(0, 1600)) }); page.on('pageerror', e => console.log('ERR', e.message))
  await page.route('http://shop.local/**', r => { const p = new URL(r.request().url()).pathname; if (p === '/') return r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }); const f = join(root, 'public', decodeURIComponent(p)); return existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }) })
  await page.goto('http://shop.local/')
  await page.setContent(`<style>${fonts}</style><body style="margin:0"><canvas style="width:100vw;height:100vh"></canvas>`)
  await page.evaluate(() => Promise.allSettled([...document.fonts].map(f => f.load())))
  await page.addScriptTag({ content: outputFiles[0].text })
  await page.waitForFunction(() => (window as any).ready, null, { timeout: 120_000 })
  const out = await page.evaluate(async ([s, m, q, o]) => q === 'model' ? (window as any).model(o) : q === 'lineup' || q === 'study' || q === 'live' || q === 'items' || q === 'sheet' ? (window as any)[q](s) : (window as any).shoot(s, m, q), [s, mine, quality, only] as any) as Record<string, string>
  for (const [n, d] of Object.entries(out)) if (n.startsWith('draws')) console.log(n, d); else writeFileSync(`${here}/${dir}/${n}.png`, Buffer.from(d.split(',')[1], 'base64'))
}))
if (quality === 'sheet') { copyFileSync(`${here}/${dir}/sheet.png`, join(root, 'src/ui/items.png')); writeFileSync(join(root, 'src/ui/items.sha'), looks() + '\n'); console.log('src/ui/items.png is new') }
await browser.close()
