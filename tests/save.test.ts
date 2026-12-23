import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { SaveFiles } from '../electron/files'
import { BOTS } from '../src/bots/bots'
import { apply, newGame, run, tick } from '../src/sim/engine'
import { deserialize, serialize } from '../src/sim/save'
import type { GameState } from '../src/sim/types'

function played(seed: number, days: number): GameState {
  const s = newGame(seed)
  for (let t = 0; t < days * 720; t++) { tick(s); if (s.tick % 10 === 0) for (const c of BOTS.careful(s)) apply(s, c) }
  return s
}

test('save, load and play on matches never having saved', () => {
  const s = played(1, 40)
  const r = deserialize(serialize(s))
  if (!r.ok) throw new Error(r.error)
  run(s, 5000); run(r.state, 5000)
  expect(JSON.stringify(r.state)).toBe(JSON.stringify(s))
})

test('damaged files are refused with a reason', () => {
  const good = serialize(played(2, 2))
  const parsed = JSON.parse(good)
  const bad = [
    '', '{}', 'null', '[]', 'hello', good.slice(0, good.length / 2),
    JSON.stringify({ ...parsed, version: 99 }), JSON.stringify({ ...parsed, gold: 'lots' }),
    JSON.stringify({ ...parsed, stock: null }), JSON.stringify({ ...parsed, clerks: 5 }),
  ]
  for (const text of bad) {
    const r = deserialize(text)
    expect(r.ok, text.slice(0, 40)).toBe(false)
    if (!r.ok) expect(r.error.length).toBeGreaterThan(5)
  }
})

test('slots are independent, and one damaged slot leaves the rest listed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ledger-'))
  const files = new SaveFiles(dir)
  expect(files.list()).toEqual([])
  files.write('1', serialize(played(3, 3)))
  files.write('auto', serialize(newGame(4)))
  writeFileSync(join(dir, 'slot-2.json'), '{"broken')
  const list = files.list()
  expect(list.map(x => x.slot).sort()).toEqual(['1', '2', 'auto'])
  expect(list.find(x => x.slot === '1')).toMatchObject({ day: 4, damaged: false })
  expect(list.find(x => x.slot === '2')).toMatchObject({ damaged: true })
  expect(files.read('3')).toBeNull()
})

test('an interrupted write keeps the previous save', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ledger-'))
  const files = new SaveFiles(dir)
  const first = serialize(newGame(5))
  files.write('1', first)
  // What a crash halfway through leaves behind.
  writeFileSync(join(dir, 'slot-1.json.tmp'), first.slice(0, 30))
  expect(files.read('1')).toBe(first)
  files.write('1', serialize(newGame(6)))
  expect(existsSync(join(dir, 'slot-1.json.tmp'))).toBe(false)
  expect(JSON.parse(readFileSync(join(dir, 'slot-1.json'), 'utf8')).seed).toBe(6)
})

test('only the four known slots can be used', () => {
  const files = new SaveFiles(mkdtempSync(join(tmpdir(), 'ledger-')))
  for (const slot of ['../x', '4', '', 'auto/../../x']) {
    expect(() => files.write(slot, '{}')).toThrow()
    expect(() => files.read(slot)).toThrow()
  }
})
