import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { spawn } from '../src/sim/opportunities'
import { serialize } from '../src/sim/save'
import { applyShop, newShop } from '../src/sim/shop'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { dataDir, launch } from './helpers'
import { faceUntil, walkTo } from './walk'

function folder(change: (s: GameState) => void, upgrades: string[]) {
  const s = newShop(5), data = dataDir()
  s.gold = 20_000
  s.shop.capacity = 300
  for (const id of upgrades) applyShop(s, { type: 'upgrade', id })
  change(s)
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  return { data, saved: () => JSON.parse(readFileSync(join(data, 'saves', 'slot-auto.json'), 'utf8')) as GameState }
}

test('walk to the hatch, feed what lives there, and read the record', async () => {
  const { data, saved } = folder(s => { s.tick = 3 * 720 + 5; s.world!.crates = []; addStock(s, 'cheese', 4, 5); s.world!.hands = { item: 'cheese', qty: 4 } }, [])
  const { app, page, errors } = await launch(data)
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.keyboard.press('Digit1')
  await walkTo(page, [6.3, -1.5], [-0.3, -1.5], [-0.3, -6.5])
  await faceUntil(page, 'KeyD', /Feed Cheese/)
  await page.keyboard.press('KeyE')
  await page.getByRole('status').waitFor()
  await page.waitForTimeout(1500)
  await faceUntil(page, 'KeyD', /Feed Cheese/)
  await page.keyboard.press('KeyE')
  await page.waitForTimeout(500)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Digit9')
  await page.getByText('2 of 4 feedings left today').waitFor()
  await page.getByRole('table', { name: 'Feeding record' }).getByText('Food').waitFor()
  await page.keyboard.press('Escape')
  await app.close()
  const c = saved().world!.cellar
  expect(c.history.map(f => f.fed)).toEqual(['cheese', 'cheese'])
  expect(c.record.food!.fed).toBe(2)
  expect(saved().world!.hands!.qty).toBe(2)
  expect(errors).toEqual([])
}, 120_000)

test('equip and send a champion, fill an order and win a lot from the ledger', async () => {
  let reward = 0
  const { data, saved } = folder(s => {
    addStock(s, 'iron_sword', 1, 40); addStock(s, 'cap', 5, 10)
    const o = spawn(s, 'order')!, d = o.data as { item: string; qty: number; reward: number }
    d.item = 'cap'; d.qty = 3; reward = d.reward; o.endsAt = s.tick + 900
    spawn(s, 'lot')!.endsAt = s.tick + 900
  }, ['board', 'champion'])
  const { app, page, errors } = await launch(data)
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Digit7')
  await page.getByRole('button', { name: 'Hand it over' }).click()
  await page.getByLabel('Your bid').fill('400')
  await page.keyboard.press('Enter')
  await page.getByText('Nothing on the board right now').waitFor()
  await page.keyboard.press('Digit8')
  await page.getByLabel('Add weapons').selectOption('iron_sword')
  await page.getByRole('button', { name: 'Take back Iron sword' }).waitFor()
  // Choosing from a dropdown must not leave the keys dead.
  await page.getByLabel('Add armor').focus()
  await page.getByLabel('Add armor').selectOption('cap')
  await page.keyboard.press('Digit4')
  await page.getByRole('navigation', { name: 'Kinds of upgrades' }).waitFor()
  await page.keyboard.press('Digit8')
  await page.getByRole('button', { name: /^Send on / }).and(page.locator(':enabled')).first().click()
  await page.getByText(/On a mission, back in/).waitFor()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Digit3')
  await page.waitForTimeout(12_000)
  await app.close()
  const s = saved()
  expect(s.ledger.find(e => e.cause.kind === 'order')?.amount).toBe(reward)
  expect(s.ledger.some(e => e.cause.kind === 'lot')).toBe(true)
  expect(s.world!.deliveries).toEqual([])
  expect(s.champions[0].status).toBe('away')
  expect(s.champions[0].gear).toEqual(['iron_sword', 'cap'])
  expect(errors).toEqual([])
}, 90_000)
