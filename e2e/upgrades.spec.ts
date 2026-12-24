import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { serialize } from '../src/sim/save'
import { newShop } from '../src/sim/shop'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { dataDir, launch } from './helpers'
import { faceUntil, walkTo } from './walk'

const SHOTS = process.env.SHOTS
test('pay a milestone, make a choice, buy the boots and carry two crates', async () => {
  const s = newShop(9), data = dataDir()
  s.gold = 3000
  s.world!.crates = [{ id: 'b900', item: 'bread', qty: 6, x: 2.4, z: -9 }, { id: 'b901', item: 'dagger', qty: 2, x: 3.2, z: -9 }]
  s.world!.deliveries = []
  addStock(s, 'dagger', 2, 9)
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  const { app, page, errors } = await launch(data)
  const shot = async (name: string) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 30_000 }) } }
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Digit4')
  const boots = page.getByRole('article', { name: 'Good boots' })
  await boots.getByText('Crates you carry').waitFor()
  await boots.getByRole('button', { name: 'Buy Good boots' }).click()
  await boots.getByText('Owned').waitFor()
  await page.getByRole('button', { name: /^Debt and loan/ }).click()
  await page.getByRole('button', { name: 'Pay', exact: true }).click()
  await page.getByRole('button', { name: /^Choices 1 to make/ }).click()
  await page.getByRole('button', { name: "Choose A collector's name" }).click()
  await shot('choice')
  await page.getByRole('button', { name: "Keep A collector's name" }).click()
  await page.getByRole('article', { name: "A collector's name" }).getByText('Yours').waitFor()
  await page.getByRole('article', { name: 'Bulk contracts' }).getByText('Given up').waitFor()
  await page.keyboard.press('Tab')
  await walkTo(page, [6.6, -2.2], [6.6, -7.9], [2.4, -7.9])
  await faceUntil(page, 'KeyD', /Take (Bread|Dagger)/)
  const prompt = page.getByTestId('prompt'), hands = page.getByTestId('hands')
  const other = /Bread/.test(await prompt.innerText()) ? /Take Dagger/ : /Take Bread/
  await page.keyboard.press('KeyE')
  await hands.waitFor()
  // The other crate is offered with hands full. A step toward it helps where the first one was closer.
  await expect.poll(async () => { if (await prompt.count() && other.test(await prompt.innerText())) return true; await page.keyboard.press('KeyS', { delay: 250 }); return false }, { timeout: 20_000 }).toBe(true)
  await page.keyboard.press('KeyE')
  await hands.getByText(/under it/).waitFor()
  await shot('two')
  const first = (await hands.innerText()).match(/Carrying (\w+)/)![1]
  await page.keyboard.press('KeyX')
  await expect.poll(async () => (await hands.innerText()).match(/Carrying (\w+)/)![1]).not.toBe(first)
  await app.close()
  const kept = JSON.parse(readFileSync(join(data, 'saves', 'slot-auto.json'), 'utf8')) as GameState
  expect([kept.world!.hands!.qty + kept.world!.second!.qty, kept.upgrades]).toEqual([8, ['boots', 'collector']])
  expect(errors).toEqual([])
}, 170_000)
