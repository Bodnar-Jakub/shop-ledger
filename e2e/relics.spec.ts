import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { serialize } from '../src/sim/save'
import { newShop, tickShop } from '../src/sim/shop'
import { DAY } from '../src/sim/state'
import type { GameState } from '../src/sim/types'
import { dataDir, launch, resize } from './helpers'

const SHOTS = process.env.SHOTS
test('put relics on show, buy a place and one from the dealer, and find it all after loading', async () => {
  const s = newShop(9), data = dataDir(), r = s.world!.relics
  s.tick = 59 * DAY + 20
  s.campaign.milestone = 3
  tickShop(s)
  r.owned = { tally: 1, bell: 2, clover: 1, glove: 1, frame: 3 }
  r.fresh = ['tally', 'bell']
  r.offers = [{ id: 'dice', price: 4000 }, { id: 'tally', price: 4000 }]
  s.gold = 20_000
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  const { app, page, errors } = await launch(data)
  page.setDefaultTimeout(30_000)
  const shot = async (name: string) => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 30_000 }) } }
  await page.getByRole('button', { name: /^Continue/ }).click()
  await resize(app, 1180, 700)
  await page.keyboard.press('Tab')
  await page.keyboard.press('BracketLeft')
  expect(await page.getByTestId('found').innerText()).toMatch(/^5 of/)
  for (const x of ['Tally stick', 'White glove']) {
    await page.getByRole('button', { name: `Pick ${x}` }).click()
    await page.getByRole('button', { name: 'Put it here' }).first().click()
    await page.getByText(x).first().waitFor()
  }
  await expect.poll(() => page.getByText('Can be changed tomorrow').count()).toBe(2)
  await page.getByRole('button', { name: 'Buy another place' }).click()
  await page.getByText('2 of 3 places used').waitFor()
  await page.getByRole('button', { name: 'Buy Loaded dice' }).click()
  await expect.poll(() => page.getByTestId('found').innerText()).toMatch(/^6 of/)
  await shot('relics')
  if (SHOTS) { await resize(app, 2560, 1440); await shot('relics-large'); await resize(app, 1180, 700) }
  await page.keyboard.press('Tab')
  await page.getByTestId('tally').waitFor()
  await shot('relics-hud')
  await app.close()
  const kept = (JSON.parse(readFileSync(join(data, 'saves', 'slot-auto.json'), 'utf8')) as GameState)
  expect(kept.world!.relics.places.map(p => p.id)).toEqual(['tally', 'glove', null])
  expect([kept.gold, kept.world!.relics.owned.dice, kept.world!.relics.fresh]).toEqual([6000, 1, []])
  expect(errors).toEqual([])
}, 170_000)
