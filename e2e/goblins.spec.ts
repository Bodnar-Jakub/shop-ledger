import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { REST_SPOTS } from '../src/sim/layout'
import { serialize } from '../src/sim/save'
import { applyShop, newShop } from '../src/sim/shop'
import type { GameState } from '../src/sim/types'
import { faceUntil, walkTo } from './walk'
import { dataDir, launch } from './helpers'

const SHOTS = process.env.SHOTS
test('teach a goblin a talent in the ledger, then talk to it in the shop', async () => {
  const s = newShop(9), data = dataDir()
  s.gold = 5000
  applyShop(s, { type: 'upgrade', id: 'nook' })
  applyShop(s, { type: 'hire', id: s.world!.candidates[0].id })
  const h = s.world!.helpers[0]
  Object.assign(h, { name: 'Pib', job: 'rest', path: [REST_SPOTS[0]] })
  h.soul.xp.carry = 300
  h.soul.ask = { id: 'purse', until: s.tick + 1400, sum: 20, item: '' }
  s.world!.crates = []; s.world!.deliveries = []
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  const { app, page, errors } = await launch(data)
  const shot = async (name: string) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 30_000 }) } }
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByText('Pib wants a word').waitFor()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Digit3')
  const card = page.getByRole('region', { name: 'Pib' })
  await shot('goblins')
  await card.getByRole('button', { name: 'Learn Pack mule' }).click()
  await card.getByText('Carries 4 more').waitFor()
  await page.getByLabel('Supper').selectOption('fine')
  await page.keyboard.press('Escape')
  const [x, z] = REST_SPOTS[0]
  await walkTo(page, [6.3, -1.5], [-0.3, -1.5], [-0.3, -6.4], [x + 1.1, -6.4], [x + 1.1, z])
  await faceUntil(page, 'KeyW', /Talk to Pib/)
  await page.keyboard.press('KeyE')
  const talk = page.getByRole('dialog', { name: 'Pib' })
  await shot('talk')
  await talk.getByRole('button', { name: /^Hand it to me/ }).click()
  await expect.poll(() => talk.getByText(/found 20 gold/).count()).toBe(0)
  await talk.getByRole('button', { name: 'Close' }).click()
  await app.close()
  const kept = JSON.parse(readFileSync(join(data, 'saves', 'slot-auto.json'), 'utf8')) as GameState, g = kept.world!.helpers[0]
  expect([g.soul.talents, g.soul.ask, kept.world!.meals]).toEqual([['pack'], null, 'fine'])
  expect(kept.ledger.some(e => e.cause.note === 'Gold Pib found' && e.amount === 20)).toBe(true)
  expect(errors).toEqual([])
}, 120_000)
