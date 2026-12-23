import type { Category } from './catalog'
import { between, pick, rand } from './rng'
import { DAY, nextId } from './state'
import type { GameState } from './types'

export interface MarketEvent { id: string; text: string; category: Category; multiplier: number; endsAt: number }

const EVENTS: [Category, number, string][] = [
  ['weapons', 1.45, 'Bandits on the north road. Weapons are in demand.'],
  ['weapons', 0.7, 'A militia sold off its armory. Weapons are cheap.'],
  ['armor', 1.4, 'The garrison is recruiting. Armor is in demand.'],
  ['armor', 0.72, 'Smiths overproduced this month. Armor is cheap.'],
  ['potions', 1.5, 'Marsh fever is spreading. Potions are in demand.'],
  ['potions', 0.7, 'The alchemists guild opened its stores. Potions are cheap.'],
  ['food', 1.45, 'A poor harvest upriver. Food is in demand.'],
  ['food', 0.7, 'The harvest came in heavy. Food is cheap.'],
  ['materials', 1.4, 'The bridge is out. Materials are scarce.'],
  ['materials', 0.7, 'A trade convoy arrived. Materials are cheap.'],
  ['curios', 1.5, 'A collector is in town. Curios are in demand.'],
  ['curios', 0.7, 'A noble estate was auctioned. Curios are cheap.'],
]

export function eventsDaily(s: GameState): void {
  s.events = s.events.filter(e => e.endsAt > s.tick)
  if (s.events.length >= 2 || rand(s) > 0.3) return
  const [category, multiplier, text] = pick(s, EVENTS)
  if (s.events.some(e => e.category === category)) return
  s.events.push({ id: nextId(s, 'e'), text, category, multiplier, endsAt: s.tick + Math.round(between(s, 2, 5) * DAY) })
}
