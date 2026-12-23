import { byId, isItem } from './catalog'
import { log } from './log'
import { addStock, available, space, takeStock } from './stock'
import { fail, type GameState, OK, type Result } from './types'
import { wholeNumber } from './validate'

export interface CraftJob { item: string; left: number; unitCost: number; doneAt: number }
export type CraftCommand = { type: 'queueCraft'; item: string; qty: number }

export const craftTime = (id: string) => Math.round(12 + byId(id).basePrice * 0.35)

export function applyCraft(s: GameState, c: CraftCommand): Result {
  if (!s.shop.workshop) return fail('Build a workshop first.')
  if (!isItem(c.item) || !byId(c.item).recipe) return fail('There is no recipe for that.')
  const qty = wholeNumber(c.qty, 1, 99)
  if (qty === null) return fail('Quantity must be a whole number from 1 to 99.')
  const recipe = Object.entries(byId(c.item).recipe!)
  for (const [id, n] of recipe) if (available(s, id) < n * qty) return fail(`Needs ${n * qty} ${byId(id).name}. You have ${available(s, id)}.`)
  let cost = 0
  for (const [id, n] of recipe) cost += takeStock(s, id, n * qty)
  s.crafting.push({ item: c.item, left: qty, unitCost: cost / qty, doneAt: s.crafting.length ? 0 : s.tick + craftTime(c.item) })
  return OK
}

export function tickWorkshop(s: GameState): void {
  const j = s.crafting[0]
  if (!j || s.tick < j.doneAt || space(s) < 1) return
  addStock(s, j.item, 1, j.unitCost)
  s.crafted++
  j.left--
  if (j.left > 0) { j.doneAt = s.tick + craftTime(j.item); return }
  log(s, 'info', `Workshop finished: ${byId(j.item).name}`)
  s.crafting.shift()
  if (s.crafting[0]) s.crafting[0].doneAt = s.tick + craftTime(s.crafting[0].item)
}
