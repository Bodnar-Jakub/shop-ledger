import type { BufferGeometry } from 'three'
import { detail, model } from './models'

/** Weapons, armour, craft materials and jewellery, made in tools/gfx/arms.py. Shared shapes: clone one before changing it. */
const IDS = ['dagger', 'short_bow', 'iron_sword', 'spear', 'war_axe', 'mace', 'steel_sword', 'longbow', 'halberd', 'runeblade', 'cap', 'gloves', 'buckler', 'leather_vest', 'chainmail', 'kite_shield', 'boots', 'steel_helm', 'plate', 'wardcloak', 'herbs', 'glass', 'twine', 'oak', 'leather', 'iron', 'coal', 'steel', 'silk', 'moonstone', 'silver_ring', 'jade_mask', 'crown_shard']
export const ARMS: Record<string, () => BufferGeometry> = Object.fromEntries(IDS.map(id => [id, () => model('arms', detail.rough ? `${id}@low` : id)]))
