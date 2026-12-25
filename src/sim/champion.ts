import { byId, isItem, ITEMS } from './catalog'
import { NAMES } from './clerks'
import { guardOf, saved } from './goblins'
import { post } from './ledger'
import { log } from './log'
import { marketPrice } from './market'
import { CHAINS, type ChainOption, JOBS } from './missions'
import { DOOR, GATE, HERO_SPOTS, INSIDE, OUTSIDE, type Point } from './layout'
import { MAX_OPEN, scale } from './opportunities'
import { hasWorkshop, route } from './paths'
import { between, pick, rand, randInt } from './rng'
import { clamp, DAY, nextId } from './state'
import { addStock, available, avgCost, takeStock } from './stock'
import { missionLuck, relicMission } from './relics'
import { core, perk } from './stars'
import { broke, reach as managed } from './trials'
import { TUNE } from './tuning'
import { fail, type GameState, OK, type Result } from './types'
import { settle } from './world'
import { bringIn, freeSpace } from './yard'
import { dailyBills } from './costs'

export interface Mission {
  id: string
  name: string
  text: string
  difficulty: number
  days: number
  cost: number
  /** Market value of the goods brought back on success, before luck. */
  reward: number
  contact?: boolean
  endsAt: number
  chain?: string
  step?: string
  options?: ChainOption[]
  chosen?: number
}
export interface Champion {
  id: string
  name: string
  level: number
  wins: number
  status: 'ready' | 'away' | 'injured'
  until: number
  gear: string[]
  gearCost: number[]
  mission?: Mission
  /** When they last set out or came back, for the walk you see. */
  moved?: number
  /** Finely made gear, and its extra worth. */
  fine?: { item: string; bonus: number }[]
}
export interface ChainProgress { step: string; startsAt: number; finished: string[] }
export interface MissionReport { id: string; tick: number; champion: string; mission: string; success: boolean; chance: number; cost: number; value: number; text: string }
export interface Forecast { chance: number; days: number; cost: number; expectedValue: number; risks: string[] }
export type ChampionCommand =
  | { type: 'equip'; champion: string; item: string }
  | { type: 'unequip'; champion: string; item: string }
  | { type: 'sendMission'; champion: string; mission: string }
  | { type: 'chooseMission'; mission: string; option: number }

export const SLOTS: Record<string, number> = { weapons: 1, armor: 2, potions: 1 }
/** Chance to lose each piece of gear on a failed mission. A guardian sends them off with everything strapped on tight. */
const unguarded = (s: GameState) => 0.3 - perk(s.world, 'straps'), lossOf = (s: GameState) => unguarded(s) * (guardOf(s) ? 0.5 : 1)
/** Long odds can pay a little more. */
const DANGER = 0.4
const danger = (s: GameState, chance: number) => (chance < DANGER ? 1 + perk(s.world, 'danger') : 1)
export const MAX_CONTACTS = 6

export const gearPower = (id: string) => byId(id).gear?.power ?? (byId(id).category === 'potions' ? Math.round(byId(id).basePrice / 14) + 1 : 0)
export const power = (c: Champion) => 6 + c.level * 4 + c.gear.reduce((a, g) => a + gearPower(g), 0)
export const maxChampions = 3

export function addChampion(s: GameState): void {
  const free = NAMES.filter(n => !s.champions.some(c => c.name === n) && !s.clerks.some(k => k.name === n))
  s.champions.push({ id: nextId(s, 'c'), name: pick(s, free), level: 1, wins: 0, status: 'ready', until: 0, gear: [], gearCost: [] })
}

export function initChampions(s: GameState): void {
  s.champions = []
  s.missions = []
  s.missionReports = []
  s.chain = { step: 'start', startsAt: 0, finished: [] }
  addChampion(s)
  refreshMissions(s)
}

/** Harder missions pay more than proportionally, so a risk can be the better choice. */
const missionValue = (difficulty: number) => TUNE.missionBase + TUNE.missionPerPoint * difficulty ** 1.3

/** Bigger shops hear of bigger missions. In the 3D shop a champion costs more to come by, so they bring more. */
const reach = (s: GameState) => Math.sqrt(scale(s)) * (s.world ? 1.35 : 1)

function job(s: GameState): Mission {
  const best = Math.max(1, ...s.champions.map(c => c.level))
  const difficulty = Math.round(14 + best * 6 + between(s, -2, 20 + best * 6))
  const [name, text] = pick(s, JOBS.filter(j => !s.missions.some(m => m.name === j[0])))
  const reward = Math.round(missionValue(difficulty) * between(s, 0.85, 1.2) * reach(s))
  const m: Mission = { id: nextId(s, 'm'), name, text, difficulty, days: pick(s, [0.5, 1, 1, 1.5]), cost: Math.round(reward * between(s, 0.08, 0.16)), reward, endsAt: s.tick + randInt(s, 2, 4) * DAY }
  if (s.contacts < MAX_CONTACTS && rand(s) < 0.12) { m.contact = true; m.reward = Math.round(m.reward * 0.7) }
  return m
}

function chainMission(s: GameState): Mission | null {
  // Once all are told, the 3D shop hears them again from the first.
  const told = s.world && s.chain.finished.length >= CHAINS.length ? s.world.trials.told : s.chain.finished
  const chain = CHAINS.find(c => !told.includes(c.id))
  if (!chain || s.tick < s.chain.startsAt || s.missions.some(m => m.chain) || s.champions.some(c => c.mission?.chain)) return null
  const step = chain.steps[s.chain.step]
  const nth = CHAINS.indexOf(chain)
  const difficulty = 20 + nth * 15
  const reward = Math.round(missionValue(difficulty) * 1.5 * reach(s))
  return { id: nextId(s, 'm'), name: step.title, text: step.text, difficulty, days: 1, cost: Math.round(reward * 0.1), reward, endsAt: Number.MAX_SAFE_INTEGER, chain: chain.id, step: s.chain.step, options: step.options }
}

export function refreshMissions(s: GameState): void {
  if (s.world && !s.champions.length) return
  s.missions = s.missions.filter(m => m.endsAt > s.tick)
  while (s.missions.filter(m => !m.chain).length < 3) s.missions.push(job(s))
  const c = chainMission(s)
  if (c) s.missions.unshift(c)
}

function terms(m: Mission): { difficulty: number; reward: number } {
  const o = m.chosen === undefined ? undefined : m.options?.[m.chosen]
  const items = (o?.items ?? []).reduce((a, id) => a + byId(id).basePrice, 0)
  return { difficulty: m.difficulty + (o?.risk ?? 0), reward: m.reward * (o?.reward ?? 1) + items }
}

export function forecast(s: GameState, championId: string, missionId: string): Forecast | null {
  const c = s.champions.find(x => x.id === championId)
  const m = s.missions.find(x => x.id === missionId) ?? (c?.mission?.id === missionId ? c.mission : undefined)
  if (!c || !m) return null
  const t = terms(m)
  const chance = clamp(1 / (1 + Math.exp((t.difficulty - power(c) - (s.upgrades.includes('renown') ? 6 : 0)) / 7)) + core(s.world, 'cellar') + missionLuck(s.world), 0.05, 0.95)
  const lossy = c.gear.filter(g => byId(g).gear)
  const drunk = c.gear.filter(g => !byId(g).gear)
  const lose = lossy.reduce((a, g) => a + marketPrice(s, g), 0) * lossOf(s) * (1 - chance)
  const used = drunk.reduce((a, g) => a + marketPrice(s, g), 0) + repairCost(s, c)
  const risks = [`Injured for 1 to 3 days if it fails (${Math.round((1 - chance) * 100)}%)`]
  if (lossy.length) risks.push(`Each piece of gear has a ${Math.round(lossOf(s) * 100)}% chance to be lost if it fails`)
  if (drunk.length) risks.push(`${drunk.map(g => byId(g).name).join(', ')} will be used up`)
  return { chance, days: m.days, cost: m.cost, expectedValue: Math.round(chance * t.reward * danger(s, chance) - m.cost - lose - used), risks }
}

const repairCost = (s: GameState, c: Champion) =>
  Math.round(c.gear.filter(g => byId(g).gear).reduce((a, g) => a + byId(g).basePrice, 0) * (s.shop.workshop || (s.world && hasWorkshop(s)) ? 0.03 : 0.06))

/** Goods worth roughly `value`, favoring things suppliers do not sell. */
function haul(s: GameState, value: number): Record<string, number> {
  const out: Record<string, number> = {}
  let left = value
  for (let n = 0; n < 5 && left > 8; n++) {
    const pool = ITEMS.filter(i => i.category !== 'food' && marketPrice(s, i.id) <= left)
    if (!pool.length) break
    const rare = pool.filter(i => marketPrice(s, i.id) > left * 0.3)
    const i = pick(s, rare.length && rand(s) < 0.75 ? rare : pool)
    const qty = clamp(Math.floor((left * between(s, 0.4, 0.9)) / marketPrice(s, i.id)), 1, 10)
    out[i.id] = (out[i.id] ?? 0) + qty
    left -= qty * marketPrice(s, i.id)
  }
  return out
}

/** The bonus of a fine piece that leaves a champion's gear, once no plain one is left to account for it. */
function giveFine(c: Champion, item: string): number {
  const all = c.fine?.filter(f => f.item === item) ?? []
  if (all.length <= c.gear.filter(g => g === item).length) return 0
  c.fine = c.fine!.filter(f => f !== all[0])
  return all[0].bonus
}

/** Follows a story in which the greatest risk is chosen at every step. */
function dare(s: GameState, m: Mission, o: ChainOption): void {
  const t = s.world?.trials
  if (!t || t.done.includes('hard')) return
  if (o.risk < Math.max(...m.options!.map(x => x.risk))) return broke(s, 'hard', `You chose the safer way: ${o.label}`)
  if (m.step === 'start') { t.run.hard = 1; delete t.why.hard }
  else if (t.run.hard && !o.next) managed(s, 'hard')
}
function endStory(s: GameState, id: string): void {
  if (!s.chain.finished.includes(id)) { s.chain.finished.push(id); return }
  const t = s.world?.trials
  if (!t) return
  t.told.push(id)
  if (CHAINS.every(c => t.told.includes(c.id))) t.told = []
}

export function resolveMission(s: GameState, c: Champion): void {
  const m = c.mission!
  const f = forecast(s, c.id, m.id)!, unarmed = !c.gear.length
  const success = rand(s) < f.chance
  delete c.mission
  if (s.world) c.moved = s.tick
  const fee = repairCost(s, c)
  if (fee) post(s, -fee, { kind: 'repair', ref: m.id, note: `Repaired ${c.name}'s gear` })
  for (let i = c.gear.length - 1; i >= 0; i--) {
    const g = c.gear[i]
    const used = !byId(g).gear
    if (!used) {
      if (success) continue
      const roll = rand(s)
      if (roll >= lossOf(s)) { if (roll < unguarded(s)) saved(s, marketPrice(s, g)); continue }
    }
    post(s, 0, { kind: used ? 'potionUsed' : 'gearLost', item: g, qty: 1, cogs: c.gearCost[i], ref: m.id, note: `${byId(g).name} ${used ? 'used' : 'lost'} by ${c.name}` })
    c.gear.splice(i, 1)
    giveFine(c, g)
    c.gearCost.splice(i, 1)
  }
  const report: MissionReport = { id: m.id, tick: s.tick, champion: c.name, mission: m.name, success, chance: f.chance, cost: m.cost, value: 0, text: '' }
  if (success) {
    c.status = 'ready'
    c.wins++
    if (s.world) s.world.trials.won++
    if (f.chance <= 0.1) managed(s, 'fool')
    if (unarmed) managed(s, 'hands')
    if (c.wins >= c.level * 2 && c.level < 12) { c.level++; c.wins = 0; log(s, 'good', `${c.name} reached level ${c.level}`) }
    const o = m.chosen === undefined ? undefined : m.options?.[m.chosen]
    const goods = haul(s, m.reward * (o?.reward ?? 1) * danger(s, f.chance) * between(s, 0.85, 1.15))
    for (const id of o?.items ?? []) goods[id] = (goods[id] ?? 0) + 1
    const names: string[] = [], sold: string[] = []
    let paid = 0
    for (const [id, qty] of Object.entries(goods)) {
      const fits = Math.min(qty, freeSpace(s))
      report.value += marketPrice(s, id) * fits
      if (fits) names.push(`${fits} x ${byId(id).name}`)
      bringIn(s, id, fits)
      // Whatever does not fit is sold on the spot at a poor price.
      const sum = Math.round(marketPrice(s, id) * 0.6) * (qty - fits)
      paid += sum
      if (qty > fits) { sold.push(`${qty - fits} x ${byId(id).name}`); post(s, sum, { kind: 'missionSale', item: id, qty: qty - fits, cogs: 0, ref: m.id, note: `Sold overflow ${byId(id).name}` }) }
    }
    report.value += paid
    const left = sold.length ? `No room for ${sold.join(', ')}, sold for ${paid} gold.` : ''
    s.reputation = clamp(s.reputation + 0.8, 0, 100)
    if ((m.contact || o?.contact) && s.contacts < MAX_CONTACTS) {
      s.contacts++
      names.push('a new trade contact')
      log(s, 'good', 'New trade contact: more goods and better supplier prices')
    }
    report.text = `${o?.ending ? `${o.ending} ` : ''}${[names.length ? `Brought back ${names.join(', ')}.` : '', left].filter(Boolean).join(' ')}`
    log(s, 'good', `${c.name} succeeded: ${m.name}`, report.value)
    if (left) log(s, 'info', left)
    if (m.chain && o) {
      dare(s, m, o)
      if (o.next) s.chain.step = o.next
      else { endStory(s, m.chain); s.chain.step = 'start'; s.chain.startsAt = s.tick + 3 * DAY }
    }
  } else {
    c.status = 'injured'
    c.until = s.tick + randInt(s, DAY, 3 * DAY)
    report.text = `${c.name} came back hurt and empty-handed.`
    log(s, 'bad', `${c.name} failed: ${m.name}`)
  }
  s.missionReports.push(report)
  relicMission(s, success)
  if (s.missionReports.length > 60) s.missionReports.shift()
  refreshMissions(s)
}

export function bestMission(s: GameState, c: Champion, ok: (f: Forecast, m: Mission) => boolean = () => true): { mission: Mission; f: Forecast } | null {
  let best: { mission: Mission; f: Forecast } | null = null
  for (const m of s.missions) {
    if (m.options && m.chosen === undefined) continue
    const f = forecast(s, c.id, m.id)!
    if (!ok(f, m)) continue
    if (!best || f.expectedValue / (f.days + 0.3) > best.f.expectedValue / (best.f.days + 0.3)) best = { mission: m, f }
  }
  return best
}

function offer(s: GameState): void {
  s.opportunities = s.opportunities.filter(o => o.data.kind !== 'champion' || isOpen(s, o.data))
  if (s.opportunities.length >= MAX_OPEN || rand(s) > 1 / 40) return
  for (const c of s.champions) {
    if (c.status !== 'ready' || s.opportunities.some(o => o.data.kind === 'champion' && o.data.champion === c.id)) continue
    const b = bestMission(s, c)
    if (!b || b.f.expectedValue <= 0) continue
    const lose = c.gear.reduce((a, g) => a + marketPrice(s, g), 0)
    s.opportunities.push({
      id: nextId(s, 'o'), kind: 'champion', title: `${c.name} is ready: ${b.mission.name}`, low: -b.mission.cost - lose, high: Math.round(terms(b.mission).reward * 1.15 - b.mission.cost),
      endsAt: Math.min(s.tick + 500, b.mission.endsAt), data: { kind: 'champion', champion: c.id, mission: b.mission.id }, pool: 0,
    })
    return
  }
}
const isOpen = (s: GameState, d: { champion: string; mission: string }) =>
  s.champions.some(c => c.id === d.champion && c.status === 'ready') && s.missions.some(m => m.id === d.mission)

export function tickChampions(s: GameState): void {
  for (const c of s.champions) {
    if (c.status === 'away' && s.tick >= c.until) resolveMission(s, c)
    else if (c.status === 'injured' && s.tick >= c.until) { c.status = 'ready'; log(s, 'info', `${c.name} has recovered`) }
  }
  if (s.tick % 60 === 0) refreshMissions(s)
  if (!s.world) return offer(s)
  if (s.tick % 60 === 0) standingOrders(s)
}

const REST = 120
/** Sends whoever is ready on the best mission that is safe enough, and keeps tonight's bills back. */
function standingOrders(s: GameState): void {
  const least = s.world!.autoSend
  if (!least || !s.upgrades.includes('standing')) return
  for (const c of s.champions) {
    // Time to come home, and for you to change their gear.
    if (c.status !== 'ready' || s.tick - (c.moved ?? -REST) < REST) continue
    const b = bestMission(s, c, (f, m) => !m.chain && f.chance >= least && f.expectedValue > 0 && f.cost <= s.gold - dailyBills(s))
    if (b) applyChampion(s, { type: 'sendMission', champion: c.id, mission: b.mission.id })
  }
}

const HERO_PACE = 1.5
/** Where a champion can be seen, if at all. `path` is the walk they are on. */
export function championAt(s: GameState, c: Champion): { here: boolean; limp: boolean; path: Point[]; t0: number; t1: number } {
  const spot = HERO_SPOTS[s.champions.indexOf(c) % HERO_SPOTS.length], limp = c.status === 'injured', away = c.status === 'away'
  if (c.moved === undefined || s.tick > c.moved + 40) return { here: !away, limp, path: [spot], t0: 0, t1: 0 }
  const path = away ? [spot, INSIDE, DOOR, OUTSIDE] : [GATE, ...route(s, GATE, spot)]
  const long = path.slice(1).reduce((a, [x, z], i) => a + Math.hypot(x - path[i][0], z - path[i][1]), 0)
  const t1 = c.moved + Math.ceil(long / (HERO_PACE * (limp ? 0.6 : 1)))
  return { here: !away || s.tick < t1, limp, path, t0: c.moved, t1 }
}

export function applyChampion(s: GameState, c: ChampionCommand): Result {
  if (c.type === 'chooseMission') {
    const m = s.missions.find(x => x.id === c.mission)
    if (!m?.options) return fail('There is nothing to choose here.')
    if (!Number.isInteger(c.option) || !m.options[c.option]) return fail('That is not one of the choices.')
    m.chosen = c.option
    return OK
  }
  const hero = s.champions.find(x => x.id === c.champion)
  if (!hero) return fail('Unknown champion.')
  if (hero.status === 'away') return fail(`${hero.name} is away on a mission.`)
  if (c.type === 'sendMission') {
    if (hero.status !== 'ready') return fail(`${hero.name} is still recovering.`)
    const m = s.missions.find(x => x.id === c.mission)
    if (!m) return fail('That mission is no longer available.')
    if (m.options && m.chosen === undefined) return fail('Choose an approach first.')
    if (m.cost > s.gold) return fail('Not enough gold for supplies.')
    post(s, -m.cost, { kind: 'mission', ref: m.id, note: `Supplies for ${m.name}` })
    s.missions = s.missions.filter(x => x !== m)
    hero.mission = m
    hero.status = 'away'
    hero.until = s.tick + Math.round(m.days * DAY)
    if (s.world) hero.moved = s.tick
    log(s, 'info', `${hero.name} left: ${m.name}`, -m.cost)
    s.opportunities = s.opportunities.filter(o => o.data.kind !== 'champion' || isOpen(s, o.data))
    refreshMissions(s)
    return OK
  }
  if (!isItem(c.item)) return fail('Unknown item.')
  if (c.type === 'equip') {
    const slot = SLOTS[byId(c.item).category]
    if (!slot) return fail('A champion cannot use that.')
    if (hero.gear.filter(g => byId(g).category === byId(c.item).category).length >= slot) return fail('That slot is full.')
    if (available(s, c.item) < 1) return fail('None in stock.')
    hero.gearCost.push(avgCost(s, c.item))
    takeStock(s, c.item, 1)
    hero.gear.push(c.item)
    if (s.world) {
      // Plain ones go first; a fine one keeps its bonus for when it comes back.
      const mine = s.world.fine[c.item]
      if (mine && mine.length > available(s, c.item)) (hero.fine ??= []).push({ item: c.item, bonus: mine.pop()! })
      settle(s, c.item)
    }
    return OK
  }
  const i = hero.gear.indexOf(c.item)
  if (i < 0) return fail(`${hero.name} is not carrying that.`)
  if (freeSpace(s) < 1) return fail('No space left in storage.')
  addStock(s, c.item, 1, hero.gearCost[i])
  hero.gear.splice(i, 1)
  hero.gearCost.splice(i, 1)
  const bonus = giveFine(hero, c.item)
  if (bonus) (s.world!.fine[c.item] ??= []).push(bonus)
  return OK
}
