import { afterAll, beforeAll, expect, test } from 'vitest'
import type { ElectronApplication, Page } from 'playwright'
import { dataDir, launch, newGame, number } from './helpers'

let app: ElectronApplication, page: Page, errors: string[]
beforeAll(async () => { ({ app, page, errors } = await launch(dataDir())); await newGame(page) })
afterAll(async () => { await app?.close() })

const clock = () => page.getByTestId('clock').innerText()

test('a new game waits paused, and Space starts and stops time', async () => {
  const start = await clock()
  await page.waitForTimeout(600)
  expect(await clock()).toBe(start)
  await page.keyboard.press('Space')
  await page.waitForTimeout(1500)
  const later = await clock()
  expect(later).not.toBe(start)
  await page.keyboard.press('Space')
  const stopped = await clock()
  await page.waitForTimeout(700)
  expect(await clock()).toBe(stopped)
})

test('an opportunity can be completed while paused', async () => {
  // Work through whatever is open until a deal changes the gold.
  const before = await number(page, 'gold')
  for (let i = 0; i < 12 && (await number(page, 'gold')) === before; i++) {
    const cards = page.getByTestId('opportunity')
    await cards.nth(i % (await cards.count())).getByTestId('open').click()
    const act = page.locator('[data-testid=detail] button.primary:not([disabled])')
    if (await act.count()) await act.first().click()
  }
  expect(await number(page, 'gold')).not.toBe(before)
  expect(await page.getByTestId('opportunity').count()).toBeGreaterThanOrEqual(2)
})

test('typing in a field does not trigger shortcuts', async () => {
  await page.keyboard.press('2')
  const at = await clock()
  const field = page.getByLabel('Minimum margin')
  await field.fill('')
  await field.pressSequentially('1 2')
  await page.waitForTimeout(500)
  expect(await clock()).toBe(at)
  expect(await field.isVisible()).toBe(true)
  await field.press('Enter')
  await page.getByText('Minimum margin must be a whole number').waitFor()
  await field.fill('8')
  await field.press('Enter')
  expect(await field.inputValue()).toBe('8')
})

test('nothing failed in the background', () => { expect(errors).toEqual([]) })
