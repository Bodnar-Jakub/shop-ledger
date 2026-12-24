import { log } from './log'
import { fail, type GameState, OK, type Result } from './types'

/** What a paid debt milestone offers: one of two, for good. */
export interface Choice { id: string; name: string; text: string }
export const CHOICES: { title: string; pair: [Choice, Choice] }[] = [
  { title: 'How you trade', pair: [
    { id: 'bulk', name: 'Bulk contracts', text: 'Orders of 5 or more of one item cost 12% less' },
    { id: 'collector', name: "A collector's name", text: 'A fifth fewer customers come, but they pay 12% more' }] },
  { title: 'Who works for you', pair: [
    { id: 'cousins', name: 'Goblin cousins', text: 'Room for 2 more helpers, and goblins ask a third less' },
    { id: 'embers', name: 'Everburning coal', text: 'Golems need no coal, wear down half as fast and work as quickly as goblins. Room for 1 more helper' }] },
  { title: 'What you sell', pair: [
    { id: 'mark', name: "A master's mark", text: 'What helpers make is worth 15% more. What you make well is worth 10% more on top' },
    { id: 'partner', name: 'Caravan partner', text: 'Every morning another kind of goods costs 20% less to order' }] },
  { title: 'Beyond the shop', pair: [
    { id: 'renown', name: "Adventurers' friend", text: 'Champions succeed more often' },
    { id: 'lanterns', name: 'Keeper of the lanterns', text: 'Bring 15 more goods to the night market, where strangers carry 30% more gold' }] },
  { title: 'What they say of you', pair: [
    { id: 'realm', name: 'Talk of the realm', text: '50% more customers' },
    { id: 'royal', name: 'Royal warrant', text: 'Customers pay 15% more' }] },
]
export type ChoiceCommand = { type: 'choose'; id: string }

const chosen = (s: GameState, i: number) => CHOICES[i].pair.find(c => s.upgrades.includes(c.id))
/** Every pair opened so far, with what was picked. */
export const madeChoices = (s: GameState) => CHOICES.map((c, i) => ({ ...c, milestone: i + 1, picked: chosen(s, i) ?? null, open: s.campaign.milestone > i }))
export const openChoices = (s: GameState) => madeChoices(s).filter(c => c.open && !c.picked)

/** Applies what a choice changes at once. Everything else looks the choice up by name. */
export function gain(s: GameState, id: string): void {
  s.upgrades.push(id)
  if (id === 'cousins') s.world!.slots += 2
  if (id === 'embers') s.world!.slots += 1
}
export function applyChoice(s: GameState, c: ChoiceCommand): Result {
  const i = CHOICES.findIndex(x => x.pair.some(p => p.id === c.id))
  if (i < 0) return fail('Unknown choice.')
  if (s.campaign.milestone <= i) return fail(`Opens at debt milestone ${i + 1}.`)
  if (chosen(s, i)) return fail('You have already chosen.')
  gain(s, c.id)
  log(s, 'good', `You chose: ${CHOICES[i].pair.find(p => p.id === c.id)!.name}`)
  return OK
}
