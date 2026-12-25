import { byId } from './catalog'
import { log } from './log'
import { post } from './ledger'
import { keeping } from './seasons'
import { DAY } from './state'
import type { GameState } from './types'

export interface Batch { qty: number; tick: number }
export interface StockLine { qty: number; reserved: number; avgCost: number; batches: Batch[] }

export function units(s: GameState): number {
  let n = 0
  for (const id in s.stock) n += s.stock[id].qty
  return n
}
export const stockValue = (s: GameState) => Math.round(Object.values(s.stock).reduce((a, l) => a + l.qty * l.avgCost, 0))
export const space = (s: GameState) => Math.max(0, s.shop.capacity - units(s))
export const available = (s: GameState, id: string) => (s.stock[id] ? s.stock[id].qty - s.stock[id].reserved : 0)
export const avgCost = (s: GameState, id: string) => s.stock[id]?.avgCost ?? 0

export function addStock(s: GameState, id: string, qty: number, unitCost: number): void {
  if (qty <= 0) return
  const l = (s.stock[id] ??= { qty: 0, reserved: 0, avgCost: 0, batches: [] })
  l.avgCost = (l.avgCost * l.qty + unitCost * qty) / (l.qty + qty)
  l.qty += qty
  const last = l.batches[l.batches.length - 1]
  if (last && last.tick === s.tick) last.qty += qty
  else l.batches.push({ qty, tick: s.tick })
}

/** Removes the oldest units first and returns what they cost. */
export function takeStock(s: GameState, id: string, qty: number): number {
  const l = s.stock[id]
  if (!l || l.qty < qty) throw new Error(`Not enough ${id}`)
  const cost = l.avgCost * qty
  l.qty -= qty
  while (qty > 0) {
    const b = l.batches[0]
    const n = Math.min(b.qty, qty)
    b.qty -= n
    qty -= n
    if (!b.qty) l.batches.shift()
  }
  if (!l.qty) delete s.stock[id]
  return cost
}

export function reserve(s: GameState, id: string, qty: number): boolean {
  if (available(s, id) < qty) return false
  s.stock[id].reserved += qty
  return true
}

export function release(s: GameState, id: string, qty: number): void {
  const l = s.stock[id]
  if (l) l.reserved = Math.max(0, l.reserved - qty)
}

export function spoilDaily(s: GameState): void {
  for (const id of Object.keys(s.stock)) {
    const { shelfLife, category } = byId(id)
    if (!shelfLife) continue
    const life = shelfLife * (category === 'food' ? keeping(s) : 1)
    let old = 0
    for (const b of s.stock[id].batches) if (s.tick - b.tick > life * DAY) old += b.qty
    old = Math.min(old, available(s, id))
    if (!old) continue
    const cogs = takeStock(s, id, old)
    post(s, 0, { kind: 'spoilage', item: id, qty: old, cogs, note: `${byId(id).name} spoiled` })
    log(s, 'bad', `${byId(id).name} spoiled x${old}`, -Math.round(cogs))
  }
}
