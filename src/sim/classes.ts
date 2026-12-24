import { byId, type Category } from './catalog'
import { FIRST_FOLK, FOLK, hash } from './folk'
import type { GameState } from './types'

export const CLASSES = ['townsfolk', 'fighter', 'ranger', 'mage', 'artisan', 'noble', 'rogue'] as const
export type ClassId = (typeof CLASSES)[number]
interface Trade {
  name: string
  /** For more than one of them. */
  many: string
  text: string
  /** How many of the townspeople, newcomers included. Always even: half are among the first forty. */
  people: number
  /** What they come in for. Over the whole town this adds up to the usual demand, so no class changes how busy a kind of goods is. */
  wants: Record<Category, number>
  /** Goods they pick far more often than others of the same kind. */
  likes: string[]
}
const wants = (weapons: number, armor: number, potions: number, food: number, materials: number, curios: number) => ({ weapons, armor, potions, food, materials, curios })

export const TRADES: Record<ClassId, Trade> = {
  townsfolk: { name: 'Townsfolk', many: 'Townsfolk', text: 'Come for the table and the house.', people: 24, wants: wants(0.04, 0.07, 0.21, 0.46, 0.16, 0.06), likes: ['bread', 'cheese', 'apples', 'salve', 'twine', 'ale', 'boots', 'lucky_coin'] },
  fighter: { name: 'Fighter', many: 'Fighters', text: 'Live by steel, and wear a lot of it.', people: 14, wants: wants(0.36, 0.32, 0.18, 0.12, 0.02, 0), likes: ['iron_sword', 'war_axe', 'mace', 'spear', 'buckler', 'kite_shield', 'healing', 'iron_skin', 'salted_beef'] },
  ranger: { name: 'Ranger', many: 'Rangers', text: 'Out for weeks, and pack light.', people: 10, wants: wants(0.26, 0.16, 0.14, 0.26, 0.12, 0.06), likes: ['short_bow', 'spear', 'leather_vest', 'boots', 'antidote', 'night_eye', 'trail_rations', 'smoked_fish', 'leather', 'old_map'] },
  mage: { name: 'Mage', many: 'Mages', text: 'Read by moonlight and drink strange things.', people: 10, wants: wants(0.02, 0.05, 0.38, 0.12, 0.22, 0.21), likes: ['dagger', 'gloves', 'tonic', 'fire_oil', 'swiftness', 'honey', 'glass', 'herbs', 'moonstone', 'carved_idol'] },
  artisan: { name: 'Artisan', many: 'Artisans', text: 'Buy what they need to make something else.', people: 10, wants: wants(0.06, 0.1, 0.1, 0.3, 0.42, 0.02), likes: ['iron', 'steel', 'oak', 'leather', 'glass', 'coal', 'gloves', 'cap', 'cheese', 'ale', 'tonic'] },
  noble: { name: 'Noble', many: 'Nobles', text: 'Want what the neighbours cannot have.', people: 6, wants: wants(0.08, 0.1, 0.18, 0.22, 0.06, 0.36), likes: ['silk', 'spiced_wine', 'feast_basket', 'honey', 'silver_ring', 'music_box', 'swiftness', 'leather_vest'] },
  rogue: { name: 'Rogue', many: 'Rogues', text: 'Pay in many small coins. Best not to ask.', people: 6, wants: wants(0.28, 0.16, 0.2, 0.08, 0.04, 0.24), likes: ['dagger', 'short_bow', 'gloves', 'leather_vest', 'night_eye', 'fire_oil', 'lucky_coin', 'silver_ring', 'old_map'] },
}

/** Higher goods only some can use. Nobody else buys them over the counter. Everything not listed is for everyone. */
export const ONLY: Record<string, ClassId[]> = {
  longbow: ['ranger'], steel_sword: ['fighter'], halberd: ['fighter'], runeblade: ['fighter'],
  steel_helm: ['fighter'], chainmail: ['fighter'], plate: ['fighter'], wardcloak: ['mage'],
  elixir: ['mage'], phoenix: ['mage', 'noble'],
  spyglass: ['ranger', 'rogue'], star_chart: ['mage'], jade_mask: ['noble'], dragon_scale: ['mage'], crown_shard: ['noble'],
}
/** How much more often they pick a favourite, and something made for them. */
const LIKED = 3, MADE_FOR = 16

export const suits = (who: ClassId, item: string) => !ONLY[item] || ONLY[item].includes(who)
export const keenness = (who: ClassId, item: string) => (ONLY[item] ? MADE_FOR : TRADES[who].likes.includes(item) ? LIKED : 1)
/** They pay a little more for something made for them, which few shops have. */
export const zeal = (item: string) => (ONLY[item] ? 1.08 : 1)
/** "Fighter only", or nothing. */
export const onlyFor = (item: string) => (ONLY[item] ? `${ONLY[item].map(c => TRADES[c].name).join(' or ')} only` : '')
export const madeFor = (who: ClassId) => Object.keys(ONLY).filter(i => ONLY[i].includes(who)).sort((a, b) => byId(a).basePrice - byId(b).basePrice)

/** Every game deals the same number of each class, to different people. */
const dealt = new Map<number, Map<string, ClassId>>()
export function classOf(s: Pick<GameState, 'seed'>, name: string): ClassId {
  let town = dealt.get(s.seed)
  if (!town) {
    // Newcomers are dealt on their own, so the first forty keep the class they had.
    const roles = CLASSES.flatMap(c => Array<ClassId>(TRADES[c].people / 2).fill(c)), by = (n: string) => hash(`${s.seed} ${n} class`)
    const order = [FOLK.slice(0, FIRST_FOLK), FOLK.slice(FIRST_FOLK)].flatMap(half => half.sort((a, b) => by(a) - by(b)))
    dealt.set(s.seed, (town = new Map(order.map((n, i) => [n, roles[i % FIRST_FOLK]]))))
  }
  return town.get(name) ?? 'townsfolk'
}
