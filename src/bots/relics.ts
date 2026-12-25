/** How much each relic, random sets and the best sets add to income: npx tsx src/bots/relics.ts <seed> <day> [out] */
import { writeFileSync } from 'node:fs'
import { RELICS } from '../sim/relics'
import { DAY } from '../sim/state'
import { setWorth } from './builds'
import { STYLES } from './economy'
import { solo } from './solo'

const [seed, day] = process.argv.slice(2, 4).map(Number), { s } = solo(seed, day, STYLES.noRelics)
const DAYS = 6, ids = RELICS.map(r => r.id), income = s.ledger.reduce((a, e) => a + (e.tick > s.tick - DAYS * DAY && ['sale', 'haggle', 'night'].includes(e.cause.kind) ? e.amount : 0), 0)
s.ledger = s.ledger.filter(e => e.tick > s.tick - DAYS * DAY && ['sale', 'haggle', 'night', 'fed'].includes(e.cause.kind))
const all = (n: number) => Object.fromEntries(ids.map(id => [id, n])), LEVEL = [all(1), all(1), all(2), all(3)]
const worth = (set: string[], level: number, hand = false, places = 5) => setWorth(s, Array.from({ length: places }, (_, i) => set[i] ?? null), DAYS, LEVEL[level], hand) / income
let x = seed * 7919; const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 2 ** 32)
const five = () => { const a = [...ids]; return Array.from({ length: 5 }, () => a.splice(Math.floor(rnd() * a.length), 1)[0]) }
const solos = Object.fromEntries(ids.map(id => [id, [worth([id], 1, false, 1), worth([id], 3, false, 1), worth([id], 1, true, 1), worth([id], 3, true, 1)]]))
const sets = Array.from({ length: 260 }, five), random = [1, 3].map(l => sets.map(t => worth(t, l)))
/** What each adds to random company of four at level 1. */
const beside: Record<string, number> = {}
for (const id of ids) { let sum = 0; for (let i = 0; i < 24; i++) { const t = five().filter(q => q !== id).slice(0, 4); sum += worth([...t, id], 1) - worth(t, 1) } beside[id] = sum / 24 }
const best: { v: number; set: string[]; hand: boolean }[] = []
for (const hand of [false, true]) for (let start = 0; start < 7; start++) {
  let set = five(), v = worth(set, 3, hand)
  for (let better = true; better;) { better = false; for (let i = 0; i < 5; i++) for (const id of ids) { if (set.includes(id)) continue; const next = [...set]; next[i] = id; const n = worth(next, 3, hand); if (n > v + 1e-6) { v = n; set = next; better = true } } }
  best.push({ v, set, hand })
}
/** The best five out of what a shop has found after some weeks. */
const found = [8, 15, 30].map(n => { const out: number[] = []; for (let k = 0; k < 5; k++) { const own: Record<string, number> = {}; for (let i = 0; i < n; i++) { const id = ids[Math.floor(rnd() * ids.length)]; own[id] = Math.min(3, (own[id] ?? 0) + 1) }
  const set: (string | null)[] = Array(5).fill(null); let v = 0
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 5; i++) for (const id of Object.keys(own)) if (!set.includes(id)) { const next = [...set]; next[i] = id; const q = setWorth(s, next, DAYS, own) / income; if (q > v) { v = q; set[i] = id } }
  out.push(v) } return out })
writeFileSync(process.argv[4] ?? '/dev/stdout', JSON.stringify({ solos, random, beside, best: best.sort((a, b) => b.v - a.v), found }))
