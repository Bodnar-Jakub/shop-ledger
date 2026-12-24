export const CATEGORIES = ['weapons', 'armor', 'potions', 'food', 'materials', 'curios'] as const
export type Category = (typeof CATEGORIES)[number]
export interface Item {
  id: string
  name: string
  category: Category
  basePrice: number
  /** Days before it spoils. */
  shelfLife?: number
  gear?: { power: number }
  recipe?: Record<string, number>
}

type Extra = Pick<Item, 'shelfLife' | 'gear' | 'recipe'>
const row = (category: Category) => (id: string, name: string, basePrice: number, extra: Extra = {}): Item =>
  ({ id, name, category, basePrice, ...extra })
const w = row('weapons'), a = row('armor'), p = row('potions'), f = row('food'), m = row('materials'), c = row('curios')
const gear = (power: number, recipe?: Record<string, number>): Extra => (recipe ? { gear: { power }, recipe } : { gear: { power } })

export const ITEMS: Item[] = [
  w('dagger', 'Dagger', 28, gear(3, { iron: 1, leather: 1 })),
  w('short_bow', 'Short bow', 45, gear(5, { oak: 2, twine: 2 })),
  w('iron_sword', 'Iron sword', 62, gear(7, { iron: 3, leather: 1 })),
  w('spear', 'Spear', 52, gear(6, { iron: 1, oak: 2, twine: 1 })),
  w('war_axe', 'War axe', 88, gear(9, { iron: 4, oak: 2 })),
  w('mace', 'Mace', 78, gear(8, { iron: 4, oak: 1 })),
  w('steel_sword', 'Steel sword', 125, gear(12, { steel: 3, leather: 1 })),
  w('longbow', 'Longbow', 110, gear(11, { oak: 3, silk: 1 })),
  w('halberd', 'Halberd', 165, gear(14, { steel: 4, oak: 2 })),
  w('runeblade', 'Runeblade', 340, gear(22, { steel: 4, moonstone: 2 })),

  a('cap', 'Leather cap', 24, gear(2, { leather: 1, twine: 2 })),
  a('gloves', 'Work gloves', 20, gear(2, { leather: 1, twine: 1 })),
  a('buckler', 'Buckler', 48, gear(5, { oak: 2, iron: 1 })),
  a('leather_vest', 'Leather vest', 66, gear(6, { leather: 4, twine: 1 })),
  a('chainmail', 'Chainmail', 135, gear(12, { iron: 8 })),
  a('kite_shield', 'Kite shield', 98, gear(9, { steel: 2, oak: 2 })),
  a('boots', 'Marching boots', 42, gear(4, { leather: 2, twine: 1 })),
  a('steel_helm', 'Steel helm', 115, gear(10, { steel: 3 })),
  a('plate', 'Plate armor', 290, gear(19, { steel: 7, leather: 2 })),
  a('wardcloak', 'Wardcloak', 310, gear(20, { silk: 3, moonstone: 1 })),

  p('salve', 'Healing salve', 16, { recipe: { herbs: 2 } }),
  p('antidote', 'Antidote', 24, { recipe: { herbs: 2, glass: 1 } }),
  p('tonic', 'Vigor tonic', 30, { recipe: { herbs: 1, apples: 2, glass: 1 } }),
  p('healing', 'Healing potion', 38, { recipe: { herbs: 3, glass: 1 } }),
  p('night_eye', 'Night-eye drops', 44, { recipe: { herbs: 3, glass: 2 } }),
  p('fire_oil', 'Fire oil', 52, { recipe: { coal: 4, glass: 1 } }),
  p('swiftness', 'Swiftness potion', 70, { recipe: { herbs: 4, honey: 1, glass: 1 } }),
  p('iron_skin', 'Ironskin potion', 84, { recipe: { iron: 3, herbs: 3, glass: 1 } }),
  p('elixir', 'Greater elixir', 150, { recipe: { herbs: 4, glass: 1, moonstone: 1 } }),
  p('phoenix', 'Phoenix draught', 260, { recipe: { moonstone: 2, herbs: 4, coal: 2, glass: 1 } }),

  f('bread', 'Bread', 6, { shelfLife: 3 }),
  f('apples', 'Apples', 5, { shelfLife: 6 }),
  f('cheese', 'Cheese wheel', 14, { shelfLife: 14 }),
  f('smoked_fish', 'Smoked fish', 12, { shelfLife: 9 }),
  f('salted_beef', 'Salted beef', 18, { shelfLife: 20 }),
  f('honey', 'Honey', 20),
  f('ale', 'Ale cask', 26, { shelfLife: 25, recipe: { bread: 1, herbs: 1, oak: 1 } }),
  f('trail_rations', 'Trail rations', 15, { shelfLife: 30, recipe: { bread: 1, apples: 1 } }),
  f('spiced_wine', 'Spiced wine', 34, { recipe: { apples: 3, herbs: 2 } }),
  f('feast_basket', 'Feast basket', 60, { shelfLife: 5, recipe: { bread: 1, apples: 1, cheese: 1, salted_beef: 1 } }),

  m('herbs', 'Herbs', 5, { shelfLife: 15 }),
  m('glass', 'Glass vials', 6),
  m('twine', 'Twine', 4),
  m('oak', 'Oak planks', 9),
  m('leather', 'Leather', 11),
  m('iron', 'Iron ingots', 12),
  m('coal', 'Coal', 7),
  m('steel', 'Steel ingots', 26, { recipe: { iron: 1, coal: 1 } }),
  m('silk', 'Silk bolts', 48),
  m('moonstone', 'Moonstone', 72),

  c('lucky_coin', 'Lucky coin', 18, { recipe: { iron: 1 } }),
  c('old_map', 'Old map', 40),
  c('music_box', 'Music box', 65, { recipe: { oak: 2, iron: 2, twine: 1 } }),
  c('silver_ring', 'Silver ring', 80),
  c('carved_idol', 'Carved idol', 105, { recipe: { oak: 1, moonstone: 1 } }),
  c('spyglass', 'Spyglass', 120, { recipe: { steel: 2, glass: 4, leather: 1 } }),
  c('star_chart', 'Star chart', 160, { recipe: { silk: 1, moonstone: 1 } }),
  c('jade_mask', 'Jade mask', 220),
  c('dragon_scale', 'Dragon scale', 380),
  c('crown_shard', 'Crown shard', 520),
]

const index = new Map(ITEMS.map(i => [i.id, i]))
export const byId = (id: string): Item => index.get(id)!
export const isItem = (id: unknown): id is string => typeof id === 'string' && index.has(id)
