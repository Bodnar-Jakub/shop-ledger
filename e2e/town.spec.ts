import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { CLASSES, classOf, TRADES } from '../src/sim/classes'
import { CHATTER } from '../src/sim/lines'
import { serialize } from '../src/sim/save'
import { atCounter } from '../src/sim/shop'
import type { GameState } from '../src/sim/types'
import { dataDir, launch, resize } from './helpers'

function folder(s: GameState) {
  const data = dataDir()
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  return data
}
/** A shop as it stood when `ok` first held. */
function when(ok: (s: GameState) => boolean): GameState {
  let found: GameState | null = null
  solo(11, 14, { haggles: true }, s => { if (!found && s.tick > 5000 && ok(s)) found = structuredClone(s) })
  return found!
}

test('the crier tells the news at dawn, and the corner and the Market page keep it', async () => {
  const s = when(x => x.tick % 720 === 716), day = Math.ceil(s.tick / 720) * 720
  s.world!.town = { now: [{ id: 'bridge', startsAt: day, endsAt: day + 1440, sold: 0, earned: 0 }], past: [] }
  const { app, page, errors } = await launch(folder(s))
  await page.getByRole('button', { name: /^Continue/ }).click()
  const corner = page.getByRole('region', { name: 'Town news' })
  await corner.getByText('Tomorrow: The bridge is out').waitFor()
  await page.keyboard.press('Digit1')
  const crier = page.getByRole('status', { name: 'Town crier' })
  await crier.waitFor({ timeout: 30_000 })
  await crier.getByText('Price of materials +55%').waitFor()
  await corner.getByText('2 days left').waitFor()
  await page.keyboard.press('Tab')
  expect(await crier.count()).toBe(0)
  await page.getByText(/reach the yard after about 3\.3 hours/).waitFor()
  expect(await page.getByTitle('Town news: fetches more than usual').count()).toBeGreaterThan(0)
  await page.keyboard.press('Digit5')
  await page.getByText('Orders take 2x as long').waitFor()
  const trades = page.getByRole('region', { name: 'Customer classes' })
  expect(await trades.count()).toBe(0)
  // The smallest window the game allows. In the tests' smaller one, the last tab falls outside where fonts are wider than on Windows.
  await resize(app, 1180, 700)
  await page.getByText('Advanced stats').click()
  await trades.waitFor()
  expect(await trades.getByRole('article').count()).toBe(CLASSES.length)
  await trades.getByText('Made for them: Steel helm').waitFor()
  expect(await page.getByText('Fighter only').count()).toBeGreaterThan(3)
  await page.keyboard.press('Digit0')
  await page.getByLabel('The town crier has news').check()
  await page.getByLabel('Show what people say around the shop').uncheck()
  expect(errors).toEqual([])
  await app.close()
})
test('a haggle reads like a talk, and customers speak up', async () => {
  const s = when(x => !!atCounter(x)?.haggles && !x.haggles.length), c = atCounter(s)!
  s.world!.folk[c.name] = { visits: 6, bought: 4, talks: 5, regard: 4, last: 6 }
  c.until = s.tick + 47
  const { app, page, errors } = await launch(folder(s))
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.keyboard.press('Digit1')
  // Kept waiting, they say so.
  await page.waitForFunction(() => !!document.querySelector<HTMLElement>('canvas.world')!.dataset.said, null, { timeout: 20_000 })
  expect(CHATTER.waiting).toContain(await page.getByTestId('world').evaluate(e => (e as HTMLElement).dataset.said))
  await page.keyboard.press('KeyE')
  const talk = page.getByRole('dialog', { name: 'Haggle' })
  await talk.getByText('Likes you').waitFor()
  await talk.getByText(TRADES[classOf(s, c.name)].name, { exact: true }).waitFor()
  const lines = talk.getByRole('list', { name: 'Talk' }).getByRole('listitem')
  expect(await lines.count()).toBe(1)
  // It stands in the middle of the window.
  const box = (await talk.boundingBox())!, wide = await page.evaluate(() => innerWidth)
  expect(Math.abs(box.x + box.width / 2 - wide / 2)).toBeLessThan(2)
  // The scale, the known prices and the buttons beside the price all set the same number.
  const mine = talk.getByLabel('Your price'), offer = Number((await talk.getByRole('button', { name: /^They offer/ }).innerText()).replace(/\D/g, ''))
  expect(Number(await mine.inputValue())).toBeGreaterThan(offer)
  await talk.getByRole('button', { name: /^They offer/ }).click()
  expect(Number(await mine.inputValue())).toBe(offer)
  expect(await talk.getByRole('button', { name: /^Counter/ }).isDisabled()).toBe(true)
  await talk.getByRole('button', { name: 'One more' }).click()
  await talk.getByRole('button', { name: `Counter ${offer + 1}` }).waitFor()
  await talk.getByLabel('Price slider').press('End')
  expect(Number(await mine.inputValue())).toBeGreaterThan(offer + 1)
  await talk.getByRole('button', { name: 'Add an item' }).click()
  expect(await talk.getByRole('list', { name: 'Items to add' }).getByRole('button').count()).toBeGreaterThan(0)
  await talk.getByRole('button', { name: 'Back to the talk' }).click()
  await talk.getByLabel('Your price').fill('900')
  await talk.getByRole('button', { name: 'Counter' }).click()
  await page.waitForTimeout(300)
  if (await talk.count()) { expect(await lines.count()).toBe(3); expect(await lines.nth(1).innerText()).toContain('900'); await talk.getByRole('button', { name: 'Refuse' }).click() }
  await talk.waitFor({ state: 'detached' })
  expect(errors).toEqual([])
  await app.close()
})
