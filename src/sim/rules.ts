import { byId, CATEGORIES, type Category, isItem, ITEMS } from './catalog'
import { post } from './ledger'
import { log } from './log'
import { marketPrice, recordTrade, wholesalePrice } from './market'
import { addStock, avgCost, space } from './stock'
import { fail, type GameState, OK, type Result } from './types'
import { wholeNumber } from './validate'

export interface Rules {
  restock: Record<string, { target: number; maxPrice: number }>
  markup: Record<Category, number>
  prices: Record<string, number>
  minMargin: number
}
export type RuleCommand =
  | { type: 'setRestock'; item: string; target: number; maxPrice: number }
  | { type: 'setMarkup'; category: Category; percent: number }
  | { type: 'setPrice'; item: string; price: number | null }
  | { type: 'setMinMargin'; percent: number }
  | { type: 'buyStock'; item: string; qty: number }

export const MAX_PRICE = 1_000_000
const STARTER: Record<string, number> = {
  bread: 10, apples: 10, cheese: 5, trail_rations: 6, herbs: 10, twine: 8, oak: 6, leather: 6, iron: 6,
  salve: 6, antidote: 4, healing: 4, dagger: 3, iron_sword: 2, cap: 3, buckler: 2,
}

export function initRules(s: GameState): void {
  s.rules = { restock: {}, markup: { weapons: 5, armor: 5, potions: 5, food: 5, materials: 5, curios: 5 }, prices: {}, minMargin: 5 }
  s.stock = {}
  for (const [id, n] of Object.entries(STARTER)) {
    s.rules.restock[id] = { target: n, maxPrice: Math.ceil(byId(id).basePrice * 0.8) }
    addStock(s, id, n, wholesalePrice(s, id))
  }
}

/** Basic goods are open to everyone. Trade contacts open the rest. */
export function supplied(s: GameState, id: string): boolean {
  const i = byId(id)
  return i.basePrice <= 90 + s.contacts * 90 && (i.category !== 'curios' || s.contacts >= 1)
}

export const floorPrice = (s: GameState, id: string) => Math.ceil(avgCost(s, id) * (1 + s.rules.minMargin / 100))

export function listPrice(s: GameState, id: string): number {
  const base = s.rules.prices[id] ?? Math.round(marketPrice(s, id) * (1 + s.rules.markup[byId(id).category] / 100))
  return Math.max(1, base, floorPrice(s, id))
}

function buy(s: GameState, id: string, qty: number, kind: string): void {
  const price = wholesalePrice(s, id)
  post(s, -price * qty, { kind, item: id, qty, note: `Bought ${byId(id).name}` })
  addStock(s, id, qty, price)
  recordTrade(s, id, -qty)
  log(s, 'info', `Bought ${byId(id).name} x${qty}`, -price * qty)
}

/** Clerks reorder every hour, keeping enough gold back for the next day's bills. */
export function restock(s: GameState, keep: number): void {
  for (const { id } of ITEMS) {
    const r = s.rules.restock[id]
    if (!r || !r.target || !supplied(s, id)) continue
    const price = wholesalePrice(s, id)
    if (price > r.maxPrice) continue
    const short = r.target - (s.stock[id]?.qty ?? 0)
    // Wait until a third is gone, so the log is not full of single units.
    if (short < Math.max(1, r.target / 3)) continue
    const qty = Math.min(short, space(s), Math.floor((s.gold - keep) / price))
    if (qty > 0) buy(s, id, qty, 'restock')
  }
}

export function applyRule(s: GameState, c: RuleCommand): Result {
  if ('item' in c && !isItem(c.item)) return fail('Unknown item.')
  switch (c.type) {
    case 'setRestock': {
      const target = wholeNumber(c.target, 0, 999)
      const maxPrice = wholeNumber(c.maxPrice, 0, MAX_PRICE)
      if (target === null) return fail('Target must be a whole number from 0 to 999.')
      if (maxPrice === null) return fail('Maximum price must be a whole number of 0 or more.')
      if (target === 0) delete s.rules.restock[c.item]
      else s.rules.restock[c.item] = { target, maxPrice }
      return OK
    }
    case 'setMarkup': {
      const percent = wholeNumber(c.percent, -50, 200)
      if (percent === null) return fail('Markup must be a whole number from -50 to 200.')
      if (!CATEGORIES.includes(c.category)) return fail('Unknown category.')
      s.rules.markup[c.category] = percent
      return OK
    }
    case 'setPrice': {
      if (c.price === null) { delete s.rules.prices[c.item]; return OK }
      const price = wholeNumber(c.price, 1, MAX_PRICE)
      if (price === null) return fail('Price must be a whole number of 1 or more.')
      s.rules.prices[c.item] = price
      return OK
    }
    case 'setMinMargin': {
      const percent = wholeNumber(c.percent, 0, 200)
      if (percent === null) return fail('Minimum margin must be a whole number from 0 to 200.')
      s.rules.minMargin = percent
      return OK
    }
    case 'buyStock': {
      const qty = wholeNumber(c.qty, 1, 999)
      if (qty === null) return fail('Quantity must be a whole number from 1 to 999.')
      if (!supplied(s, c.item)) return fail('No supplier sells this yet. Trade contacts open more goods.')
      if (qty > space(s)) return fail(`Only ${space(s)} spaces left in storage.`)
      if (wholesalePrice(s, c.item) * qty > s.gold) return fail('Not enough gold.')
      buy(s, c.item, qty, 'restock')
      return OK
    }
  }
}
