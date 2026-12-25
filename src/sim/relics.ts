import { byId, type Category } from './catalog'
import { post } from './ledger'
import { log } from './log'
import { pick, rand } from './rng'
import { DAY, dayOf } from './state'
import { fail, type GameState, OK, type Result } from './types'
import type { World } from './world'

/** Odd objects with one rule each. Only a few can be on show, and they feed one another through marks, embers and luck. */
export interface Relic { id: string; name: string; /** At each level. */ by: [number, number, number]; text: (x: number) => string }
const pc = (x: number) => `${Math.round(x * 1000) / 10}%`
const relic = (id: string, name: string, by: Relic['by'], text: Relic['text']): Relic => ({ id, name, by, text })

export const MARKS = 10, RING = 0.25, EMBER = 0.1, MOST_EMBERS = 60, LEVELS = 3
const BELL = 0.15, IDOL = 0.12, MISFORTUNE = 15, FEW = 8, WORTH = 30, POOR = 2000, BURN = 5
export const RELICS: Relic[] = [
  relic('tally', 'Tally stick', [1, 1.5, 2], x => `The sale that rings the tally pays ${pc(x)} more on top`),
  relic('scales', "Baker's scales", [2, 3, 4], x => `Food sales add ${x} more marks to the tally`),
  relic('tongue', 'Silver tongue', [5, 7, 10], x => `A haggle you close at their exact limit adds ${x} more marks`),
  relic('drum', 'Cracked drum', [2, 3, 4], x => `The tally rings ${x} marks sooner`),
  relic('bell', 'Harbour bell', [3, 4, 5], x => `Each ring of the tally makes the next ${x} sales pay ${pc(BELL)} more`),
  relic('echo', 'Echo shell', [0.25, 0.35, 0.5], x => `${pc(x)} chance that the tally rings twice. Luck adds to it`),
  relic('beads', "Merchant's beads", [1, 2, 3], x => `Each further piece in one sale adds ${x} ${x === 1 ? 'mark' : 'marks'}`),
  relic('brazier', 'Travelling brazier', [4, 6, 8], x => `Each thing you craft by hand gives ${x} embers, and each a helper makes gives 1`),
  relic('heart', 'Heart of coal', [0.2, 0.3, 0.4], x => `A burning ember makes a sale pay ${pc(x)} more, not ${pc(EMBER)}, and helpers' sales burn them too`),
  relic('furnace', 'Little furnace', [15, 25, 40], x => `Each ring of the tally burns up to ${BURN} embers for ${x} gold each`),
  relic('flint', 'Flint heart', [8, 12, 18], x => `Every morning brings ${x} embers`),
  relic('clover', 'Pressed clover', [4, 6, 9], x => `Luck +${x}`),
  relic('dice', 'Loaded dice', [0.75, 1, 1.5], x => `Lucky sales pay ${pc(x)} more on top`),
  relic('cat', 'Black cat', [2, 3, 4], x => `Each misfortune gives +${x} luck until morning, up to ${MISFORTUNE}: a lost mission, a customer who walks out, or nothing good from the cellar`),
  relic('coin', 'Two-headed coin', [2, 3, 4], x => `A lucky sale adds ${x} marks`),
  relic('moth', 'Moth in amber', [3, 4, 5], x => `The first ${x} sales of each day are lucky`),
  relic('idol', 'Hungry idol', [6, 8, 11], x => `Each cellar feeding makes the next ${x} sales pay ${pc(IDOL)} more`),
  relic('bone', 'Gnawed bone', [4, 6, 8], x => `Each cellar feeding gives ${x} embers`),
  relic('mouth', 'Second mouth', [1, 2, 3], x => `The cellar can be fed ${x} more ${x === 1 ? 'time' : 'times'} a day`),
  relic('banner', 'Torn banner', [0.1, 0.15, 0.2], x => `For a day after a mission is won, sales pay ${pc(x)} more`),
  relic('scar', 'Scarred shield', [15, 20, 30], x => `A lost mission gives ${x} embers`),
  relic('stone', "Campaigner's stone", [0.06, 0.09, 0.12], x => `Weapons sell for ${pc(x)} more, and mission odds are ${Math.round(x * 67)} points better`),
  relic('glove', 'White glove', [0.2, 0.3, 0.4], x => `Each sale you make in a row pays 2% more than the last, up to ${pc(x)}. A helper's sale ends the row`),
  relic('whistle', "Foreman's whistle", [0.08, 0.11, 0.15], x => `Helpers' sales pay ${pc(x)} more`),
  relic('horn', 'Listening horn', [0.06, 0.09, 0.12], x => `Haggled sales pay ${pc(x)} more, and ${Math.round(x * 200)} more customers in 100 want to haggle`),
  relic('crown', 'Lonely crown', [0.3, 0.45, 0.6], x => `Selling the last one you have of something pays ${pc(x)} more`),
  relic('patch', 'Patchwork cloak', [0.01, 0.015, 0.02], x => `Every kind of goods on your shelves beyond ${FEW} makes sales pay ${pc(x)} more, up to 20 kinds`),
  relic('mirror', 'Twin mirror', [0.15, 0.22, 0.3], x => `Each sale in a row of the same category pays 3% more than the last, up to ${pc(x)}`),
  relic('wheel', 'Painted wheel', [0.07, 0.1, 0.14], x => `A sale of another category than the one before pays ${pc(x)} more`),
  relic('sparrow', "Sparrow's nest", [0.25, 0.4, 0.6], x => `Goods with a base price under ${WORTH} pay ${pc(x)} more`),
  relic('thread', 'Golden thread', [0.25, 0.4, 0.55], x => `The first sale of each item every day pays ${pc(x)} more`),
  relic('moon', 'Moon vial', [8, 12, 18], x => `Luck +${x} for potions`),
  relic('nail', 'Bent nail', [0.15, 0.22, 0.3], x => `After selling materials, the next sale of something else pays ${pc(x)} more`),
  relic('lantern', 'Night lantern', [0.2, 0.3, 0.4], x => `Each thing sold at the night market makes the next day's sales pay 1% more, up to ${pc(x)}`),
  relic('mask', 'Festival mask', [5, 10, 15], x => `Room for ${x} more at your night market stall, and sales there add 2 more marks`),
  relic('purse', 'Bottomless purse', [0.06, 0.09, 0.13], x => `Sales pay 1% more for every 10,000 gold you hold, up to ${pc(x)}`),
  relic('bowl', "Beggar's bowl", [0.2, 0.3, 0.4], x => `Sales pay ${pc(x)} more while you hold less than ${POOR.toLocaleString('en-US')} gold`),
  relic('bill', 'Unpaid bill', [0.03, 0.05, 0.07], x => `Sales pay ${pc(x)} more for every 1,000 you owe on the loan`),
  relic('skull', 'Grinning skull', [0.4, 0.6, 0.8], x => `Sales pay ${pc(x)} more while the cellar has cursed you`),
  relic('frame', 'Empty frame', [0.07, 0.1, 0.13], x => `Every free place in your case makes sales pay ${pc(x)} more`),
  relic('mimic', 'Little mimic', [1, 2, 3], x => `Does what the relic to its left does, at level ${x}`),
]
const BY = new Map(RELICS.map(r => [r.id, r]))
export const relicOf = (id: string) => BY.get(id)

/** What each further place in the case costs. The first two come with it. */
export const PLACES = [0, 0, 10_000, 25_000, 60_000]
/** The dealer comes on every third day. */
const VISIT = 3, FIRST_PRICE = 4000, DEARER = 1000
/** How often each deed turns up a relic, how many a day at most, and how many dawns may pass without one. */
const FIND = { mission: 0.3, feed: 0.05, night: 0.5, limit: 0.06, craft: 0.03 }, FINDS = 2, DRY = 2
export const OPENS_AT = 3

export interface Relics {
  /** Its own dice, so nothing else in the game is moved by them. */
  rng: number
  open: boolean
  /** What stands in each place, and the day it last changed. */
  places: { id: string | null; day: number }[]
  /** The level of each one found. */
  owned: Record<string, number>
  /** What each has earned while on show, with the three shared ones: marks, embers and luck. */
  earned: Record<string, number>
  /** Found and not looked at yet. */
  fresh: string[]
  marks: number
  embers: number
  /** Luck gained from misfortune today. */
  luck: number
  /** Your own sales in a row, and sales in a row of one category. */
  row: number
  kind: Category | null
  same: number
  /** Sales left that pay more, by what caused it. */
  bell: number
  idol: number
  nail: boolean
  /** Until this tick a won mission is celebrated. */
  banner: number
  /** Sold at the last night market, and what of it counts today. */
  night: number
  carry: number
  sold: string[]
  count: number
  found: number
  dry: number
  bought: number
  offers: { id: string; price: number }[]
}
export const newRelics = (seed: number): Relics => ({
  rng: (seed * 40503 + 7717) | 0, open: false, places: [], owned: {}, earned: {}, fresh: [], marks: 0, embers: 0, luck: 0, row: 0, kind: null, same: 0, bell: 0, idol: 0, nail: false,
  banner: 0, night: 0, carry: 0, sold: [], count: 0, found: 0, dry: 0, bought: 0, offers: [],
})

type Has = Pick<World, 'relics'> | undefined
/** Everything at work, with whatever a copy stands for. */
export function atWork(r: Relics): { id: string; level: number }[] {
  return r.places.flatMap(({ id }, i) => {
    if (id !== 'mimic') return id ? [{ id, level: r.owned[id] }] : []
    const left = r.places[i - 1]?.id
    return left && left !== 'mimic' ? [{ id: left, level: r.owned.mimic }] : []
  })
}
/** What a relic gives now, or 0 unless it is on show. */
export const relicGives = (w: Has, id: string): number => (w?.relics.open ? atWork(w.relics).reduce((a, x) => a + (x.id === id ? BY.get(id)!.by[x.level - 1] : 0), 0) : 0)
/** Marks, embers and luck only count once something is on show. */
export const awake = (w: Has) => !!w?.relics.open && w.relics.places.some(p => p.id)
export const marksNeeded = (w: Has) => Math.max(2, MARKS - relicGives(w, 'drum'))
export const luckOf = (w: Has, kind?: Category) => relicGives(w, 'clover') + (w?.relics.luck ?? 0) + (kind === 'potions' ? relicGives(w, 'moon') : 0)
export const missionLuck = (w: Has) => relicGives(w, 'stone') * (2 / 3)

// What happens

export interface Sale { item: string; qty: number; total: number; mine: boolean; kind: string; exact?: boolean }
/** Works out what the relics add to a sale, and pays it. */
export function relicSale(s: GameState, x: Sale): void {
  const w = s.world
  if (!w || !awake(w)) return
  const r = w.relics, { category, basePrice } = byId(x.item), g = (id: string) => relicGives(w, id), more: [string, number][] = []
  const add = (id: string, share: number) => { if (share > 0) more.push([id, share]) }

  const heart = g('heart')
  if (r.embers >= 1 && (x.mine || heart)) { r.embers--; add(heart ? 'heart' : 'embers', heart || EMBER) }
  if (r.bell > 0) { r.bell--; add('bell', BELL) }
  if (r.idol > 0) { r.idol--; add('idol', IDOL) }
  if (s.tick < r.banner) add('banner', g('banner'))
  r.row = x.mine ? r.row + 1 : 0
  add('glove', Math.min(g('glove'), 0.02 * r.row))
  if (!x.mine) add('whistle', g('whistle'))
  if (x.kind === 'haggle') add('horn', g('horn'))
  if (!s.stock[x.item]?.qty) add('crown', g('crown'))
  const kinds = new Set(w.shelves.flat().flatMap(p => (p ? [p.item] : []))).size
  add('patch', g('patch') * Math.max(0, Math.min(20, kinds) - FEW))
  if (r.kind === category) r.same++
  else { if (r.kind) add('wheel', g('wheel')); r.same = 0; r.kind = category }
  add('mirror', Math.min(g('mirror'), 0.03 * r.same))
  if (basePrice < WORTH) add('sparrow', g('sparrow'))
  if (!r.sold.includes(x.item)) { r.sold.push(x.item); add('thread', g('thread')) }
  if (category === 'materials') r.nail = true
  else if (r.nail) { r.nail = false; add('nail', g('nail')) }
  add('lantern', Math.min(g('lantern'), 0.01 * r.carry))
  const before = s.gold - x.total
  add('purse', Math.min(g('purse'), 0.01 * Math.floor(Math.max(0, before) / 10_000)))
  if (before < POOR) add('bowl', g('bowl'))
  add('bill', g('bill') * Math.floor(s.loan / 1000))
  if (w.effects.some(e => CURSES.has(e.id))) add('skull', g('skull'))
  add('frame', g('frame') * r.places.filter(p => !p.id).length)
  if (category === 'weapons') add('stone', g('stone'))

  r.count++
  const luck = luckOf(w, category), lucky = r.count <= g('moth') || (luck > 0 && rand(r) * 100 < luck)
  r.marks += 1 + (category === 'food' ? g('scales') : 0) + (x.exact ? g('tongue') : 0) + (x.qty - 1) * g('beads') + (x.kind === 'night' && g('mask') ? 2 : 0) + (lucky ? g('coin') : 0)
  let rings = 0
  for (const need = marksNeeded(w); r.marks >= need && rings < 3; rings++) r.marks -= need
  if (rings && g('echo') && rand(r) < g('echo') + luck / 100) rings++
  r.marks = Math.min(r.marks, marksNeeded(w) - 1)

  const credit = (id: string, gold: number) => { r.earned[id] = Math.round(((r.earned[id] ?? 0) + gold) * 100) / 100 }
  const shares = more.reduce((a, [, n]) => a + n, 0)
  for (const [id, n] of more) credit(id, x.total * n)
  let sum = x.total * (1 + shares)
  if (rings) {
    const tally = g('tally')
    credit('marks', sum * rings * RING)
    if (tally) credit('tally', sum * rings * tally)
    sum *= 1 + rings * (RING + tally)
    r.bell += rings * g('bell')
  }
  if (lucky) {
    const dice = g('dice')
    credit('luck', sum)
    if (dice) credit('dice', sum * dice)
    sum *= 2 + dice
  }
  if (rings && g('furnace')) {
    const n = Math.min(r.embers, BURN * rings), gold = n * g('furnace')
    r.embers -= n
    credit('furnace', gold)
    sum += gold
  }
  const extra = Math.round(sum - x.total)
  if (extra <= 0) return
  post(s, extra, { kind: 'relic', item: x.item, qty: 0, cogs: 0, ref: x.kind, note: `Your relics made ${byId(x.item).name} pay more` })
}
/** The cellar's curses, by id. Set by the cellar, which knows them. */
export const CURSES = new Set<string>()

const fuel = (s: GameState, n: number) => { const r = s.world!.relics; if (n > 0 && awake(s.world)) r.embers = Math.min(MOST_EMBERS, r.embers + n) }
export function misfortune(s: GameState): void {
  const n = relicGives(s.world, 'cat')
  if (n) s.world!.relics.luck = Math.min(MISFORTUNE, s.world!.relics.luck + n)
}
export function relicFed(s: GameState, good: boolean): void {
  fuel(s, relicGives(s.world, 'bone'))
  s.world!.relics.idol += relicGives(s.world, 'idol')
  if (!good) misfortune(s)
  seek(s, 'feed')
}
export function relicMission(s: GameState, won: boolean): void {
  if (!s.world) return
  if (won) { if (relicGives(s.world, 'banner')) s.world.relics.banner = s.tick + DAY; seek(s, 'mission') }
  else { fuel(s, relicGives(s.world, 'scar')); misfortune(s) }
}
export function relicCraft(s: GameState, byHand: boolean): void {
  const n = relicGives(s.world, 'brazier')
  if (n) fuel(s, byHand ? n : 1)
  if (byHand) seek(s, 'craft')
}
export function relicNight(s: GameState, sold: number): void {
  s.world!.relics.night = sold
  if (sold >= 10) seek(s, 'night')
}
export const relicLimit = (s: GameState) => { if (s.world) seek(s, 'limit') }

// Finding them

/** Every relic is as likely as every other. One that cannot grow further is left out. */
const possible = (r: Relics, not: string[] = []) => RELICS.filter(x => (r.owned[x.id] ?? 0) < LEVELS && !not.includes(x.id))
function gain(s: GameState, id: string, how: string): void {
  const r = s.world!.relics, level = (r.owned[id] = (r.owned[id] ?? 0) + 1)
  r.fresh = [...r.fresh.filter(x => x !== id), id]
  log(s, 'good', level > 1 ? `${how}: another ${BY.get(id)!.name}. It is level ${level} now` : `${how}: ${BY.get(id)!.name}`)
}
function find(s: GameState, how: string): void {
  const r = s.world!.relics, all = possible(r)
  if (!all.length) return
  r.dry = 0
  gain(s, pick(r, all).id, how)
}
const WHERE = { mission: 'Your champion brought back a relic', feed: 'The cellar pushed out a relic', night: 'A stranger left you a relic', limit: 'They threw in a relic', craft: 'You found a relic among the materials' }
function seek(s: GameState, how: keyof typeof FIND): void {
  const r = s.world!.relics
  if (!r.open || r.found >= FINDS || rand(r) >= FIND[how]) return
  r.found++
  find(s, WHERE[how])
}

/** At dawn, and at once when the case opens. */
export function relicsDaily(s: GameState): void {
  const r = s.world!.relics
  if (!r.open) return
  Object.assign(r, { luck: 0, sold: [], count: 0, found: 0, carry: r.night, night: 0 })
  fuel(s, relicGives(s.world, 'flint'))
  if (++r.dry >= DRY) find(s, 'A relic lay on your doorstep')
  r.offers = []
  if (dayOf(s.tick) % VISIT) return
  for (let i = 0; i < 2; i++) {
    const all = possible(r, r.offers.map(o => o.id))
    if (all.length) r.offers.push({ id: pick(r, all).id, price: FIRST_PRICE + DEARER * r.bought })
  }
  if (r.offers.length) log(s, 'good', 'The relic dealer is in town until morning')
}
export function openCase(s: GameState): void {
  const r = s.world!.relics
  if (r.open || s.campaign.milestone < OPENS_AT) return
  r.open = true
  r.places = [{ id: null, day: 0 }, { id: null, day: 0 }]
  log(s, 'good', 'Behind the old ledgers you find a display case, and something in it')
  find(s, 'Your first relic')
}

// What you do

export type RelicCommand = { type: 'showRelic'; place: number; id: string | null } | { type: 'buyPlace' } | { type: 'buyRelic'; id: string } | { type: 'seenRelics' }
export function applyRelics(s: GameState, c: RelicCommand): Result {
  const r = s.world!.relics, today = dayOf(s.tick)
  if (!r.open) return fail(`Opens with debt payment ${OPENS_AT}.`)
  switch (c.type) {
    case 'seenRelics':
      r.fresh = []
      return OK
    case 'showRelic': {
      const p = r.places[c.place]
      if (!p) return fail('There is no such place.')
      if (c.id !== null && !r.owned[c.id]) return fail('You have not found that.')
      if (p.id === c.id) return fail('Nothing would change.')
      if (c.id !== null && r.places.some(x => x.id === c.id)) return fail('That is on show already.')
      // A free place can always be filled. What was put there today stays until morning.
      if (p.id && p.day === today) return fail('You changed this place today. Change it again tomorrow.')
      p.id = c.id
      p.day = today
      return OK
    }
    case 'buyPlace': {
      const cost = PLACES[r.places.length]
      if (cost === undefined) return fail('The case is as large as it gets.')
      if (cost > s.gold) return fail('Not enough gold.')
      post(s, -cost, { kind: 'upgrade', ref: 'case', note: 'A larger display case' })
      r.places.push({ id: null, day: 0 })
      log(s, 'good', 'Your display case has another place', -cost)
      return OK
    }
    case 'buyRelic': {
      const o = r.offers.find(x => x.id === c.id)
      if (!o) return fail('The dealer does not have that.')
      if ((r.owned[o.id] ?? 0) >= LEVELS) return fail('It cannot grow any further.')
      if (o.price > s.gold) return fail('Not enough gold.')
      post(s, -o.price, { kind: 'upgrade', ref: 'relic', note: `Bought ${BY.get(o.id)!.name}` })
      r.offers = r.offers.filter(x => x !== o)
      r.bought++
      gain(s, o.id, 'Bought from the dealer')
      return OK
    }
  }
}

// Saves

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), map = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null && !Array.isArray(x)
const known = (x: unknown) => typeof x === 'string' && BY.has(x)
export const relicsFit = (r: any): boolean => map(r) && [r.rng, r.marks, r.embers, r.luck, r.row, r.same, r.bell, r.idol, r.banner, r.night, r.carry, r.count, r.found, r.dry, r.bought].every(num) && typeof r.open === 'boolean' && typeof r.nail === 'boolean'
  && map(r.owned) && Object.entries(r.owned).every(([k, n]) => known(k) && Number.isInteger(n) && n >= 1 && n <= LEVELS) && map(r.earned) && Object.values(r.earned).every(num)
  && Array.isArray(r.fresh) && r.fresh.every(known) && Array.isArray(r.sold) && r.sold.every((x: unknown) => typeof x === 'string') && (r.kind === null || typeof r.kind === 'string')
  && Array.isArray(r.places) && r.places.length <= PLACES.length && (r.open ? r.places.length >= 2 : !r.places.length) && r.places.every((p: any) => map(p) && num(p.day) && (p.id === null || (known(p.id) && !!r.owned[p.id])))
  && new Set(r.places.flatMap((p: any) => (p.id ? [p.id] : []))).size === r.places.filter((p: any) => p.id).length
  && Array.isArray(r.offers) && r.offers.every((o: any) => map(o) && known(o.id) && num(o.price) && o.price > 0)
