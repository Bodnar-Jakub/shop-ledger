/** How the economy runs at every stage: npx tsx src/bots/economy.ts <style|all> <from seed> <games> <days> */
import { nextPayment } from '../sim/campaign'
import { netByDay } from '../sim/reports'
import { PLACES } from '../sim/relics'
import { ALL_UPGRADES } from '../sim/shop'
import { dayOf } from '../sim/state'
import { solo } from './solo'

const BASE = { haggles: true, slow: 5, hires: true, feeds: true, deals: true, hero: true, far: true, all: true } as const
export const STYLES: Record<string, Parameters<typeof solo>[2]> = {
  before: { ...BASE, nights: 'hand' },
  stars: { ...BASE, nights: 'hand', stars: true },
  relics: { ...BASE, nights: 'hand', relics: 'best' },
  full: { ...BASE, nights: 'hand', stars: true, relics: 'best' },
  casual: { ...BASE, slow: 14, stars: true, relics: 'any' },
  easy: { haggles: false, accepts: true, slow: 24, hires: true, far: true, all: true, stars: true, relics: 'any' },
  easyDeals: { haggles: false, accepts: true, slow: 24, hires: true, far: true, all: true, deals: true, hero: true, feeds: true, stars: true, relics: 'any' },
  easyAlone: { haggles: false, accepts: true, slow: 24, far: true, stars: true, relics: 'any' },
  other: { ...BASE, nights: 'goblin', picks: 1, stars: true, relics: 'best' },
  shopOnly: { haggles: true, slow: 5, hires: true, far: true, all: true, stars: true, relics: 'best' },
  alone: { haggles: true, slow: 5, feeds: true, deals: true, hero: true, far: true, stars: true, relics: 'best' },
}
for (const [name, off] of Object.entries({ noFeeds: { feeds: false }, noDeals: { deals: false }, noHero: { hero: false }, noNights: { nights: undefined }, otherGifts: { picks: 1 as const }, buysRival: { buyout: true, stalls: true }, stands: { stands: true }, noHaggles: { haggles: false, accepts: true }, noCrew: { hires: false }, noStars: { stars: false }, noRelics: { relics: undefined }, anyRelics: { relics: 'any' as const }, withStalls: { stalls: true } })) STYLES[name] = { ...BASE, nights: 'hand', stars: true, relics: 'best', ...off }
const MARKS = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 105, 120, 135, 150]
const cost = ALL_UPGRADES.reduce((a, u) => a + u.cost, 0), room = PLACES.reduce((a, b) => a + b, 0)
export interface Run { style: string; seed: number; when: number[]; /** The day everything was bought, places in the case included. */ done: number | null; net: number[]; /** All profit so far. */ sum: number[]; /** Days without buying anything lasting, longest in each stage. */ dry: number[]; gold: number[]; left: number[]; relics: number; kinds: Record<string, number>; bankrupt: boolean }
export function run(style: string, seed: number, days: number): Run {
  const when: number[] = [], gold: number[] = [], left: number[] = [], marks = MARKS.filter(d => d <= days)
  let done: number | null = null, seen = 0, had = 0, last = 1
  const dry: number[] = [0, 0, 0, 0, 0, 0]
  const { s } = solo(seed, days, STYLES[style], x => {
    while (when.length < x.campaign.milestone) when.push(dayOf(x.tick))
    if (dayOf(x.tick) === seen) return
    seen = dayOf(x.tick)
    const have = x.upgrades.length + x.campaign.milestone + x.world!.relics.places.length
    if (have !== had) { had = have; last = seen }
    if (done === null) dry[x.campaign.milestone] = Math.max(dry[x.campaign.milestone], seen - last)
    const rest = cost - ALL_UPGRADES.filter(u => x.upgrades.includes(u.id)).reduce((a, u) => a + u.cost, 0) + (STYLES[style]!.relics ? room - PLACES.slice(0, x.world!.relics.places.length).reduce((a, b) => a + b, 0) : 0)
    if (done === null && !rest && !nextPayment(x)) done = seen
    if (marks.includes(seen + 1)) { gold.push(x.gold); left.push(rest + x.campaign.debtLeft) }
  })
  const net = netByDay(s), at = (d: number) => Math.round(net.slice(Math.max(0, d - 6), d - 1).reduce((a, x) => a + x.net, 0) / Math.min(5, d - 1)), kinds: Record<string, number> = {}
  for (const e of s.ledger) if (e.tick >= s.tick - 7200) kinds[e.cause.kind] = (kinds[e.cause.kind] ?? 0) + (e.amount - (e.cause.cogs ?? 0)) / 10
  return { style, seed, when, done, net: marks.map(at), sum: marks.map(d => net.slice(0, d - 1).reduce((a, x) => a + x.net, 0)), dry, gold, left, relics: Object.values(s.world!.relics.owned).reduce((a, b) => a + b, 0), kinds, bankrupt: s.campaign.mode === 'bankrupt' }
}
const middle = (xs: number[]) => { const a = xs.filter(x => x !== undefined).sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) / 2)] : NaN }
export function report(runs: Run[], days: number): void {
  const marks = MARKS.filter(d => d <= days), row = (f: (r: Run) => number[]) => (rs: Run[]) => marks.map((_, i) => String(middle(rs.map(r => f(r)[i]))).padStart(7)).join('')
  console.log(' '.repeat(22) + marks.map(d => `d${d}`.padStart(7)).join(''))
  for (const style of new Set(runs.map(r => r.style))) {
    const rs = runs.filter(r => r.style === style), kinds = [...new Set(rs.flatMap(r => Object.keys(r.kinds)))].map(k => [k, Math.round(rs.reduce((a, r) => a + (r.kinds[k] ?? 0), 0) / rs.length)] as const).filter(([k, n]) => Math.abs(n) > 40 && !['restock', 'upgrade', 'debt'].includes(k)).sort((a, b) => b[1] - a[1])
    console.log(`${style} (${rs.length})`.padEnd(14), 'net/day', row(r => r.net)(rs)); console.log(' '.repeat(15) + 'gold   ', row(r => r.gold)(rs)); console.log(' '.repeat(15) + 'in all ', row(r => r.sum.map(Math.round))(rs)); console.log(' '.repeat(15) + 'to buy ', row(r => r.left)(rs))
    console.log(' '.repeat(14), 'debts paid on', [0, 1, 2, 3, 4].map(i => { const d = rs.map(r => r.when[i]).filter(Boolean); return `${middle(d)} (${Math.min(...d)}-${Math.max(...d)}, ${d.length}/${rs.length})` }).join('  '), '| all bought', middle(rs.map(r => r.done ?? 999)), '| longest wait in each stage', [0, 1, 2, 3, 4, 5].map(i => middle(rs.map(r => r.dry[i]))).join(' '), '| relics', middle(rs.map(r => r.relics)), '| bankrupt', rs.filter(r => r.bankrupt).length)
    console.log(' '.repeat(14), 'last ten days', kinds.map(([k, n]) => `${k} ${n}`).join('  '))
  }
}
if (process.argv[1]?.endsWith('economy.ts')) {
  const [style, from = '1', games = '4', days = '150', out] = process.argv.slice(2), runs = (style === 'all' ? Object.keys(STYLES) : style.split(',')).flatMap(x => Array.from({ length: Number(games) }, (_, i) => run(x, Number(from) + i, Number(days))))
  if (out) (await import('node:fs')).writeFileSync(out, JSON.stringify(runs)); else report(runs, Number(days))
}
