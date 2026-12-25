import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { serialize } from '../src/sim/save'
import { newShop } from '../src/sim/shop'
import { DAY } from '../src/sim/state'
import type { GameState } from '../src/sim/types'
import { dataDir, launch, resize } from './helpers'

const SHOTS = process.env.SHOTS
test('collect rewards, buy a perk, hand the rival back, and find it all after loading', async () => {
  const s = newShop(9), data = dataDir()
  s.tick = 12 * DAY + 20
  s.world!.rival.bought = 11 * DAY
  Object.assign(s.world!.feats, { gold1: 100, haggle1: 100, bold: 400, picky: 500, 'core-trade-1': 700 })
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  const { app, page, errors } = await launch(data)
  page.setDefaultTimeout(20_000)
  const shot = async (name: string) => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 30_000 }) } }
  const stars = () => page.getByTestId('stars').innerText()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await resize(app, 1180, 700)
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: /Achievements$/ }).click()
  expect(await stars()).toBe('0')
  const buy = page.getByRole('button', { name: 'Buy Patient ear' })
  expect(await buy.isDisabled()).toBe(true)
  await shot('feats-start')
  await page.getByRole('button', { name: 'Collect Against the odds' }).click()
  await expect.poll(stars).toBe('2')
  await page.getByRole('button', { name: 'Collect all' }).click()
  await expect.poll(stars).toBe('5')
  await page.getByText('Customers accept 1% more').waitFor()
  await buy.click()
  await expect.poll(stars).toBe('4')
  await page.getByText('You changed this today').waitFor()
  await page.getByRole('button', { name: 'Earned', exact: true }).click()
  await page.getByText('Against the odds').waitFor()
  await expect.poll(() => page.getByText('Mind reader').count()).toBe(0)
  await page.getByRole('button', { name: 'All', exact: true }).click()
  await shot('feats-after')
  if (SHOTS) { await resize(app, 2560, 1440); await shot('feats-large'); await resize(app, 1180, 700) }
  await page.keyboard.press('Digit5')
  await page.getByRole('button', { name: 'Hand it back to Silas' }).click()
  await shot('feats-handback')
  await page.getByRole('button', { name: 'Yes, hand it back' }).click()
  await expect.poll(() => page.getByText('Yes, hand it back').count()).toBe(0)
  await app.close()
  const kept = JSON.parse(readFileSync(join(data, 'saves', 'slot-auto.json'), 'utf8')) as GameState
  expect(kept.world!.stars.perks).toEqual({ ear: 1 })
  expect(kept.world!.rival.bought).toBe(null)
  const again = await launch(data)
  again.page.setDefaultTimeout(20_000)
  await again.page.getByRole('button', { name: /^Continue/ }).click()
  await again.page.keyboard.press('Tab')
  await again.page.getByRole('button', { name: /Achievements$/ }).click()
  await expect.poll(() => again.page.getByTestId('stars').innerText()).toBe('4')
  await again.app.close()
  expect([...errors, ...again.errors]).toEqual([])
}, 170_000)

test('perks show on the other pages, can be taken back, and a failed try says why', async () => {
  const s = newShop(9), data = dataDir(), w = s.world!
  s.tick = 12 * DAY + 20
  Object.assign(w.feats, { gold1: 1, brink: 1, mind: 1, wonders: 1, 'core-trade-1': 1, 'core-cellar-1': 1, 'core-cellar-2': 1 })
  w.stars.collected = Object.keys(w.feats)
  w.stars.perks = { showcase: 1, helping: 1 }
  w.stars.since = { showcase: 3, helping: 3 }
  w.trials.why.onetrick = 'Earned 700 of 1,000 with food alone'
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  const { app, page, errors } = await launch(data)
  page.setDefaultTimeout(30_000)
  await page.getByRole('button', { name: /^Continue/ }).click()
  await resize(app, 1180, 700)
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: /Cellar$/ }).click()
  await page.getByText('5 of 5 feedings', { exact: false }).first().waitFor()
  await page.getByRole('button', { name: /Achievements$/ }).click()
  await page.getByText('Last try: Earned 700 of 1,000 with food alone').waitFor()
  await page.getByLabel('Showcase item').selectOption('dagger')
  await expect.poll(() => page.getByLabel('Showcase item').isDisabled()).toBe(true)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/feats-perks.png`, timeout: 30_000 })
  await page.getByRole('button', { name: 'Take back Second helping' }).click()
  await expect.poll(() => page.getByRole('button', { name: 'Take back Second helping' }).count()).toBe(0)
  await app.close()
  const kept = JSON.parse(readFileSync(join(data, 'saves', 'slot-auto.json'), 'utf8')) as GameState
  expect(kept.world!.stars.showcase).toEqual({ item: 'dagger', day: 13 })
  expect(kept.world!.stars.perks).toEqual({ showcase: 1 })
  expect(errors).toEqual([])
}, 170_000)
