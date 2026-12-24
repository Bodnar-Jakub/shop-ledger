import { expect, test } from 'vitest'
import { dataDir, launch, newGame } from './helpers'

test('closing a window always starts time again, at the speed you had', async () => {
  const { app, page, errors } = await launch(dataDir())
  await newGame(page)
  const speed = (name: string) => page.locator('.speeds button.on').getByText(name, { exact: true }).waitFor()
  const ledger = page.getByRole('dialog', { name: 'Ledger' })
  await page.keyboard.press('Digit2')
  await speed('2x')
  const failed: string[] = []
  const check = async (what: string) => { await page.waitForTimeout(700); if (!(await page.locator('.speeds button.on').innerText()).includes('2x')) { failed.push(what); await page.keyboard.press('Digit2') } }
  // Stopped by hand, by leaving the window, or by nobody, before it opened.
  for (const [what, before] of [['running', async () => {}], ['Space', () => page.keyboard.press('Space')], ['another window', () => page.evaluate(() => { window.dispatchEvent(new Event('blur')) })]] as const) {
    for (const key of ['Tab', 'Escape']) {
      await before()
      await page.keyboard.press('Tab')
      await ledger.waitFor()
      await speed('Stopped')
      await page.keyboard.press(key)
      await ledger.waitFor({ state: 'detached' })
      await check(`${what}, ${key}`)
    }
  }
  // Opened and closed so fast that the mouse was still being let go.
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => { for (let k = 0; k < 2; k++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab', bubbles: true })) })
    await check(`fast ${i}`)
    if (!(await page.evaluate(() => document.pointerLockElement !== null))) failed.push(`mouse free ${i}`)
  }
  expect(failed).toEqual([])
  // Space while walking still stops time.
  await page.keyboard.press('Space')
  await page.getByText(/Time is stopped/).waitFor()
  expect(errors).toEqual([])
  await app.close()
}, 120_000)
