import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { FOLK } from '../src/sim/folk'
import { serialize } from '../src/sim/save'
import { dataDir, launch, resize } from './helpers'
import { faceUntil, walkTo } from './walk'

const SHOTS = process.env.SHOTS
test('a walk down the street: a bargain, their prices beside yours, and in the end their shop', async () => {
  const { s } = solo(11, 16, { haggles: true, hires: true })
  const r = s.world!.rival
  s.gold = 20_000
  r.won = FOLK.slice(0, 9)
  s.world!.customers = []
  const data = dataDir(), [b] = r.stalls, { left } = b
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  const { app, page, errors } = await launch(data)
  const shot = async (name: string) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${name}.png` }) } }
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByText('3 bargains at the market').waitFor()
  await page.getByText('Read the prices down the street').waitFor()
  await page.keyboard.press('Digit1')
  await walkTo(page, [6.3, -1.4], [3.4, -1.4], [-2, 4.5], [-2, 8.8], [11.9, 8.8])
  await faceUntil(page, 'KeyA', /today's bargain/)
  await shot('stall-street')
  await page.keyboard.press('KeyE')
  const stall = page.getByRole('dialog', { name: 'The barrow' })
  await stall.waitFor()
  await shot('stall')
  await stall.getByRole('button', { name: /^Buy all/ }).click()
  await stall.waitFor({ state: 'detached' })
  await page.getByText('2 bargains at the market').waitFor()
  await walkTo(page, [15.9, 8.4])
  await faceUntil(page, 'KeyD', /Read the prices of The Crooked Coin/)
  await page.keyboard.press('KeyE')
  const them = page.getByRole('dialog', { name: 'The Crooked Coin' })
  await them.getByRole('table', { name: 'Prices compared' }).waitFor()
  expect(await them.innerText()).toContain('9 of 80 townspeople')
  await shot('rival')
  await them.getByRole('button', { name: 'Leave' }).click()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Digit2')
  await page.getByRole('columnheader', { name: 'Theirs' }).waitFor()
  await shot('prices')
  await page.keyboard.press('Digit4')
  await page.getByRole('button', { name: /^Helpers \d/ }).click()
  await page.getByRole('button', { name: 'Buy Goblin scout' }).click()
  await page.keyboard.press('Digit2')
  await page.getByLabel('Follow their food').check()
  await shot('follow')
  await page.keyboard.press('Digit5')
  const card = page.getByRole('region', { name: 'The Crooked Coin' })
  await card.getByText(/of your visitors/).waitFor()
  await shot('market')
  // The smallest window the game allows. In the tests' smaller one, the last tab falls outside where fonts are wider than on Windows.
  await resize(app, 1180, 700)
  await page.getByText('Advanced stats').click()
  await card.getByText(/^Over there/).waitFor()
  await shot('market-advanced')
  await page.getByText('Advanced stats').click()
  await resize(app, 960, 600)
  await page.keyboard.press('Tab')
  await walkTo(page, [19.2, 8.4])
  await faceUntil(page, 'KeyD', /Talk to Silas Crook/)
  await page.keyboard.press('KeyE')
  await them.getByRole('button', { name: /^Buy the shop/ }).click()
  await them.waitFor({ state: 'detached' })
  await page.waitForTimeout(1200)
  await shot('bought')
  await page.keyboard.press('Tab')
  await card.getByText(/yours since day/).waitFor()
  expect(left).toBeGreaterThan(0)
  expect(errors).toEqual([])
  await app.close()
}, 170_000)
