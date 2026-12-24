import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { serialize } from '../src/sim/save'
import { dataDir, launch } from './helpers'

test('a shelf is planned, widened and rebuilt from the ledger, and the save keeps it', async () => {
  const { s } = solo(11, 8, { haggles: true }), data = dataDir()
  s.gold = 2000
  mkdirSync(join(data, 'saves'))
  writeFileSync(join(data, 'saves', 'slot-1.json'), serialize(s))
  const { app, page, errors } = await launch(data)
  await page.getByRole('button', { name: 'Load slot 1' }).click()
  await page.keyboard.press('Tab')
  await page.getByRole('dialog', { name: 'Ledger' }).waitFor()
  await page.keyboard.press('Equal')
  const one = page.getByRole('region', { name: 'Shelf 1' })
  await one.getByRole('button', { name: '3 more places for 140' }).click()
  await one.getByText('9 places, the most there is').waitFor()
  expect(await one.getByRole('listitem').count()).toBe(9)
  await one.getByRole('button', { name: 'Arms rack' }).click()
  await one.getByText('Weapons and armor only').waitFor()
  await one.getByLabel('Goods for shelf 1, place 9').selectOption('Dagger')
  await one.getByLabel('Keep at shelf 1, place 9').fill('7')
  await page.keyboard.press('Enter')
  expect(await one.getByLabel('Goods for shelf 1, place 1').locator('option').allTextContents()).not.toContain('Bread')
  await one.getByLabel('Keep at shelf 1, place 9').fill('16')
  await page.keyboard.press('Enter')
  await page.getByText('Keep a whole number from 1 to 15.').waitFor()
  await page.keyboard.press('Digit0')
  await page.getByRole('button', { name: 'Save to slot 2' }).click()
  await expect.poll(() => { try { return JSON.parse(readFileSync(join(data, 'saves', 'slot-2.json'), 'utf8')).world.stands[0] } catch { return null } }).toMatchObject({ kind: 'arms' })
  const w = JSON.parse(readFileSync(join(data, 'saves', 'slot-2.json'), 'utf8')).world
  expect(w.stands[0].plan[8]).toEqual({ item: 'dagger', keep: 7 })
  expect(w.shelves[0]).toHaveLength(9)
  expect(errors).toEqual([])
  await app.close()
})
