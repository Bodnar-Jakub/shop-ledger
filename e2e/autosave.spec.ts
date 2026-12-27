import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { serialize } from '../src/sim/save'
import { newShop, tickShop } from '../src/sim/shop'
import type { GameState } from '../src/sim/types'
import { dataDir, launch, newGame } from './helpers'

function folder(slots: Record<string, GameState>) {
  const data = dataDir()
  mkdirSync(join(data, 'saves'))
  for (const [slot, s] of Object.entries(slots)) writeFileSync(join(data, 'saves', `slot-${slot}.json`), serialize(s))
  return { data, saved: (slot: string) => JSON.parse(readFileSync(join(data, 'saves', `slot-${slot}.json`), 'utf8')) as GameState }
}
const aged = (seed: number, days: number) => { const s = newShop(seed); s.gold = 90_000; for (let i = 0; i < days * 720 + 50; i++) tickShop(s); return s }

test('starting new games keeps the old campaign as a backup', async () => {
  const { data, saved } = folder({ auto: aged(61, 30) })
  for (let i = 0; i < 2; i++) {
    const { app, page } = await launch(data)
    await newGame(page, 900 + i)
    await app.close()
  }
  expect(saved('auto').seed).toBe(901)
  expect([saved('backup').seed, saved('backup').tick]).toEqual([61, 30 * 720 + 50])
  const { app, page } = await launch(data)
  await page.getByRole('button', { name: 'Load backup' }).click()
  await page.getByText('Day 31').first().waitFor()
  await app.close()
}, 150_000) // It opens the game three times.

test('loading another save keeps the game that was open', async () => {
  const { data, saved } = folder({ auto: aged(1, 10), 2: aged(2, 5) })
  const { app, page } = await launch(data)
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Digit0')
  await page.getByRole('button', { name: 'Load slot 2' }).click()
  await page.getByText('Day 6').first().waitFor()
  expect(saved('backup').seed).toBe(1)
  await app.close()
})

test('bankruptcy never replaces the saves needed to recover', async () => {
  const healthy = aged(3, 6)
  healthy.tick = 7 * 720 - 2
  const { data, saved } = folder({ auto: healthy, 1: (() => { const s = structuredClone(healthy); s.gold = -90_000; return s })() })
  const { app, page } = await launch(data)
  await page.getByRole('button', { name: 'Load slot 1' }).click()
  await page.getByRole('button', { name: '4x' }).click()
  await page.getByText('The shop is in the red.').waitFor()
  expect(saved('backup').gold).toBe(healthy.gold)
  expect(saved('auto').campaign.warningDays).toBe(1)
  await app.close()

  const last = structuredClone(healthy)
  last.gold = -90_000
  last.campaign.warningDays = 4
  const two = folder({ auto: healthy, 1: last })
  const again = await launch(two.data)
  await again.page.getByRole('button', { name: 'Load slot 1' }).click()
  await again.page.getByRole('button', { name: '4x' }).click()
  await again.page.getByRole('dialog', { name: 'Bankrupt' }).getByRole('button', { name: 'Return to title' }).click()
  await again.app.close()
  expect(two.saved('auto').campaign.mode).toBe('campaign')
})
