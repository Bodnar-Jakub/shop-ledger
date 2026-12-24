import { expect, test } from 'vitest'
import { customersPerDay } from '../src/sim/customers'
import { MILESTONES, UPGRADES } from '../src/sim/campaign'
import { dailyBills } from '../src/sim/costs'
import { apply, newGame, run } from '../src/sim/engine'
import { addStock, available } from '../src/sim/stock'

test('rent, wages, interest and spoilage each have their own cause', () => {
  const s = newGame(1)
  apply(s, { type: 'takeLoan', amount: 300 })
  addStock(s, 'bread', 30, 3)
  apply(s, { type: 'setPrice', item: 'bread', price: 900 })
  const bills = dailyBills(s)
  run(s, 720 * 5)
  const kinds = new Set(s.ledger.map(e => e.cause.kind))
  for (const k of ['rent', 'wage', 'interest', 'spoilage']) expect(kinds.has(k), k).toBe(true)
  const day2 = s.ledger.filter(e => e.tick === 720 && ['rent', 'wage', 'interest'].includes(e.cause.kind))
  expect(-day2.reduce((a, e) => a + e.amount, 0)).toBe(bills)
})

test('crafting uses exact materials and delivers the goods', () => {
  const s = newGame(2)
  expect(apply(s, { type: 'queueCraft', item: 'iron_sword', qty: 2 }).ok).toBe(false)
  s.shop.workshop = true
  addStock(s, 'iron', 20, 6); addStock(s, 'leather', 20, 6)
  s.rules.restock = {}
  const iron = s.stock.iron.qty, leather = s.stock.leather.qty
  expect(apply(s, { type: 'queueCraft', item: 'iron_sword', qty: 2 }).ok).toBe(true)
  expect([s.stock.iron.qty, s.stock.leather.qty]).toEqual([iron - 6, leather - 2])
  expect(apply(s, { type: 'queueCraft', item: 'steel_sword', qty: 1 }).ok).toBe(false)
  expect(apply(s, { type: 'queueCraft', item: 'jade_mask', qty: 1 }).ok).toBe(false)
  expect(apply(s, { type: 'queueCraft', item: 'dagger', qty: -1 }).ok).toBe(false)
  run(s, 720)
  expect(s.crafting).toHaveLength(0)
  expect(s.crafted).toBe(2)
})

test('bankruptcy takes 5 days in a row below zero, and recovery resets the count', () => {
  const s = newGame(3)
  s.rules.restock = {}; s.stock = {}; s.haggles = []
  s.gold = -5000
  run(s, 720 * 4)
  expect(s.campaign.warningDays).toBe(4)
  s.gold = 5000
  run(s, 720)
  expect(s.campaign).toMatchObject({ warningDays: 0, mode: 'campaign' })
  s.gold = -50_000
  run(s, 720 * 5)
  expect(s.campaign.mode).toBe('bankrupt')
  const tick = s.tick
  run(s, 100)
  expect(s.tick).toBe(tick)
  expect(apply(s, { type: 'setMinMargin', percent: 5 }).ok).toBe(false)
})

test('paying the fifth milestone starts endless mode', () => {
  const s = newGame(4)
  s.gold = 1e6
  expect(MILESTONES).toHaveLength(5)
  for (let i = 1; i < 5; i++) expect(MILESTONES[i]).toBeGreaterThan(MILESTONES[i - 1])
  MILESTONES.forEach((m, i) => {
    expect(s.campaign.milestone).toBe(i)
    expect(apply(s, { type: 'payDebt', amount: m }).ok).toBe(true)
  })
  expect(s.campaign).toMatchObject({ milestone: 5, debtLeft: 0, mode: 'endless' })
  expect(apply(s, { type: 'payDebt', amount: 1 }).ok).toBe(false)
  run(s, 720)
  expect(s.campaign.mode).toBe('endless')
})

test('overpaying never takes more than is owed', () => {
  const s = newGame(5)
  s.gold = 1e6
  apply(s, { type: 'payDebt', amount: 900_000 })
  expect(s.gold).toBe(1e6 - MILESTONES.reduce((a, b) => a + b, 0))
})

test('loans have a limit and are repaid', () => {
  const s = newGame(6)
  expect(apply(s, { type: 'takeLoan', amount: 1e6 }).ok).toBe(false)
  expect(apply(s, { type: 'takeLoan', amount: 400 }).ok).toBe(true)
  expect(s.gold).toBe(1000)
  expect(apply(s, { type: 'repayLoan', amount: 900 }).ok).toBe(true)
  expect([s.gold, s.loan]).toEqual([600, 0])
})

test('every upgrade changes capacity, customer flow or available actions', () => {
  for (const u of UPGRADES) {
    const s = newGame(7)
    s.gold = 1e6
    expect(apply(s, { type: 'buyUpgrade', id: u.id }).ok).toBe(u.milestone === 0 && !u.after)
    s.campaign.milestone = 4
    if (u.after) s.upgrades.push(u.after)
    if (!s.upgrades.includes(u.id)) {
      const before = JSON.stringify([s.shop, customersPerDay(s), s.champions.length])
      expect(apply(s, { type: 'buyUpgrade', id: u.id }).ok, u.id).toBe(true)
      expect(JSON.stringify([s.shop, customersPerDay(s), s.champions.length])).not.toBe(before)
    }
    expect(apply(s, { type: 'buyUpgrade', id: u.id }).ok).toBe(false)
  }
})

test('stock available for sale never goes negative', () => {
  const s = newGame(8)
  run(s, 720 * 20)
  for (const id of Object.keys(s.stock)) expect(available(s, id)).toBeGreaterThanOrEqual(0)
})
