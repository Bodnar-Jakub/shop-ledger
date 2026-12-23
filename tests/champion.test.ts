import { expect, test } from 'vitest'
import { forecast, type Mission, resolveMission } from '../src/sim/champion'
import { byId } from '../src/sim/catalog'
import { apply, newGame, run } from '../src/sim/engine'
import { CHAINS } from '../src/sim/missions'
import { addStock, available } from '../src/sim/stock'

const rich = (seed: number) => { const s = newGame(seed); s.gold = 20_000; s.shop.capacity = 5000; return s }

test('the stated chance matches what happens', () => {
  let won = 0, expected = 0
  for (let seed = 0; seed < 5000; seed++) {
    const s = rich(seed)
    const hero = s.champions[0], m = s.missions[seed % s.missions.length]
    if (m.options) apply(s, { type: 'chooseMission', mission: m.id, option: seed % m.options.length })
    expected += forecast(s, hero.id, m.id)!.chance
    expect(apply(s, { type: 'sendMission', champion: hero.id, mission: m.id }).ok).toBe(true)
    resolveMission(s, hero)
    if (hero.status === 'ready') won++
  }
  expect(Math.abs(won - expected) / 5000).toBeLessThan(0.03)
})

test('better gear never lowers the chance', () => {
  const s = rich(1)
  const hero = s.champions[0].id, m = s.missions[0].id
  const weapons = ['dagger', 'spear', 'mace', 'halberd', 'runeblade']
  let last = forecast(s, hero, m)!.chance
  for (const w of weapons) {
    addStock(s, w, 1, 10)
    expect(apply(s, { type: 'equip', champion: hero, item: w }).ok).toBe(true)
    const now = forecast(s, hero, m)!.chance
    expect(now).toBeGreaterThanOrEqual(last)
    last = now
    apply(s, { type: 'unequip', champion: hero, item: w })
  }
})

test('equipping takes the item off sale and unequipping returns it', () => {
  const s = rich(2), hero = s.champions[0].id
  const n = available(s, 'iron_sword')
  apply(s, { type: 'equip', champion: hero, item: 'iron_sword' })
  expect(available(s, 'iron_sword')).toBe(n - 1)
  expect(apply(s, { type: 'equip', champion: hero, item: 'dagger' }).ok).toBe(false)
  expect(apply(s, { type: 'equip', champion: hero, item: 'bread' }).ok).toBe(false)
  apply(s, { type: 'unequip', champion: hero, item: 'iron_sword' })
  expect(available(s, 'iron_sword')).toBe(n)
})

test('failure injures, may lose gear, and always heals', () => {
  let failures = 0, lost = 0
  for (let seed = 0; seed < 400; seed++) {
    const s = rich(seed), hero = s.champions[0]
    apply(s, { type: 'equip', champion: hero.id, item: 'iron_sword' })
    const m = s.missions[0]
    m.difficulty = 90
    if (m.options) apply(s, { type: 'chooseMission', mission: m.id, option: 0 })
    apply(s, { type: 'sendMission', champion: hero.id, mission: m.id })
    resolveMission(s, hero)
    if (hero.status !== 'injured') continue
    failures++
    if (!hero.gear.length) lost++
    run(s, hero.until - s.tick + 1)
    expect(hero.status).toBe('ready')
    expect(s.champions).toContain(hero)
  }
  expect(failures).toBeGreaterThan(300)
  expect(lost).toBeGreaterThan(20)
  expect(lost).toBeLessThan(failures)
})

test('an away champion cannot be sent, equipped or stripped', () => {
  const s = rich(3), hero = s.champions[0], [a, b] = s.missions.filter(m => !m.options)
  apply(s, { type: 'equip', champion: hero.id, item: 'iron_sword' })
  expect(apply(s, { type: 'sendMission', champion: hero.id, mission: a.id }).ok).toBe(true)
  expect(apply(s, { type: 'sendMission', champion: hero.id, mission: b.id }).ok).toBe(false)
  expect(apply(s, { type: 'equip', champion: hero.id, item: 'cap' }).ok).toBe(false)
  expect(apply(s, { type: 'unequip', champion: hero.id, item: 'iron_sword' }).ok).toBe(false)
  const until = hero.until
  run(s, until - s.tick)
  expect(hero.status).not.toBe('away')
})

test('six chains of three steps, and every option leads somewhere real', () => {
  expect(CHAINS).toHaveLength(6)
  for (const c of CHAINS) {
    const seen = new Set<string>()
    const walk = (id: string, depth: number) => {
      expect(c.steps[id], `${c.id}/${id}`).toBeDefined()
      seen.add(id)
      expect(c.steps[id].options.length).toBeGreaterThanOrEqual(2)
      for (const o of c.steps[id].options) {
        if (o.next) walk(o.next, depth + 1)
        else { expect(o.ending).toBeTruthy(); expect(depth).toBe(3) }
        for (const item of o.items ?? []) expect(byId(item)).toBeDefined()
      }
    }
    walk('start', 1)
    expect(seen.size).toBe(Object.keys(c.steps).length)
  }
})

test('a chain advances on success and can be finished', () => {
  const s = rich(4)
  let steps = 0
  for (let i = 0; i < 60 && s.chain.finished.length === 0; i++) {
    const hero = s.champions[0]
    const m: Mission | undefined = s.missions.find(x => x.chain)
    if (m && hero.status === 'ready') {
      expect(apply(s, { type: 'sendMission', champion: hero.id, mission: m.id }).ok).toBe(false)
      expect(apply(s, { type: 'chooseMission', mission: m.id, option: 9 }).ok).toBe(false)
      expect(apply(s, { type: 'chooseMission', mission: m.id, option: i % 2 }).ok).toBe(true)
      m.difficulty = -100
      expect(apply(s, { type: 'sendMission', champion: hero.id, mission: m.id }).ok).toBe(true)
      steps++
    }
    run(s, 720)
  }
  expect(s.chain.finished).toHaveLength(1)
  expect(steps).toBeGreaterThanOrEqual(3)
})

test('a ready champion shows up as an opportunity', () => {
  const s = newGame(5)
  let seen = false
  for (let i = 0; i < 1500; i++) { run(s, 1); seen ||= s.opportunities.some(o => o.kind === 'champion') }
  expect(seen).toBe(true)
})
