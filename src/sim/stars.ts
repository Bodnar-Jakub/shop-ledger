import { isItem } from './catalog'
import type { World } from './world'

export const GROUPS = ['Trade', 'Money', 'Shop', 'Down the street', 'Helpers and craft', 'Cellar, champion and deals'] as const
export type Group = (typeof GROUPS)[number]

/** One achievement in each group that goes on for four tiers. It gives a growing buff instead of stars. */
export interface Core { id: string; group: Group; name: string; /** What is counted, after the number. */ counts: string; /** 0 stands for every upgrade there is. */ goals: number[]; by: number[]; text: (x: number) => string }
const pc = (x: number) => `${Math.round(x * 1000) / 10}%`
export const CORES: Core[] = [
  { id: 'trade', group: 'Trade', name: 'A growing trade', counts: 'sales', goals: [100, 1000, 3000, 6000], by: [0.01, 0.02, 0.03, 0.04], text: x => `Customers accept ${pc(x)} more` },
  { id: 'money', group: 'Money', name: 'A day to remember', counts: 'profit in one day', goals: [500, 1500, 3500, 8000], by: [0.01, 0.02, 0.03, 0.04], text: x => `Orders cost ${pc(x)} less` },
  { id: 'shop', group: 'Shop', name: 'A proper shop', counts: 'upgrades', goals: [5, 12, 20, 0], by: [0.01, 0.02, 0.04, 0.06], text: x => `Special furniture earns ${pc(0.06 + x)} more, not 6%` },
  { id: 'street', group: 'Down the street', name: 'A face they know', counts: 'night markets with a stall', goals: [1, 3, 6, 10], by: [0.03, 0.07, 0.11, 0.15], text: x => `A run of night market sales adds up to ${pc(0.25 + x)}, not 25%` },
  { id: 'crew', group: 'Helpers and craft', name: 'Master maker', counts: 'goods crafted', goals: [25, 100, 250, 500], by: [0.05, 0.1, 0.15, 0.2], text: x => `Goblins learn ${pc(x)} faster` },
  { id: 'cellar', group: 'Cellar, champion and deals', name: 'Names in songs', counts: 'missions won', goals: [5, 15, 30, 60], by: [0.01, 0.02, 0.03, 0.04], text: x => `Mission odds are ${Math.round(x * 100)} ${x > 0.01 ? 'points' : 'point'} better` },
]
export const tierId = (core: string, tier: number) => `core-${core}-${tier}`

/** A small addition, bought with stars. Level 1 opens with tier 1 of the group's core achievement, and so on. */
export interface Perk { id: string; group: Group; name: string; by: number[]; cost: number[]; /** The tier that opens each level. */ tiers: number[]; text: (x: number) => string }
const small = (id: string, group: Group, name: string, by: [number, number, number], text: Perk['text']): Perk => ({ id, group, name, by, cost: [1, 3, 5], tiers: [1, 2, 3], text })
export const PERKS: Perk[] = [
  small('ear', 'Trade', 'Patient ear', [0.05, 0.1, 0.15], x => `${pc(x)} chance that a refused price costs no patience`),
  small('showcase', 'Trade', 'Showcase', [0.03, 0.05, 0.08], x => `One item you pick each day sells for ${pc(x)} more`),
  small('friendly', 'Trade', 'Friendly face', [0.01, 0.02, 0.03], x => `What customers think of you fades ${pc(0.15 - x)} a visit, not 15%`),
  small('thrifty', 'Money', 'Thrifty', [0.02, 0.04, 0.06], x => `Rent is ${pc(x)} lower`),
  small('carts', 'Money', 'Quick carts', [0.05, 0.1, 0.15], x => `Orders arrive ${pc(x)} sooner`),
  small('theme', 'Shop', 'Theme shop', [0.02, 0.04, 0.06], x => `Customers pay ${pc(x)} more while all shelves hold one kind of goods`),
  small('loud', 'Shop', 'Loud crier', [0.05, 0.1, 0.15], x => `${pc(0.8 + x)} more people want what the crier shouts about, not 80%`),
  small('corner', 'Shop', 'Spare corner', [5, 10, 20], x => `Storage +${x}`),
  small('cart', 'Down the street', 'Bigger cart', [1, 2, 4], x => `Room for ${x} more at your night market stall`),
  small('early', 'Down the street', 'Early bird', [1, 2, 3], x => `Each market stall has ${x} more of its bargain`),
  small('master', 'Helpers and craft', 'Good master', [0.05, 0.1, 0.15], x => `Goblin moods drop ${pc(x)} slower`),
  small('joints', 'Helpers and craft', 'Oiled joints', [0.05, 0.1, 0.15], x => `Golems walk and work ${pc(x)} faster, and wear down ${pc(x)} slower`),
  small('straps', 'Cellar, champion and deals', 'Sturdy straps', [0.02, 0.04, 0.06], x => `Chance to lose each piece of gear on a failed mission ${pc(0.3 - x)}, not 30%`),
  small('danger', 'Cellar, champion and deals', 'Danger pay', [0.05, 0.1, 0.15], x => `Missions under 40% pay ${pc(x)} more`),
  small('eye', 'Cellar, champion and deals', 'Sharp eye', [0.15, 0.3, 0.5], x => `Checking a find costs ${pc(x)} less`),
  { id: 'helping', group: 'Cellar, champion and deals', name: 'Second helping', by: [1], cost: [6], tiers: [2], text: () => 'A fifth cellar feeding each day' },
]
export const PERK_COST = PERKS.reduce((a, p) => a + p.cost.reduce((x, y) => x + y, 0), 0)

export interface Stars {
  /** Achievements and core tiers whose reward was taken. */
  collected: string[]
  /** Levels of each perk, and the day it last changed. */
  perks: Record<string, number>
  since: Record<string, number>
  showcase: { item: string; day: number } | null
}
export const newStars = (): Stars => ({ collected: [], perks: {}, since: {}, showcase: null })

type Has = Pick<World, 'stars'> | undefined
/** What a perk gives now, or 0 without it. */
export const perk = (w: Has, id: string): number => { const n = w?.stars.perks[id]; return n ? PERKS.find(p => p.id === id)!.by[n - 1] : 0 }
export const tierOf = (w: Has, core: string): number => { if (w) for (let n = 4; n > 0; n--) if (w.stars.collected.includes(tierId(core, n))) return n; return 0 }
/** What a core achievement gives now, or 0. */
export const core = (w: Has, id: string): number => { const n = tierOf(w, id); return n ? CORES.find(c => c.id === id)!.by[n - 1] : 0 }
/** How much more this item sells for. */
export const showcased = (w: Has, item: string): number => (w?.stars.showcase?.item === item ? 1 + perk(w, 'showcase') : 1)

const map = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null && !Array.isArray(x)
export const starsFit = (x: any): boolean => map(x) && Array.isArray(x.collected) && x.collected.every((v: unknown) => typeof v === 'string') && new Set(x.collected).size === x.collected.length
  && map(x.perks) && Object.entries(x.perks).every(([k, n]) => { const p = PERKS.find(y => y.id === k); return !!p && Number.isInteger(n) && n >= 1 && n <= p.by.length }) && map(x.since) && Object.values(x.since).every(Number.isFinite)
  && (x.showcase === null || (map(x.showcase) && typeof x.showcase.item === 'string' && isItem(x.showcase.item) && Number.isFinite(x.showcase.day)))
