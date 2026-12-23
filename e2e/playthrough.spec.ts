import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { MILESTONES } from '../src/sim/campaign'
import { apply, newGame as fresh, run } from '../src/sim/engine'
import { serialize } from '../src/sim/save'
import { dataDir, launch, newGame, number } from './helpers'

test('play, close the game, and carry on exactly where it stopped', async () => {
  const data = dataDir()
  let { app, page, errors } = await launch(data)
  await newGame(page, 2024)
  await page.keyboard.press('2')
  await page.getByLabel('Potions markup').fill('9')
  await page.getByLabel('Potions markup').press('Enter')

  // Let time run until a customer wants to haggle, then accept their offer.
  const card = page.getByTestId('opportunity').filter({ has: page.locator('em.haggle') }).filter({ hasText: 'wants:' }).first()
  await page.getByRole('button', { name: '4x' }).click()
  await card.waitFor({ timeout: 40_000 })
  await page.keyboard.press('Space')
  await card.getByTestId('open').click()
  const before = await number(page, 'gold')
  await page.getByRole('button', { name: /^Accept/ }).click()
  await page.getByText(/^Sold for/).waitFor()
  expect(await number(page, 'gold')).toBeGreaterThan(before)

  await page.keyboard.press('5')
  const send = page.locator('button[aria-label^="Send on"]:not([disabled])')
  await send.first().click()
  await page.getByText('On a mission, back in').waitFor()
  await page.keyboard.press('7')
  await page.getByRole('button', { name: 'Save to slot 1' }).click()
  await page.getByText('Saved to slot 1.').waitFor()

  const look = async () => {
    await page.keyboard.press('1')
    return { gold: await number(page, 'gold'), clock: await page.getByTestId('clock').innerText(), stock: await page.locator('table[aria-label=Stock] tbody').innerText(), log: await page.locator('.log ol').innerText() }
  }
  const saved = await look()
  await app.close()
  expect(errors).toEqual([])

  ;({ app, page, errors } = await launch(data))
  await page.getByRole('button', { name: /^Continue/ }).waitFor()
  await page.getByRole('button', { name: 'Load slot 1' }).click()
  expect(await look()).toEqual(saved)
  await page.keyboard.press('2')
  expect(await page.getByLabel('Potions markup').inputValue()).toBe('9')
  await app.close()
  expect(errors).toEqual([])
})

test('paying the last milestone reaches endless mode', async () => {
  const s = fresh(5)
  run(s, 720 * 3)
  s.gold += 100_000
  s.startGold += 100_000
  for (const m of MILESTONES.slice(0, 4)) apply(s, { type: 'payDebt', amount: m })
  const data = dataDir()
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-3.json'), serialize(s))
  const { app, page, errors } = await launch(data)
  await page.getByRole('button', { name: 'Load slot 3' }).click()
  await page.keyboard.press('3')
  await page.getByRole('button', { name: 'Pay 34,000' }).click()
  await page.getByRole('dialog', { name: 'Debt paid' }).getByRole('button', { name: 'Keep playing' }).click()
  await page.getByText('Endless mode').waitFor()
  await page.getByRole('button', { name: '4x' }).click()
  await page.waitForTimeout(700)
  expect(errors).toEqual([])
  await app.close()
})

test('bankruptcy offers a way back', async () => {
  const s = fresh(6)
  s.gold = -90_000
  s.campaign.warningDays = 4
  s.tick = 719
  const data = dataDir()
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-3.json'), serialize(s))
  const { app, page, errors } = await launch(data)
  await page.getByRole('button', { name: 'Load slot 3' }).click()
  await page.getByRole('button', { name: '1x' }).click()
  await page.getByRole('dialog', { name: 'Bankrupt' }).waitFor()
  await page.getByRole('button', { name: 'Return to title' }).click()
  await page.getByRole('button', { name: 'New game' }).waitFor()
  expect(errors).toEqual([])
  await app.close()
})
