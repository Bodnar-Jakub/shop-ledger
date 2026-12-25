import type { Meals } from './goblins'
import type { Category } from './catalog'
import { type Cellar, newCellar } from './cellar'
import type { Helper, Job } from './helpers'
import type { Point } from './layout'
import type { Regular } from './folk'
import { newTown, type Town } from './news'
import { type Night, newNight } from './night'
import { newRival, type Rival } from './rival'
import type { Stand } from './stands'
import { newRelics, type Relics } from './relics'
import { type Stars, newStars } from './stars'
import { available } from './stock'
import { newTrials, type Trials } from './trials'
import type { GameState } from './types'

export const CRATE_SIZE = 10

export interface Pile { item: string; qty: number }
export interface Crate extends Pile { id: string; x: number; z: number }
export interface Customer {
  id: string
  name: string
  look: number
  want: Category
  state: 'arriving' | 'browsing' | 'toQueue' | 'queue' | 'leaving'
  /** The walk in progress. The 3D view works out where they are from it. */
  path: Point[]
  t0: number
  t1: number
  /** When browsing ends or patience runs out. */
  until: number
  shelf: number
  tried: number[]
  place: number
  item: string | null
  qty: number
  /** The price on the tag when they picked it up. */
  unit: number
  /** Extra worth of each fine piece they carry, as a share. */
  fine: number[]
  haggles: boolean
  haggle: string | null
  /** When they would have left the queue without a guardian at the door. */
  gone?: number
  mood: 'none' | 'happy' | 'cross'
  /** The last thing they said out loud, and when. */
  said?: string
  saidAt?: number
}
export interface World {
  shelves: (Pile | null)[][]
  /** The furniture and the plan of each shelf, in the same order. */
  stands: Stand[]
  crates: Crate[]
  deliveries: (Pile & { at: number; unit: number })[]
  hands: Pile | null
  /** Another crate under the first, once you have good boots. It comes to hand when the first is gone. */
  second: Pile | null
  /** The most units you can carry at once. */
  carry: number
  /** Extra custom from signs, as a share. */
  fame: number
  suppliers: number
  boots: number
  customers: Customer[]
  helpers: Helper[]
  candidates: Helper[]
  /** How many goblins there are beds for. Golems stand on plinths of their own. */
  slots: number
  /** Helpers craft until this many are in stock. */
  crafts: Record<string, number>
  /** Goods helpers keep off the shelves. */
  hidden: Record<string, boolean>
  /** Extra worth of each fine piece in stock. */
  fine: Record<string, number[]>
  /** What an overseer has helpers do first. */
  priorities: Job[]
  leaveHaggles: boolean
  /** What goblins get for supper, and whether they take turns having a day off. */
  meals: Meals
  turns: boolean
  /** Whether a cousin has come to share a bed. It happens once. */
  cousin: boolean
  /** What the player is making. Its materials are set aside. */
  making: string | null
  cellar: Cellar
  /** Blessings and curses, and when they wear off. */
  effects: { id: string; until: number }[]
  /** Whether the runner fills orders, and the least chance at which champions go by themselves. Zero is never. */
  autoOrders: boolean
  autoSend: number
  /** Achievements, and the tick each was earned at. */
  feats: Record<string, number>
  /** How far the tricky ones have come, and what their stars bought. */
  trials: Trials
  stars: Stars
  relics: Relics
  /** Town news now, soon and before. */
  town: Town
  /** Everyone who has been in, by name. */
  folk: Record<string, Regular>
  /** The shop down the street, and the market stalls. */
  rival: Rival
  /** What the town crier shouts about. */
  cry: Category | null
  /** The market every seventh evening. */
  night: Night
  /** Which floor plan places in this save refer to. Missing before the shop grew. */
  plan: number
}
export const NEW_WORLD = (seed: number, day = 1): Omit<World, 'shelves' | 'crates' | 'deliveries' | 'hands' | 'carry' | 'fame' | 'suppliers' | 'boots' | 'customers'> =>
  ({ relics: newRelics(seed), helpers: [], candidates: [], slots: 0, crafts: {}, second: null, cry: null, hidden: { coal: true }, fine: {}, priorities: ['counter', 'carry', 'repair', 'craft'], leaveHaggles: true, meals: 'plain', turns: false, cousin: false, making: null, cellar: newCellar(seed, day), effects: [], autoOrders: true, autoSend: 0, feats: {}, trials: newTrials(), stars: newStars(), town: newTown(), folk: {}, rival: newRival(day), night: newNight(), stands: [], plan: 2 })

/** Units out of the storeroom but not in a customer's arms. Those are reserved. */
/** Written as plain loops, because helpers ask this many times a tick. */
function placed(w: World, id: string): number {
  let n = 0
  for (const p of w.crates) if (p.item === id) n += p.qty
  if (w.hands?.item === id) n += w.hands.qty
  if (w.second?.item === id) n += w.second.qty
  for (const h of w.helpers) { if (h.hands?.item === id) n += h.hands.qty; if (h.more) for (const p of h.more) if (p.item === id) n += p.qty }
  return n + shelved(w, id)
}
function shelved(w: World, id: string): number {
  let n = 0
  for (const shelf of w.shelves) for (const p of shelf) if (p?.item === id) n += p.qty
  return n
}
export const inStore = (s: GameState, id: string) => available(s, id) - placed(s.world!, id)
export const onShelves = (s: GameState, id: string) => shelved(s.world!, id)
export const incoming = (s: GameState) => s.world!.deliveries.reduce((a, d) => a + d.qty, 0)

/** After goods spoil or join a deal, takes missing units off the shelves first, then crates, then helpers' hands, then yours. */
export function settle(s: GameState, id: string): void {
  const w = s.world!
  let short = -inStore(s, id)
  if (w.fine[id]?.length > available(s, id)) w.fine[id].length = Math.max(0, available(s, id))
  if (short <= 0) return
  const take = (p: Pile | null) => {
    if (p?.item !== id || short <= 0) return
    const n = Math.min(p.qty, short)
    p.qty -= n
    short -= n
  }
  w.shelves.flat().forEach(take)
  w.crates.forEach(take)
  for (const h of w.helpers) [h.hands, ...(h.more ?? [])].forEach(take)
  take(w.hands)
  take(w.second)
  tidy(w)
}
export function tidy(w: World): void {
  for (const shelf of w.shelves) shelf.forEach((p, i) => { if (p && p.qty <= 0) shelf[i] = null })
  w.crates = w.crates.filter(c => c.qty > 0)
  if (w.second && w.second.qty <= 0) w.second = null
  if (w.hands && w.hands.qty <= 0) w.hands = null
  if (!w.hands) { w.hands = w.second; w.second = null }
  for (const h of w.helpers) {
    if (h.hands && h.hands.qty <= 0) h.hands = null
    if (!h.more) continue
    h.more = h.more.filter(p => p.qty > 0)
    h.hands ??= h.more.shift() ?? null
    if (!h.more.length) delete h.more
  }
}
