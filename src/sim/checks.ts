import { byId, CATEGORIES, isItem } from './catalog'
import { EFFECTS, OUTCOMES } from './cellar'
import { SLOTS } from './champion'
import { CHAINS } from './missions'
import type { GameState } from './types'

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const text = (x: unknown) => typeof x === 'string'
const isMap = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null && !Array.isArray(x)
const all = (x: unknown, ok: (v: any) => boolean) => Array.isArray(x) && x.every(ok)
const thing = (x: unknown) => text(x) && isItem(x as string)
const count = (x: unknown) => num(x) && x > 0 && Number.isInteger(x)

const recordFits = (r: any) => isMap(r) && [r.fed, r.spent, r.back].every(num) && isMap(r.seen) && Object.entries(r.seen).every(([k, v]) => OUTCOMES.includes(k as never) && num(v))
const feedingFits = (f: any) => isMap(f) && thing(f.fed) && OUTCOMES.includes(f.outcome) && [f.tick, f.gold, f.qty, f.value].every(num) && (f.item === null || thing(f.item)) && (f.effect === null || Object.hasOwn(EFFECTS, String(f.effect)))
/** Whether the cellar and the settings beside it can be trusted. */
export function cellarFits(w: any): boolean {
  const c = w.cellar
  return isMap(c) && [c.rng, c.eaten, c.sulk].every(num) && CATEGORIES.includes(c.craving) && isMap(c.record) && Object.entries(c.record).every(([k, v]) => CATEGORIES.includes(k as never) && recordFits(v))
    && all(c.history, feedingFits) && (c.auto === null || thing(c.auto)) && all(w.effects, e => isMap(e) && Object.hasOwn(EFFECTS, String(e.id)) && num(e.until)) && typeof w.autoOrders === 'boolean' && num(w.autoSend)
}

/** Checked before older saves move to the 3D shop's own debt. */
export function campaignFits(c: any): boolean {
  return isMap(c) && num(c.debtLeft) && c.debtLeft >= 0 && Number.isInteger(c.milestone) && c.milestone >= 0 && c.milestone <= 5 && num(c.warningDays) && ['campaign', 'endless', 'bankrupt'].includes(c.mode)
    && (c.goals === undefined || (all(c.goals, g => count(g)) && c.goals.length === 5))
}
const hasStep = (chain: unknown, step: unknown) => { const c = CHAINS.find(x => x.id === chain); return !!c && text(step) && Object.hasOwn(c.steps, step as string) }
/** The step belongs to the first story that is not finished. */
const storyFits = (s: GameState) => isMap(s.chain) && num(s.chain.startsAt) && all(s.chain.finished, text) && (() => { const c = CHAINS.find(x => !s.chain.finished.includes(x.id)); return c ? hasStep(c.id, s.chain.step) : text(s.chain.step) })()
const optionFits = (o: any) => isMap(o) && text(o.label) && num(o.risk) && num(o.reward) && (o.items === undefined || all(o.items, thing))
const missionFits = (m: any) => isMap(m) && [m.id, m.name, m.text].every(text) && [m.difficulty, m.days, m.cost, m.reward, m.endsAt].every(num)
  && (m.options === undefined || all(m.options, optionFits)) && (m.chain === undefined || (hasStep(m.chain, m.step) && all(m.options, o => o.next === undefined || hasStep(m.chain, o.next)))) && (m.chosen === undefined || (m.options && !!m.options[m.chosen]))
const championFits = (c: any) => isMap(c) && [c.id, c.name].every(text) && [c.level, c.wins, c.until].every(num) && ['ready', 'away', 'injured'].includes(c.status) && (c.moved === undefined || num(c.moved))
  && all(c.gear, g => thing(g) && !!SLOTS[byId(g).category]) && all(c.gearCost, num) && c.gear.length === c.gearCost.length && (c.fine === undefined || all(c.fine, f => isMap(f) && thing(f.item) && num(f.bonus))) && (c.status === 'away' ? missionFits(c.mission) : c.mission === undefined)
const DEALS: Record<string, (d: any) => boolean> = {
  lot: d => all(d.contents, l => isMap(l) && thing(l.item) && count(l.qty) && typeof l.known === 'boolean') && [d.guide, d.rival, d.tries].every(num),
  order: d => thing(d.item) && count(d.qty) && num(d.reward) && text(d.customer),
  swing: d => thing(d.item) && count(d.max) && num(d.price) && (d.mode === 'buy' || d.mode === 'sell'),
  appraise: d => thing(d.item) && thing(d.real) && num(d.price) && num(d.fee) && typeof d.revealed === 'boolean',
}
const dealFits = (o: any) => isMap(o) && [o.id, o.title].every(text) && [o.low, o.high, o.endsAt, o.pool].every(num) && isMap(o.data) && o.kind === o.data.kind && Object.hasOwn(DEALS, String(o.kind)) && DEALS[String(o.kind)](o.data)
export const adventuresFit = (s: GameState) => all(s.champions, championFits) && all(s.missions, missionFits) && all(s.opportunities, dealFits) && all(s.missionReports, r => isMap(r) && [r.champion, r.mission, r.text].every(text) && [r.tick, r.chance, r.cost, r.value].every(num))
  && storyFits(s)
