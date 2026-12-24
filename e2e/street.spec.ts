import type { Page } from 'playwright'
import { expect, test } from 'vitest'
import { FIRESIDE } from '../src/sim/layout'
import { STREET_TALK } from '../src/sim/lines'
import { dataDir, launch, newGame } from './helpers'
import { at, walkTo } from './walk'

const heard = (page: Page) => page.evaluate(() => JSON.parse(document.documentElement.dataset.heard ?? '{}') as Record<string, number>)

test('outside there is music and talk by the fire, and the music can be turned off', async () => {
  const { app, page, errors } = await launch(dataDir())
  await page.getByText(/drawn without a graphics card/).waitFor()
  await newGame(page)
  await walkTo(page, [6.3, -1.4], [3.4, -1.4], [-2, 4.5], [-2, 8.8], [2.4, 9.2])
  await page.waitForFunction(() => !!document.querySelector<HTMLElement>('canvas.world')!.dataset.said, null, { timeout: 20_000 })
  expect([...STREET_TALK.fire, ...STREET_TALK.lute, ...STREET_TALK.passing]).toContain(await page.getByTestId('world').evaluate(e => (e as HTMLElement).dataset.said))
  await page.waitForFunction(() => JSON.parse(document.documentElement.dataset.heard ?? '{}').lute > 0, null, { timeout: 25_000 })
  // Nobody walks through the musician.
  await page.keyboard.down('KeyA'); await page.waitForTimeout(1500); await page.keyboard.up('KeyA')
  expect((await at(page))[1]).toBeLessThan(FIRESIDE.z0 - 0.25)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Digit0')
  await page.getByLabel('Play music and animals in the street').uncheck()
  await page.keyboard.press('Escape')
  const before = (await heard(page)).lute
  // Longer than the pause between two songs.
  await page.waitForTimeout(18_000)
  expect((await heard(page)).lute).toBe(before)
  expect(errors).toEqual([])
  await app.close()
}, 120_000)
