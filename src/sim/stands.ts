import { byId, type Category, isItem } from './catalog'
import { post } from './ledger'
import { log } from './log'
import { fail, type GameState, OK, type Result } from './types'
import { wholeNumber } from './validate'
import { core } from './stars'
import type { Pile, World } from './world'

/** Places on a shelf as it is bought, and after a longer board goes in. */
export const SLOTS = 6, WIDE = 9
/** How many of one thing fit in a place. Furniture made for the goods stacks them better. */
export const SLOT_SIZE = 10, SNUG = 15
export const REFIT_COST = 160, WIDEN_COST = 140
/** Customers accept this much more for goods on furniture made for them. */
export const SHOWN = 1.06

export const KINDS = ['plain', 'arms', 'potions', 'food', 'bins', 'case'] as const
export type StandKind = (typeof KINDS)[number]
export const STANDS: Record<StandKind, { name: string; takes: Category[] | null; text: string }> = {
  plain: { name: 'Shelf', takes: null, text: 'Takes anything' },
  arms: { name: 'Arms rack', takes: ['weapons', 'armor'], text: 'Weapons and armor only' },
  potions: { name: 'Potion cabinet', takes: ['potions'], text: 'Potions only' },
  food: { name: 'Food stall', takes: ['food'], text: 'Food only' },
  bins: { name: 'Material bins', takes: ['materials'], text: 'Materials only' },
  case: { name: 'Curio case', takes: ['curios'], text: 'Curios only' },
}
/** What belongs in one place, and how many helpers keep there. */
export interface Plan { item: string; keep: number }
export interface Stand { kind: StandKind; /** One entry for each place on the shelf. */ plan: (Plan | null)[] }
export const newStand = (places = SLOTS): Stand => ({ kind: 'plain', plan: Array(places).fill(null) })

export const takes = (st: Stand, item: string) => { const t = STANDS[st.kind].takes; return !t || t.includes(byId(item).category) }
export const holds = (st: Stand) => (st.kind === 'plain' ? SLOT_SIZE : SNUG)
/** What special furniture is worth in this shop. */
export const shownBy = (w: World) => SHOWN + core(w, 'shop')
/** What good furniture adds to what they will pay. */
export const shown = (w: World, shelf: number) => (w.stands[shelf] && w.stands[shelf].kind !== 'plain' ? shownBy(w) : 1)
/** The one kind of goods on all shelves, when each of them holds something. */
export function themedKind(w: World): Category | null {
  let kind: Category | null = null
  for (const shelf of w.shelves) {
    let any = false
    for (const p of shelf) if (p) { const c = byId(p.item).category; if (kind && c !== kind) return null; kind = c; any = true }
    if (!any) return null
  }
  return kind
}
export const planned = (w: World, item: string) => w.stands.some(st => st.plan.some(p => p?.item === item))
/** Goods standing where the plan wants something else. */
export const misplaced = (w: World, shelf: number, slot: number) => { const p = w.shelves[shelf][slot], plan = w.stands[shelf].plan[slot]; return !!p && !!plan && plan.item !== p.item }

/** Puts units on a shelf: where the plan wants them, then beside their own kind, then in a free place. Returns how many did not fit. */
export function fillShelf(w: World, shelf: number, item: string, qty: number): number {
  const slots = w.shelves[shelf], st = w.stands[shelf], most = holds(st)
  if (!takes(st, item)) return qty
  const put = (i: number) => { const n = Math.min(qty, most - (slots[i]?.qty ?? 0)); if (n > 0) { slots[i] = { item, qty: (slots[i]?.qty ?? 0) + n }; qty -= n } }
  const own = (i: number) => slots[i]?.item === item
  slots.forEach((p, i) => { if (st.plan[i]?.item === item && (!p || own(i))) put(i) })
  slots.forEach((_, i) => { if (!st.plan[i] && own(i)) put(i) })
  slots.forEach((p, i) => { if (!st.plan[i] && !p) put(i) })
  return qty
}
/** Fills only the places planned for this, and no further than the plan says. */
export function fillPlan(w: World, shelf: number, item: string, qty: number): number {
  const slots = w.shelves[shelf]
  w.stands[shelf].plan.forEach((plan, i) => {
    const p = slots[i]
    if (plan?.item !== item || (p && p.item !== item)) return
    const n = Math.min(qty, plan.keep - (p?.qty ?? 0))
    if (n > 0) { slots[i] = { item, qty: (p?.qty ?? 0) + n }; qty -= n }
  })
  return qty
}
/** The shelf whose planned place for this is emptiest. `most` is how full it may be, as a share, so that nobody walks for a single loaf. */
export function planShelf(w: World, item: string, most = 1): number {
  let best = -1, least = 1
  w.stands.forEach((st, shelf) => st.plan.forEach((plan, i) => {
    const p = w.shelves[shelf][i]
    if (plan?.item !== item || (p && p.item !== item)) return
    const full = (p?.qty ?? 0) / plan.keep
    if (full < least && full <= most) { best = shelf; least = full }
  }))
  return best
}
/** Whether someone may put this in a place that has no plan. */
export const freeFor = (w: World, shelf: number, item: string) => takes(w.stands[shelf], item) && w.shelves[shelf].some((p, i) => !p && !w.stands[shelf].plan[i])

export type StandCommand =
  | { type: 'refit'; shelf: number; kind: StandKind }
  | { type: 'widen'; shelf: number }
  | { type: 'setPlace'; shelf: number; slot: number; item: string | null; keep?: number }
  | { type: 'planAsIs' | 'clearPlan'; shelf: number }

export function applyStand(s: GameState, c: StandCommand): Result {
  const w = s.world!, st = w.stands[c.shelf], slots = w.shelves[c.shelf]
  if (!st || !slots) return fail('There is no shelf there.')
  switch (c.type) {
    case 'refit': {
      if (!KINDS.includes(c.kind)) return fail('Unknown furniture.')
      if (st.kind === c.kind) return fail('It is already that.')
      const cost = c.kind === 'plain' ? 0 : REFIT_COST, name = STANDS[c.kind].name
      if (cost > s.gold) return fail('Not enough gold.')
      if (cost) post(s, -cost, { kind: 'upgrade', ref: `refit${c.shelf}`, note: `Shelf ${c.shelf + 1} became: ${name}` })
      st.kind = c.kind
      // Whatever no longer fits is back in the storeroom, which is simply all that stands nowhere else.
      slots.forEach((p, i) => { if (p) { if (takes(st, p.item)) p.qty = Math.min(p.qty, holds(st)); else slots[i] = null } })
      st.plan.forEach((p, i) => { if (p) { if (takes(st, p.item)) p.keep = Math.min(p.keep, holds(st)); else st.plan[i] = null } })
      log(s, 'good', `Shelf ${c.shelf + 1} is now: ${name}`, cost ? -cost : undefined)
      return OK
    }
    case 'widen':
      if (slots.length >= WIDE) return fail('This shelf cannot get any bigger.')
      if (WIDEN_COST > s.gold) return fail('Not enough gold.')
      post(s, -WIDEN_COST, { kind: 'upgrade', ref: `widen${c.shelf}`, note: `More places on shelf ${c.shelf + 1}` })
      while (slots.length < WIDE) { slots.push(null); st.plan.push(null) }
      log(s, 'good', `Shelf ${c.shelf + 1} has ${WIDE} places now`, -WIDEN_COST)
      return OK
    case 'setPlace': {
      if (!Number.isInteger(c.slot) || c.slot < 0 || c.slot >= slots.length) return fail('There is no such place on this shelf.')
      if (c.item === null) { st.plan[c.slot] = null; return OK }
      if (!isItem(c.item)) return fail('Unknown item.')
      if (!takes(st, c.item)) return fail(`${STANDS[st.kind].name}: ${STANDS[st.kind].text.toLowerCase()}.`)
      const keep = wholeNumber(c.keep ?? holds(st), 1, holds(st))
      if (keep === null) return fail(`Keep a whole number from 1 to ${holds(st)}.`)
      st.plan[c.slot] = { item: c.item, keep }
      return OK
    }
    case 'planAsIs':
      if (!slots.some(Boolean)) return fail('This shelf is empty.')
      slots.forEach((p, i) => { if (p && st.plan[i]?.item !== p.item) st.plan[i] = { item: p.item, keep: holds(st) } })
      return OK
    case 'clearPlan': st.plan.fill(null); return OK
  }
}

/** Whether the shelves of a save can be trusted. */
export function standsFit(w: World): boolean {
  return Array.isArray(w.stands) && w.stands.length === w.shelves.length && w.stands.every((st, i) => {
    const slots = w.shelves[i]
    return !!st && KINDS.includes(st.kind) && Array.isArray(st.plan) && st.plan.length === slots.length && (slots.length === SLOTS || slots.length === WIDE)
      && slots.every((p: Pile | null) => p === null || (isItem(p?.item) && Number.isInteger(p.qty) && p.qty > 0 && p.qty <= holds(st) && takes(st, p.item)))
      && st.plan.every(p => p === null || (isItem(p?.item) && takes(st, p.item) && Number.isInteger(p.keep) && p.keep > 0 && p.keep <= holds(st)))
  })
}
