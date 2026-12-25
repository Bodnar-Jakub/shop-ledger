import { newStand, standsFit } from './stands'
import { CATEGORIES, isItem } from './catalog'
import { setGoals } from './campaign'
import { FIRST_GOALS, roomy } from './shop'
import { newGame } from './engine'
import type { GameState } from './types'
import { NEW_WORLD, type World } from './world'
import { adventuresFit, campaignFits, cellarFits } from './checks'
import { COOP, FIRESIDE, HATCH, HATCH_SIDE } from './layout'
import { spread } from './paths'
import { dayOf } from './state'
import { award, featsFit, learnPast, starsKnown, tidyFeats } from './feats'
import { helpersFit, refreshGoblins, rework } from './helpers'
import { ensoul } from './goblins'
import { adopt, townFits } from './news'
import { relicsFit } from './relics'
import { starsFit } from './stars'
import { trialsFit } from './trials'
import { folkFit } from './folk'
import { rivalFits } from './rival'
import { nightFits } from './night'

export const SAVE_VERSION = 1
/** Saves of the 3D shop. */
export const SHOP_VERSION = 2
export const serialize = (s: GameState): string => JSON.stringify(s)

const kindOf = (x: unknown) => (Array.isArray(x) ? 'array' : x === null ? 'null' : typeof x)

type Loaded = { ok: true; state: GameState } | { ok: false; error: string }
export function deserialize(text: string): Loaded {
  try { return check(text) } catch { return { ok: false, error: 'This save is damaged and cannot be read.' } }
}
/** Checks a save against the shape of a fresh game before trusting it. */
function check(text: string): Loaded {
  let data: unknown
  try { data = JSON.parse(text) } catch { return { ok: false, error: 'This save is damaged and cannot be read.' } }
  if (kindOf(data) !== 'object') return { ok: false, error: 'This save is damaged and cannot be read.' }
  const d = data as Record<string, unknown>
  const solo = d.version === SHOP_VERSION
  if (d.version !== SAVE_VERSION && !solo) return { ok: false, error: 'This save was made by a different version of the game.' }
  for (const [key, value] of Object.entries(newGame(0))) {
    if (kindOf(d[key]) !== kindOf(value)) return { ok: false, error: `This save is damaged (${key}).` }
  }
  const w = d.world as World | undefined
  if (solo && !(kindOf(w) === 'object' && [w!.shelves, w!.crates, w!.deliveries, w!.customers].every(Array.isArray))) return { ok: false, error: 'This save is damaged (world).' }
  const state = data as GameState
  if (w) {
    // Saves from before helpers existed gain empty ones.
    if (!w.shelves.every(Array.isArray) || !w.crates.every(c => isItem(c.item) && [c.qty, c.x, c.z].every(Number.isFinite))) return { ok: false, error: 'This save is damaged (goods).' }
    if (w.stands === undefined) w.stands = w.shelves.map(x => newStand(x.length))
    if (!standsFit(w)) return { ok: false, error: 'This save is damaged (shelves).' }
    const early = w.helpers === undefined, unmarked = w.trials === undefined, untold = w.town === undefined, cramped = w.plan === undefined
    Object.assign(w, { ...NEW_WORLD(state.seed, dayOf(state.tick)), ...w })
    for (const c of w.customers) c.fine ??= []
    ensoul(state)
    rework(w)
    if (!helpersFit(w) || !w.customers.every(c => Array.isArray(c.fine))) return { ok: false, error: 'This save is damaged (helpers).' }
    if (!featsFit(w.feats)) return { ok: false, error: 'This save is damaged (achievements).' }
    if (!trialsFit(w.trials) || !starsFit(w.stars) || !starsKnown(w.stars)) return { ok: false, error: 'This save is damaged (stars).' }
    if (!relicsFit(w.relics)) return { ok: false, error: 'This save is damaged (relics).' }
    if (!townFits(w.town) || !folkFit(w.folk)) return { ok: false, error: 'This save is damaged (town).' }
    if (!rivalFits(w.rival)) return { ok: false, error: 'This save is damaged (rival shop).' }
    if (!nightFits(w.night)) return { ok: false, error: 'This save is damaged (night market).' }
    if (![w.hands, w.second].every(p => p === null || (isItem(p?.item) && Number.isInteger(p.qty) && p.qty > 0)) || (w.cry !== null && !CATEGORIES.includes(w.cry))) return { ok: false, error: 'This save is damaged (goods).' }
    for (const h of state.haggles) if (h.talk && !(Array.isArray(h.talk) && h.talk.every(t => typeof t?.text === 'string'))) delete h.talk
    if (untold) adopt(state)
    if (!cellarFits(w)) return { ok: false, error: 'This save is damaged (cellar).' }
    if (!adventuresFit(state)) return { ok: false, error: 'This save is damaged (champion or deals).' }
    if (!campaignFits(state.campaign)) return { ok: false, error: 'This save is damaged (campaign).' }
    if (!state.campaign.goals) setGoals(state, FIRST_GOALS)
    const [hx, hz] = HATCH_SIDE[0]
    for (const c of w.crates) if (c.x > HATCH.x0 - 0.2 && c.x < HATCH.x1 + 0.2 && c.z > HATCH.z0 - 0.2 && c.z < HATCH.z1 + 0.2) { c.x = hx; c.z = hz }
    // Goods left where the fireside and the hen house now stand are put down beside them.
    for (const c of w.crates) { if (c.x > FIRESIDE.x0 - 0.2 && c.x < FIRESIDE.x1 + 0.2 && c.z > FIRESIDE.z0 - 0.2) c.z = FIRESIDE.z0 - 0.4; if (c.x > COOP.x0 - 0.2 && c.x < COOP.x1 + 0.2 && c.z > COOP.z0 - 0.2 && c.z < COOP.z1 + 0.2) c.x = COOP.x1 + 0.4 }
    if (state.world) roomy(state)
    if (cramped) spread(state)
    if (early) refreshGoblins(state)
    // An older shop is given what it had already done, without a word for each.
    tidyFeats(state)
    if (unmarked) { learnPast(state); award(state, true) }
  }
  return { ok: true, state }
}
