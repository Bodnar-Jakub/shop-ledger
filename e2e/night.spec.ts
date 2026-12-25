import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { ITEMS } from '../src/sim/catalog'
import { NIGHT, sought } from '../src/sim/night'
import { serialize } from '../src/sim/save'
import { DAY } from '../src/sim/state'
import { addStock } from '../src/sim/stock'
import { dataDir, launch } from './helpers'
import { faceUntil, walkTo } from './walk'

const SHOTS = process.env.SHOTS
test('a night at the market: rent a stall, fill it, sell by hand and read the results', async () => {
  const { s } = solo(11, 6, { haggles: true })

  // The afternoon of the seventh day, with something to sell. The walk there takes about an hour of it.
  s.tick = 6 * DAY + NIGHT.opens - 75
  s.gold = 900; s.shop.capacity = 200
  s.world!.customers = []; s.haggles = []; s.world!.hands = null; s.world!.deliveries = []
  const hot = sought(s, 7).map(c => ITEMS.find(i => i.category === c && i.basePrice >= 10)!)
  for (const i of hot) addStock(s, i.id, 12, i.basePrice * 0.6)
  const data = dataDir()
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  const { app, page, errors } = await launch(data)
  // With the crowd in view, drawing in software can take seconds to settle.
  page.setDefaultTimeout(30_000)
  const shot = async (name: string) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 30_000 }) } }
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByRole('region', { name: 'Town news' }).getByText(/You have no stall/).waitFor()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Digit5')
  await page.getByRole('region', { name: 'Night market' }).getByText(/tonight, opens in/).waitFor()
  await shot('night-page')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Digit1')
  await walkTo(page, [6.3, -1.4], [3.4, -1.4], [-2, 4.5], [-2, 8.5], [15.3, 8.5])
  await faceUntil(page, 'KeyA', /Rent this stall|Look after your stall/)
  await page.keyboard.press('KeyE')
  const stall = page.getByRole('dialog', { name: 'Night market stall' })
  await stall.getByRole('button', { name: /^Rent the stall/ }).click()
  await shot('night-empty')
  await stall.getByRole('button', { name: `Bring 5 ${hot[0].name}` }).click()
  await stall.getByText('Room for 15 more').waitFor()
  await stall.getByRole('button', { name: 'Raise the stall price' }).click()
  await expect.poll(() => stall.getByLabel('Stall price over market').inputValue()).toBe('40')
  await stall.getByRole('button', { name: 'Lower the stall price' }).click()
  await stall.getByRole('button', { name: 'Fill it for me' }).click()
  await stall.getByText('The stall is full').waitFor()
  await shot('night-full')
  await stall.getByRole('button', { name: /^(Done|Back to selling)$/ }).click()
  await stall.waitFor({ state: 'detached' })
  // Sell by hand until three have bought in a row.
  const prompt = page.getByTestId('prompt'), corner = page.getByRole('region', { name: 'Town news' })
  let sold = 0
  for (let i = 0; i < 400 && sold < 3; i++) {
    if (await prompt.count() && /^E Sell/.test((await prompt.innerText()).replace(/\s+/g, ' '))) { if (!sold) await shot('night-sell'); await page.keyboard.press('KeyE'); sold++ }
    await page.waitForTimeout(150)
  }
  expect(sold).toBe(3)
  await corner.getByText(/in a row/).waitFor()
  await shot('night-corner')
  await page.keyboard.press('Digit3')
  const over = page.getByRole('dialog', { name: 'Night market results' })
  await over.waitFor({ timeout: 70_000 })
  await over.getByText(/Your first night market/).waitFor()
  await shot('night-over')
  await over.getByRole('button', { name: 'Good night' }).click()
  await over.waitFor({ state: 'detached' })
  await page.waitForTimeout(500)
  expect(await over.count()).toBe(0)
  expect(errors).toEqual([])
  await app.close()
}, 240_000)
