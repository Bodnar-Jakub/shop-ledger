import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { serialize } from '../src/sim/save'
import { applyShop, newShop } from '../src/sim/shop'
import { addStock } from '../src/sim/stock'
import { dataDir, launch } from './helpers'
import { faceUntil, walkTo } from './walk'

test('crafting leaves time as you had it, clicks strike, and mashing E is harmless', async () => {
  const s = newShop(5), data = dataDir()
  s.gold = 5000
  for (const id of ['supplier1', 'workshop']) applyShop(s, { type: 'upgrade', id })
  addStock(s, 'iron', 9, 7); addStock(s, 'leather', 9, 7)
  mkdirSync(join(data, 'saves')); writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  const { app, page, errors } = await launch(data)
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.keyboard.press('Digit1')
  await walkTo(page, [6.3, -1.5], [-0.3, -1.5], [-0.3, -6.4], [-10.4, -6.4])
  await faceUntil(page, 'KeyD', /Work at the forge/)
  const stopped = page.getByRole('button', { name: 'Stopped' }), make = page.getByRole('button', { name: 'Make Dagger' })
  await page.keyboard.press('KeyE')
  await make.click()
  await page.getByRole('button', { name: 'Stop', exact: true }).waitFor()
  // Clicks on the scene strike.
  await page.mouse.click(300, 300)
  await page.getByText(/Strike 2 of 3/).waitFor()
  // Sent together, because key presses from outside arrive a slow frame apart.
  await page.evaluate(() => { for (let i = 0; i < 4; i++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true })) })
  // The menu is still there, and the clock waits again as it did before.
  await make.waitFor()
  await stopped.waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Stop', exact: true }).waitFor()
  // Even when it was stopped by hand, giving up and closing starts it again.
  await page.keyboard.press('Space')
  await stopped.waitFor()
  await page.keyboard.press('KeyE')
  await make.click()
  await page.getByRole('button', { name: 'Stop', exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog', { name: 'Forge' }).waitFor({ state: 'detached' })
  await page.waitForTimeout(300)
  expect(await stopped.count()).toBe(0)
  expect(errors).toEqual([])
  await app.close()
}, 170_000)
