import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import type { GameState } from '../src/sim/types'
import { dataDir, launch, newGame } from './helpers'
import { faceUntil, walkTo } from './walk'

const saved = (data: string) => JSON.parse(readFileSync(join(data, 'saves', 'slot-auto.json'), 'utf8')) as GameState

test('carry a crate from the yard to the shelf and close while carrying', async () => {
  const data = dataDir()
  const { app, page, errors } = await launch(data)
  await newGame(page)
  await walkTo(page, [6.6, -2.2], [6.6, -7.9])
  await walkTo(page, [2.5, -7.9])
  await faceUntil(page, 'KeyD', /Take Bread/)
  await page.keyboard.press('KeyE')
  await page.getByTestId('hands').getByText('Carrying Bread x10').waitFor()
  await walkTo(page, [6.6, -7.9], [6.6, -2.2])
  await walkTo(page, [-4.3, -2.2], [-4.3, -1.2])
  await faceUntil(page, 'KeyW', /Put Bread on the shelf/)
  await page.keyboard.press('KeyE')
  await page.getByTestId('hands').waitFor({ state: 'detached' })
  // Pick it up again and close the game with it in hand.
  await page.keyboard.press('KeyE')
  await page.getByRole('button', { name: 'Take Bread off' }).click()
  await page.getByTestId('hands').waitFor()
  await app.close()
  expect(saved(data).world!.hands).toEqual({ item: 'bread', qty: 10 })
  expect(errors).toEqual([])
}, 170_000)
