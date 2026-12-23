import type { Cause, GameState } from './types'
import { dayOf } from './state'

export const KEEP_DAYS = 30

export function post(s: GameState, amount: number, cause: Cause): void {
  const whole = Math.round(amount)
  s.gold += whole
  s.ledger.push({ tick: s.tick, amount: whole, cause })
}

/** Folds entries older than KEEP_DAYS into daily totals so saves stay small. */
export function rollUp(s: GameState): void {
  const oldest = dayOf(s.tick) - KEEP_DAYS
  let n = 0
  while (n < s.ledger.length && dayOf(s.ledger[n].tick) < oldest) n++
  if (!n) return
  // Days are rolled up in order, so only totals from the days being folded can match.
  const from = dayOf(s.ledger[0].tick)
  const index = new Map(s.totals.filter(t => t.day >= from).map(t => [`${t.day}|${t.kind}|${t.item ?? ''}`, t]))
  for (const e of s.ledger.splice(0, n)) {
    const day = dayOf(e.tick)
    const key = `${day}|${e.cause.kind}|${e.cause.item ?? ''}`
    let t = index.get(key)
    if (!t) {
      t = { day, kind: e.cause.kind, item: e.cause.item, amount: 0, cogs: 0, count: 0 }
      if (t.item === undefined) delete t.item
      index.set(key, t)
      s.totals.push(t)
    }
    t.amount += e.amount
    t.cogs += e.cause.cogs ?? 0
    t.count++
  }
}

export const ledgerSum = (s: GameState) =>
  s.ledger.reduce((a, e) => a + e.amount, 0) + s.totals.reduce((a, t) => a + t.amount, 0)
