import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright'
import { expect, test } from 'vitest'
import { serialize } from '../src/sim/save'
import { applyShop, newShop, tickShop } from '../src/sim/shop'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { dataDir, launch } from './helpers'
import { faceUntil, walkTo } from './walk'

function folder(change: (s: GameState) => void, upgrades: string[]) {
  const s = newShop(5), data = dataDir()
  s.gold = 20_000
  for (const id of upgrades) applyShop(s, { type: 'upgrade', id })
  change(s)
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), serialize(s))
  return { data, saved: () => JSON.parse(readFileSync(join(data, 'saves', 'slot-auto.json'), 'utf8')) as GameState }
}
/** Presses E three times, each as the line nears the bright gold. */
async function strikes(page: Page) {
  await page.getByTestId('track').waitFor()
  await page.evaluate(async () => {
    for (let n = 0; n < 3; n++) {
      await new Promise<void>(done => {
        const look = () => {
          const track = document.querySelector<HTMLElement>('[data-testid=track]')!
          const mark = parseFloat(track.querySelector<HTMLElement>('.mark')!.style.left) / 100
          if (Math.abs(mark - Number(track.dataset.target)) < 0.08) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true })); done() }
          else requestAnimationFrame(look)
        }
        look()
      })
      await new Promise(r => setTimeout(r, 250))
    }
  })
}

test('hire a goblin in the ledger, and it empties the yard', async () => {
  const { data, saved } = folder(() => {}, [])
  const { app, page, errors } = await launch(data)
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Digit4')
  await page.getByRole('button', { name: /^Helpers \d/ }).click()
  await page.getByRole('button', { name: 'Buy Goblin nook' }).click()
  await page.getByRole('button', { name: 'Buy Order book' }).click()
  await page.keyboard.press('Digit3')
  await page.getByRole('button', { name: /^Hire / }).first().click()
  await page.getByRole('table', { name: 'Helpers' }).getByText(/Goblin/).waitFor()
  expect(await page.getByRole('button', { name: /^Hire / }).first().isDisabled()).toBe(true)
  await page.keyboard.press('Digit1')
  await page.getByLabel('Keep Bread', { exact: true }).fill('15')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  // The mouse now looks around, so speed is set by key.
  await page.keyboard.press('Digit3')
  await page.waitForTimeout(25_000)
  await app.close()
  const s = saved()
  expect(s.world!.helpers[0].done).toBeGreaterThan(5)
  expect(s.world!.shelves.flat().some(Boolean)).toBe(true)
  expect(s.rules.restock.bread.target).toBe(15)
  expect(errors).toEqual([])
}, 90_000)

test('walk to the workshop, craft with timed strikes, and mend a golem', async () => {
  const { data, saved } = folder(s => {
    addStock(s, 'iron', 9, 7); addStock(s, 'leather', 5, 7)
    applyShop(s, { type: 'buildGolem', body: 'porter' })
    const g = s.world!.helpers[0]
    applyShop(s, { type: 'setJob', helper: g.id, job: 'rest' })
    for (let i = 0; i < 20; i++) tickShop(s)
    g.wear = 80
  }, ['nook', 'supplier1', 'workshop', 'golems'])
  const { app, page, errors } = await launch(data)
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.keyboard.press('Digit1')
  await walkTo(page, [6.3, -1.5], [-0.3, -1.5], [-0.3, -6.4], [-5.2, -6.4])
  await faceUntil(page, 'KeyA', /Mend /)
  await page.keyboard.press('KeyE')
  await page.getByRole('button', { name: 'Start' }).click()
  await strikes(page)
  await page.getByRole('dialog', { name: 'Mend' }).waitFor({ state: 'detached' })
  await walkTo(page, [-5.2, -6.4], [-10.4, -6.4])
  await faceUntil(page, 'KeyD', /Work at the forge/)
  await page.keyboard.press('KeyE')
  await page.getByRole('button', { name: 'Make Dagger' }).click()
  await strikes(page)
  await page.getByRole('button', { name: 'Make Dagger' }).waitFor()
  await page.getByText(/In stock: (Good|Fine|Masterwork)/).waitFor()
  await page.keyboard.press('Escape')
  await app.close()
  const s = saved()
  expect(s.world!.helpers[0].wear).toBeLessThan(30)
  expect(s.world!.fine.dagger).toHaveLength(1)
  expect(s.crafted).toBe(1)
  expect(errors).toEqual([])
}, 170_000)
