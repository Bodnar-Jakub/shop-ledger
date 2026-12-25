import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { serialize } from '../src/sim/save'
import { atCounter } from '../src/sim/shop'
import type { GameState } from '../src/sim/types'
import { dataDir, launch, newGame, number } from './helpers'
import { at } from './walk'

function folder(ok: (s: GameState) => boolean) {
  const data = dataDir()
  let text = ''
  solo(11, 12, { haggles: true }, s => { if (!text && s.tick > 5000 && ok(s)) text = serialize(s) })
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-auto.json'), text)
  return data
}

test('serve and haggle at the counter', async () => {
  const data = folder(s => !!atCounter(s)?.haggles && !s.haggles.length)
  const { app, page, errors } = await launch(data)
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.keyboard.press('Space')
  const gold = await number(page, 'gold')
  await page.keyboard.press('KeyE')
  const talk = page.getByRole('dialog', { name: 'Haggle' })
  await talk.waitFor()
  // Time waits while you talk, and digits typed into the price do not change the speed.
  await page.getByLabel('Your price').fill('1')
  expect(await page.getByRole('button', { name: 'Stopped' }).count()).toBe(1)
  await talk.getByRole('button', { name: /^Accept/ }).click()
  await talk.waitFor({ state: 'detached' })
  expect(await number(page, 'gold')).toBeGreaterThan(gold)
  await page.getByRole('button', { name: 'Stop', exact: true }).waitFor()
  expect(errors).toEqual([])
  await app.close()
})

test('the ledger orders goods, stops time, and never moves the player', async () => {
  const { app, page, errors } = await launch(dataDir())
  await newGame(page)
  const gold = await number(page, 'gold')
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: 'Order 5 Bread' }).click()
  expect(await number(page, 'gold')).toBeLessThan(gold)
  // It shows at once that they are coming, each item has its picture, and the list narrows to one kind.
  await page.getByLabel('On the way', { exact: true }).getByText('5', { exact: true }).waitFor()
  await page.waitForFunction(() => { const p = document.querySelector('table .pic'); return !!p && getComputedStyle(p).backgroundImage.includes('items') })
  const rows = page.getByRole('table', { name: 'Goods' }).locator('tbody tr'), all = await rows.count()
  await page.getByRole('button', { name: /^Food/ }).click()
  expect(await rows.count()).toBeLessThan(all)
  await page.getByRole('button', { name: /^All/ }).click()
  expect(await rows.count()).toBe(all)
  const before = await at(page), time = await page.getByTestId('clock').innerText()
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW')
  expect(await at(page)).toEqual(before)
  expect(await page.getByTestId('clock').innerText()).toBe(time)
  for (const [key, text] of [['2', 'Markup over market'], ['3', 'Looking for work'], ['4', 'Best next:'], ['5', 'Against usual'], ['6', 'Trading profit'], ['7', 'No notice board yet'], ['8', 'Nobody to send'], ['9', 'hatch in the storeroom floor'], ['0', 'Graphics, mouse and sound']]) { await page.keyboard.press(`Digit${key}`); await page.getByText(text).first().waitFor() }
  // A price is changed where it stands, says what it does, and can follow the market again.
  await page.keyboard.press('Digit2')
  const row = page.getByRole('table', { name: 'Prices' }).getByRole('row').filter({ hasText: 'Dagger' }), tag = row.getByLabel('Price of Dagger', { exact: true })
  const old = Number(await tag.inputValue()), pay = async () => Number((await row.getByRole('cell').last().innerText()).replace('%', ''))
  const many = await pay()
  await tag.fill(String(old * 2)); await tag.press('Enter')
  await row.getByText('Fixed, undo').waitFor()
  expect(await pay()).toBeLessThan(many)
  await row.getByRole('button', { name: 'Lower price of Dagger' }).click()
  // Exactly one press, and the field follows a frame later.
  await expect.poll(() => tag.inputValue()).toBe(String(old * 2 - Math.max(1, Math.round(old * 2 * 0.02))))
  await row.getByRole('button', { name: 'Let Dagger follow the market' }).click()
  await row.getByText('follows market').waitFor()
  await expect.poll(() => tag.inputValue()).toBe(String(old))
  await page.getByRole('button', { name: 'Raise weapons markup' }).click()
  await expect.poll(() => page.getByLabel('Weapons markup', { exact: true }).inputValue()).toBe('6')
  await page.getByRole('button', { name: 'Raise every markup' }).click()
  await expect.poll(() => page.getByLabel('Food markup', { exact: true }).inputValue()).toBe('6')
  // Figures beyond the everyday ones, and the log, wait behind one switch, which is remembered.
  await page.keyboard.press('Digit5')
  expect(await page.getByText('7-day change').count() + await page.getByRole('region', { name: 'Shop log' }).count()).toBe(0)
  await page.getByText('Advanced stats').click()
  await page.getByText('7-day change').waitFor()
  await page.getByRole('region', { name: 'Shop log' }).waitFor()
  expect(await page.getByRole('switch', { name: 'Advanced stats' }).isChecked()).toBe(true)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('options')!).advanced)).toBe(true)
  await page.getByText('Advanced stats').click()
  await page.getByText('7-day change').waitFor({ state: 'detached' })
  await page.keyboard.press('Digit0')
  await page.getByLabel('Show frames per second').check()
  await page.getByTestId('fps').getByText(/^\d+ fps$/).waitFor()
  await page.getByLabel('Show frames per second').uncheck()
  expect(await page.getByTestId('fps').count()).toBe(0)
  await page.keyboard.press('Minus')
  await page.getByTestId('earned').getByText(/^\d+ \/ \d+$/).waitFor()
  await page.getByText('A growing trade', { exact: true }).first().waitFor()
  await page.keyboard.press('Tab')
  await page.getByText('1 order on the way').waitFor()
  expect(errors).toEqual([])
  await app.close()
})

test('losing the window releases the keys, and stopping time stops the feet', async () => {
  const { app, page } = await launch(dataDir())
  await newGame(page)
  await page.keyboard.down('KeyS')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.waitForTimeout(400)
  const p = await at(page)
  await page.waitForTimeout(700)
  expect(await at(page)).toEqual(p)
  await page.keyboard.up('KeyS')
  await page.getByText(/Time is stopped/).waitFor()
  await page.keyboard.down('KeyS'); await page.waitForTimeout(700); await page.keyboard.up('KeyS')
  expect(await at(page)).toEqual(p)
  await app.close()
})

test('without 3D graphics there is a readable message', async () => {
  const { app, page } = await launch(dataDir(), ['--disable-gpu', '--disable-software-rasterizer'])
  await page.getByText('3D graphics could not start').waitFor()
  await app.close()
})

test('nothing reaches the network', async () => {
  const { app, page } = await launch(dataDir())
  expect(await page.evaluate(() => fetch('https://example.com').then(() => 'open', () => 'blocked'))).toBe('blocked')
  await app.close()
})
