import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright'
import { expect, test } from 'vitest'
import { serialize } from '../src/sim/save'
import { newShop } from '../src/sim/shop'
import { dataDir, launch } from './helpers'

const captured = (page: Page) => page.evaluate(() => document.pointerLockElement !== null)
const until = async (page: Page, want: boolean) => { for (let i = 0; i < 60 && (await captured(page)) !== want; i++) await page.waitForTimeout(100); expect(await captured(page)).toBe(want) }

test('the mouse is only captured while you walk', async () => {
  const { app, page } = await launch(dataDir())
  await page.mouse.click(40, 300)
  await page.waitForTimeout(300)
  expect(await captured(page)).toBe(false)
  await page.getByRole('button', { name: 'New game' }).click()
  await page.mouse.click(300, 300)
  await page.waitForTimeout(300)
  expect(await captured(page)).toBe(false)
  await page.getByRole('button', { name: 'Skip guide' }).click()
  await until(page, true)
  // Stopped with Space, a click goes on.
  await page.keyboard.press('Space')
  await page.getByText(/Time is stopped/).waitFor()
  await page.mouse.click(300, 300)
  await page.getByText(/Time is stopped/).waitFor({ state: 'detached' })
  // Held down, Tab opens the ledger once.
  await page.keyboard.down('Tab'); await page.keyboard.down('Tab'); await page.keyboard.down('Tab'); await page.keyboard.up('Tab')
  await page.getByRole('dialog', { name: 'Ledger' }).waitFor()
  await until(page, false)
  await page.keyboard.press('Tab')
  // Losing the window stops time.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.getByText(/Time is stopped/).waitFor()
  await app.close()
})

test('when the shop closes the mouse is free, and loading keeps the healthy backup', async () => {
  const data = dataDir(), put = (slot: string, gold: number, warningDays: number) => {
    const s = newShop(5); s.tick = 7 * 720 - 3; s.gold = gold; s.campaign.warningDays = warningDays
    writeFileSync(join(data, 'saves', `slot-${slot}.json`), serialize(s))
  }
  mkdirSync(join(data, 'saves'))
  put('auto', -9000, 4); put('backup', 4885, 0)
  const { app, page } = await launch(data)
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.mouse.click(300, 300)
  await page.getByRole('dialog', { name: 'Bankrupt' }).waitFor()
  await until(page, false)
  await page.getByRole('button', { name: 'Load autosave' }).click()
  await page.getByRole('dialog', { name: 'Bankrupt' }).waitFor({ state: 'detached' })
  expect(JSON.parse(readFileSync(join(data, 'saves', 'slot-backup.json'), 'utf8')).gold).toBe(4885)
  await app.close()
})
