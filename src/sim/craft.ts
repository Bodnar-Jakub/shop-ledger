import { byId, isItem, ITEMS } from './catalog'
import { FORGE_SPOT, BENCH_SPOT, madeSpot, type Point } from './layout'
import { post } from './ledger'
import { log } from './log'
import { hasWorkshop } from './paths'
import { isStrong } from './goblins'
import { dayOf, nextId } from './state'
import { addStock, release, reserve, space, takeStock } from './stock'
import { relicCraft } from './relics'
import { broke, step } from './trials'
import { fail, type GameState, OK, type Result } from './types'
import { CRATE_SIZE, incoming, inStore, settle } from './world'

export const RECIPES = ITEMS.filter(i => i.recipe)
export const PARTS_COST = 8
/** Whatever is drunk or eaten is made at the bench, everything else at the forge. */
export const atForge = (id: string) => byId(id).category !== 'potions' && byId(id).category !== 'food'
export const craftSpot = (id: string): Point => (atForge(id) ? FORGE_SPOT : BENCH_SPOT)

/** What a master's mark adds to the work of helpers. */
export const MARK = 0.15
/** Extra worth of a hand-made piece. Clumsy timing makes a plain one, never a bad one. */
export const quality = (skill: number) => (skill < 0.4 ? 0 : Math.round(skill * 50) / 100)
export const qualityName = (bonus: number) => (bonus >= 0.45 ? 'Masterwork' : bonus >= 0.3 ? 'Fine' : bonus > 0 ? 'Good' : 'Plain')
export const goodSkill = (x: unknown): x is number => typeof x === 'number' && x >= 0 && x <= 1

/** Why something cannot be made right now, or nothing. */
export function missing(s: GameState, id: string): string {
  if (!hasWorkshop(s)) return 'Open the workshop first.'
  if (!isItem(id) || !byId(id).recipe) return 'There is no recipe for that.'
  for (const [m, n] of Object.entries(byId(id).recipe!)) if (inStore(s, m) < n) return `Needs ${n} ${byId(m).name} in the storeroom. You have ${inStore(s, m)}.`
  return space(s) - incoming(s) < 0 ? 'There is no space left in the shop.' : ''
}

/** Uses up the materials and returns what they cost. */
export function useMaterials(s: GameState, id: string): number {
  return Object.entries(byId(id).recipe!).reduce((a, [m, n]) => {
    const cost = takeStock(s, m, n)
    // Materials can be hand-made too. Once a fine piece is used up, a plain one must not pass for it.
    settle(s, m)
    return a + cost
  }, 0)
}
export function make(s: GameState, id: string, bonus: number): void {
  made(s, id, useMaterials(s, id), bonus)
}
/** Sets one finished piece down by the workshop. */
export function made(s: GameState, id: string, cost: number, bonus: number): void {
  const w = s.world!
  addStock(s, id, 1, cost)
  if (bonus) (w.fine[id] ??= []).push(bonus)
  const spots = [0, 1, 2, 3, 4, 5].map(madeSpot)
  const here = w.crates.find(c => c.item === id && c.qty < CRATE_SIZE && spots.some(([x, z]) => c.x === x && c.z === z))
  if (here) here.qty++
  else {
    const [x, z] = spots.find(([a, b]) => !w.crates.some(c => c.x === a && c.z === b)) ?? spots[5]
    w.crates.push({ id: nextId(s, 'b'), item: id, qty: 1, x, z })
  }
  s.crafted++
}

/** Sets materials aside, so nobody uses them up while the player works. */
export function beginCraft(s: GameState, id: string): Result {
  if (s.world!.making) return fail('You are already making something.')
  const why = missing(s, id)
  if (why) return fail(why)
  for (const [m, n] of Object.entries(byId(id).recipe!)) reserve(s, m, n)
  s.world!.making = id
  return OK
}
export function giveUp(s: GameState): Result {
  const id = s.world!.making
  if (id) for (const [m, n] of Object.entries(byId(id).recipe!)) release(s, m, n)
  s.world!.making = null
  return OK
}

export function craftByHand(s: GameState, id: string, skill: number): Result {
  if (!goodSkill(skill)) return fail('That did not work.')
  if (s.world!.making === id) giveUp(s)
  const why = missing(s, id)
  if (why) return fail(why)
  const plain = quality(skill), bonus = plain && s.upgrades.includes('mark') ? Math.round((plain + 0.1) * 100) / 100 : plain
  if (qualityName(plain) === 'Masterwork') step(s, 'steady', 10)
  else broke(s, 'steady', `${byId(id).name} came out ${qualityName(plain).toLowerCase()}`)
  make(s, id, bonus)
  relicCraft(s, true)
  log(s, 'good', `You made ${byId(id).name}: ${qualityName(bonus)}${bonus ? `, worth ${Math.round(bonus * 100)}% more` : ''}`)
  return OK
}

export function mendByHand(s: GameState, id: string, skill: number): Result {
  const h = s.world!.helpers.find(x => x.id === id)
  if (!h || h.kind !== 'golem') return fail('There is nothing to mend there.')
  if (h.wear < 1 && (isStrong(s, h) || h.body === 'guardian')) return fail(`${h.name} is in perfect shape.`)
  if (!goodSkill(skill)) return fail('That did not work.')
  if (s.gold < PARTS_COST) return fail(`Parts cost ${PARTS_COST} gold.`)
  post(s, -PARTS_COST, { kind: 'repair', ref: h.id, note: `Parts for ${h.name}` })
  h.spent += PARTS_COST
  h.wear = Math.max(0, Math.round(h.wear * (0.4 - 0.4 * skill)))
  h.strong = Math.max(h.strong ?? 0, dayOf(s.tick))
  log(s, 'good', `You mended ${h.name}${h.body === 'guardian' ? '' : '. It is strong until the day turns'}`, -PARTS_COST)
  return OK
}
