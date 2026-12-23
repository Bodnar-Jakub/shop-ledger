import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import type { ElectronApplication, Page } from 'playwright'
import { BOTS } from '../src/bots/bots'
import { apply, newGame, tick } from '../src/sim/engine'
import { spawn } from '../src/sim/opportunities'
import { serialize } from '../src/sim/save'
import type { GameState } from '../src/sim/types'
import { dataDir, launch, number, resize } from './helpers'

let app: ElectronApplication, page: Page, errors: string[]
const SCREENS = ['Stock', 'Prices', 'Shop', 'Market', 'Champion', 'Reports', 'Settings']
const SHOTS = process.env.SHOTS

export function midGame(days = 45): GameState {
  const s = newGame(77)
  for (let t = 0; t < days * 720 + 300; t++) { tick(s); if (s.tick % 10 === 0) for (const c of BOTS.careful(s)) apply(s, c) }
  s.gold += 9000
  s.startGold += 9000
  if (!s.upgrades.includes('workshop')) apply(s, { type: 'buyUpgrade', id: 'workshop' })
  // One of each kind of thing to do, and a champion at home.
  s.dealPool = 9
  s.opportunities = []
  for (const kind of ['haggle', 'lot', 'order', 'swing', 'appraise'] as const) spawn(s, kind)
  for (const c of s.champions) if (c.status !== 'ready') { c.status = 'ready'; delete c.mission }
  return s
}

beforeAll(async () => {
  const data = dataDir()
  mkdirSync(join(data, 'saves'), { recursive: true })
  writeFileSync(join(data, 'saves', 'slot-1.json'), serialize(midGame()))
  writeFileSync(join(data, 'saves', 'slot-2.json'), '{"broken')
  ;({ app, page, errors } = await launch(data))
})
afterAll(async () => { await app?.close() })

const go = (n: number) => page.keyboard.press(String(n))
const gold = () => number(page, 'gold')

test('a damaged save is marked and the others still load', async () => {
  await page.getByText('Damaged, cannot be loaded').waitFor()
  expect(await page.getByRole('button', { name: 'Load slot 2' }).isDisabled()).toBe(true)
  await page.getByRole('button', { name: 'Load slot 1' }).click()
  await page.getByTestId('gold').waitFor()
})

test('keys 1 to 7 switch screens', async () => {
  for (let i = 0; i < 7; i++) {
    await go(i + 1)
    expect((await page.locator('nav [aria-current=page]').innerText()).replace(/\s+/g, ' ')).toBe(`${i + 1} ${SCREENS[i]}`)
  }
})

test('stock and price rules can be set', async () => {
  await go(1)
  const keep = page.getByLabel('Keep Bread', { exact: true })
  await keep.fill('17'); await keep.press('Enter')
  await page.getByLabel('Pay up to for Bread').fill('9'); await page.getByLabel('Pay up to for Bread').press('Enter')
  const before = await gold()
  await page.getByRole('button', { name: 'Buy 5 Twine' }).click()
  expect(await gold()).toBeLessThan(before)
  await go(2); await go(1)
  expect(await keep.inputValue()).toBe('17')
  await keep.fill('-3'); await keep.press('Enter')
  await page.getByText('Target must be a whole number').waitFor()
  await go(2)
  await page.getByLabel('Food markup').fill('12'); await page.getByLabel('Food markup').press('Enter')
  const fixed = page.getByLabel('Fixed price for Twine')
  await fixed.fill('11'); await fixed.press('Enter')
  await go(1); await go(2)
  expect([await fixed.inputValue(), await page.getByLabel('Food markup').inputValue()]).toEqual(['11', '12'])
  await fixed.fill(''); await fixed.press('Enter')
  expect(await fixed.inputValue()).toBe('')
})

test('tables sort both ways', async () => {
  await go(4)
  const prices = async () => (await page.locator('table[aria-label=Market] tbody td:nth-child(3)').allInnerTexts()).map(x => Number(x.replace(/,/g, '')))
  await page.getByRole('button', { name: 'Price', exact: true }).click()
  const down = await prices()
  expect(down).toEqual([...down].sort((a, b) => b - a))
  await page.getByRole('button', { name: /^Price/ }).click()
  expect(await prices()).toEqual([...down].reverse().sort((a, b) => a - b))
})

test('clerks, loans, debt, upgrades and crafting work from the Shop screen', async () => {
  await go(3)
  const rows = page.locator('table[aria-label=Clerks] button')
  if (await rows.filter({ hasText: 'Dismiss' }).count() > 1) await rows.filter({ hasText: 'Dismiss' }).first().click()
  const staff = await rows.filter({ hasText: 'Dismiss' }).count()
  await rows.filter({ hasText: 'Hire' }).first().click()
  expect(await rows.filter({ hasText: 'Dismiss' }).count()).toBe(staff + 1)
  const g = await gold()
  await page.getByLabel('Loan amount').fill('100'); await page.getByRole('button', { name: 'Borrow' }).click()
  expect(await gold()).toBe(g + 100)
  await page.getByLabel('Loan amount').fill('100'); await page.getByRole('button', { name: 'Repay' }).click()
  await page.getByLabel('Debt payment').fill('50'); await page.getByRole('button', { name: 'Pay part' }).click()
  expect(await gold()).toBe(g - 50)
  const buy = page.locator('table[aria-label=Upgrades] button:not([disabled])')
  const n = await page.locator('table[aria-label=Upgrades] tr').count()
  if (await buy.count()) { await buy.first().click(); expect(await page.locator('table[aria-label=Upgrades] tr').count()).toBeLessThanOrEqual(n) }
  await go(1); await page.getByRole('button', { name: 'Buy 5 Herbs' }).click(); await go(3)
  await page.getByRole('button', { name: 'Craft Healing salve' }).click()
  await page.getByText('1 x Healing salve').waitFor()
})

test('the champion can be equipped and sent', async () => {
  await go(5)
  const add = page.locator('.slot select:not([disabled])')
  if (await add.count()) { const v = await add.first().locator('option').nth(1).getAttribute('value'); await add.first().selectOption(v) }
  const back = page.getByRole('button', { name: /^Take back/ })
  const worn = await back.count()
  expect(worn).toBeGreaterThan(0)
  await back.first().click()
  expect(await back.count()).toBe(worn - 1)
  const choice = page.locator('.choices button')
  if (await choice.count()) { await choice.first().click(); expect(await choice.first().getAttribute('aria-pressed')).toBe('true') }
  await page.getByRole('button', { name: /^Send on/ }).first().click()
  await page.getByText('On a mission, back in').waitFor()
})

test('every kind of opportunity shows its actions', async () => {
  const seen = new Set<string>()
  const cards = page.getByTestId('opportunity')
  for (let k = 0; k < (await cards.count()); k++) {
    const kind = (await cards.nth(k).locator('em').innerText()).toLowerCase()
    await cards.nth(k).getByTestId('open').click()
    expect(await page.locator('[data-testid=detail] button').count(), kind).toBeGreaterThan(0)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/deal-${kind}.png` })
    if (kind !== 'champion') seen.add(kind)
  }
  expect([...seen].sort()).toEqual(['find', 'haggle', 'lot', 'market', 'order'])
})

test('opening a total lists entries that add up to it', async () => {
  await go(6)
  const table = page.locator('table[aria-label=Profit]')
  for (const by of ['Item', 'Type', 'Seller', 'Hour']) {
    await page.getByRole('group', { name: 'Group by' }).getByRole('button', { name: by }).click()
    const rows = table.locator('tbody tr')
    const counts = (await table.locator('tbody td:nth-child(2)').allInnerTexts()).map(Number)
    const at = counts.findIndex(c => c > 1 && c <= 200)
    if (at < 0) continue
    const profit = Number((await rows.nth(at).locator('td').last().innerText()).replace(/[+,]/g, ''))
    await rows.nth(at).click()
    const parts = (await page.locator('table[aria-label=Entries] tbody td:last-child').allInnerTexts()).map(x => Number(x.replace(/[+,]/g, '')))
    expect(parts).toHaveLength(counts[at])
    // Each line is rounded to whole gold, so allow half a coin per line.
    expect(Math.abs(parts.reduce((a, b) => a + b, 0) - profit)).toBeLessThanOrEqual(counts[at] * 0.5 + 1)
    await page.getByRole('button', { name: 'Back to all' }).click()
  }
})

test('automatic pauses default to warnings and champion returns', async () => {
  await go(7)
  expect(await page.locator('.check input').evaluateAll(xs => xs.map(x => (x as HTMLInputElement).checked))).toEqual([true, true, false, false])
})

test.each([[1280, 720], [1920, 1080]])('nothing is cut off or overlapping at %ix%i', async (w, h) => {
  await resize(app, w, h)
  await page.waitForTimeout(300)
  for (let i = 0; i < 7; i++) {
    await go(i + 1)
    await page.waitForTimeout(120)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${w}-${SCREENS[i]}.png` })
    const problems = await page.evaluate(() => {
      const out: string[] = []
      if (document.documentElement.scrollWidth > innerWidth) out.push('page is wider than the window')
      for (const el of document.querySelectorAll('.view, .scroll')) if (el.scrollWidth > el.clientWidth + 1) out.push(`${el.className} scrolls sideways by ${el.scrollWidth - el.clientWidth}`)
      for (const el of document.querySelectorAll('button, .stat, th, h2, h3, .card')) {
        const r = el.getBoundingClientRect()
        if (r.width && (r.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2)) out.push(`cut off: ${(el.textContent ?? '').slice(0, 30)}`)
      }
      const top = [...document.querySelectorAll('.top > *, .tools > *')].map(e => e.getBoundingClientRect())
      for (let a = 0; a < top.length; a++) for (let b = a + 1; b < top.length; b++) if (top[a].left < top[b].right - 1 && top[b].left < top[a].right - 1 && top[a].top < top[b].bottom - 1 && top[b].top < top[a].bottom - 1) out.push(`overlap ${a}/${b}`)
      return out
    })
    expect(problems, SCREENS[i]).toEqual([])
  }
})

test('nothing failed in the background', () => { expect(errors).toEqual([]) })
