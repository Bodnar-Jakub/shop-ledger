import { build } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, type Page } from 'playwright'
import { expect, test } from 'vitest'
import { serialize } from '../src/sim/save'
import { newShop } from '../src/sim/shop'
import { SOUNDS } from '../src/ui/heard'
import { dataDir, launch, newGame } from './helpers'
import { walkTo } from './walk'

const heard = (page: Page) => page.evaluate(() => JSON.parse(document.documentElement.dataset.heard ?? '{}') as Record<string, number>)

test('every sound can be heard, never distorts and ends', async () => {
  const { outputFiles } = await build({ entryPoints: ['src/ui/sound.ts'], bundle: true, format: 'iife', globalName: 'sound', write: false })
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.addScriptTag({ content: outputFiles[0].text })
  const all = await page.evaluate(async names => {
    const { voice } = (window as any).sound, out: Record<string, { peak: number; tail: number; start: number }> = {}
    for (const n of names) {
      const ctx = new OfflineAudioContext(1, 44100 * 4, 44100)
      voice(n, ctx, ctx.destination, 0)
      const d = (await ctx.startRendering()).getChannelData(0)
      out[n] = { peak: d.reduce((a, x) => Math.max(a, Math.abs(x)), 0), tail: d.slice(-4410).reduce((a, x) => Math.max(a, Math.abs(x)), 0), start: d.findIndex(x => Math.abs(x) > 0.005) / 44100 }
    }
    return out
  }, [...SOUNDS])
  await browser.close()
  console.log(Object.entries(all).map(([n, x]) => `${n} ${x.peak.toFixed(2)}`).join(', '))
  for (const [n, x] of Object.entries(all)) {
    expect(x.peak, n).toBeGreaterThan(0.04)
    expect(x.peak, n).toBeLessThan(0.98)
    expect(x.tail, n).toBeLessThan(0.002)
    expect(x.start, n).toBeLessThan(0.1)
  }
})
test('steps, goods and pages make a sound, and volume 0 is silent', async () => {
  const { app, page, errors } = await launch(dataDir())
  await page.getByText(/drawn without a graphics card/).waitFor()
  await newGame(page)
  await walkTo(page, [6.3, -1.5], [4.4, -1.5])
  expect((await heard(page)).wood).toBeGreaterThan(0)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Digit4')
  await page.getByRole('button', { name: /^Buy / }).first().click()
  await page.waitForTimeout(100)
  const some = await heard(page)
  expect(some.ledger).toBe(1)
  expect(some.page).toBeGreaterThan(0)
  expect(some.build).toBe(1)
  await page.keyboard.press('Digit0')
  await page.getByLabel('Volume').fill('0')
  const before = await heard(page)
  await page.keyboard.press('Digit1')
  await page.keyboard.press('Escape')
  await walkTo(page, [6.3, -1.5])
  expect(await heard(page)).toEqual(before)
  expect(errors).toEqual([])
  await app.close()
})
test('paying the last of the debt shows how it went, and play goes on', async () => {
  const s = newShop(5), data = dataDir()
  s.gold = 5000
  Object.assign(s.campaign, { milestone: 4, debtLeft: 1000 })
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  const { app, page, errors } = await launch(data)
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Digit4')
  await page.getByRole('button', { name: /^Debt and loan/ }).click()
  await page.getByRole('button', { name: 'Pay', exact: true }).click()
  const end = page.getByRole('dialog', { name: 'Debt paid' })
  await end.getByText('Best day').waitFor()
  expect((await heard(page)).milestone).toBe(1)
  await end.getByRole('button', { name: 'Keep playing' }).click()
  await page.getByText('Paid in full.').waitFor()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Digit1')
  await page.waitForTimeout(1500)
  expect(await page.getByTestId('clock').innerText()).not.toBe('08:00')
  expect(errors).toEqual([])
  await app.close()
})
test('an older save that has already paid enough sees the ending too', async () => {
  const s = newShop(5), data = dataDir()
  Object.assign(s.campaign, { milestone: 4, debtLeft: 1000, goals: undefined })
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  const { app, page } = await launch(data)
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByRole('dialog', { name: 'Debt paid' }).waitFor()
  await app.close()
})
