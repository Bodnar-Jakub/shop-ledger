import type { BufferGeometry } from 'three'
import { detail, model } from './models'

/** Goods made in Blender by tools/gfx/wares.py: potions, food, herbs, vials and most curios. Glass comes apart, in `userData.glass`. */
const MADE = ['salve', 'antidote', 'tonic', 'healing', 'night_eye', 'fire_oil', 'swiftness', 'iron_skin', 'elixir', 'phoenix', 'bread', 'apples', 'cheese', 'smoked_fish', 'salted_beef', 'honey', 'ale', 'trail_rations', 'spiced_wine', 'feast_basket', 'herbs', 'glass', 'lucky_coin', 'old_map', 'music_box', 'carved_idol', 'spyglass', 'star_chart', 'dragon_scale']
export const WARES: Record<string, () => BufferGeometry> = Object.fromEntries(MADE.map(id => [id, () => model('wares', detail.rough ? `${id}@low` : id)]))
