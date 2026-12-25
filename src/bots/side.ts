/** What each thing beside the counter really pays, by debt milestone: npx tsx src/bots/side.ts <seed> <days> */
import { solo } from './solo'
import { STYLES } from './economy'

const [seed, days] = process.argv.slice(2).map(Number), at: any[] = Array.from({ length: 6 }, () => ({ days: 0, missions: 0, won: 0, chance: 0, loot: 0, paid: 0, fed: 0, ate: 0, gave: 0, nights: 0, night: 0, brought: 0, orders: 0, order: 0, swings: 0, swing: 0, lots: 0, sales: 0, avg: 0 }))
let missions = 0, fed = 0, nights = 0, entries = 0, tick = -1, lastDay = 0
const seen = new Set<string>()
solo(seed, days, STYLES.full, s => {
  const a = at[s.campaign.milestone], w = s.world!, day = Math.floor(s.tick / 720)
  if (day !== lastDay) { lastDay = day; a.days++ }
  for (const r of s.missionReports) { const k = `${r.id}`; if (r.tick === s.tick && !seen.has(k)) { seen.add(k); a.missions++; a.won += +r.success; a.chance += r.chance; a.loot += r.value; a.paid += r.cost; missions++ } }
  for (const f of w.cellar.history) if (f.tick >= s.tick - 1 && !seen.has(`f${f.tick}`)) { seen.add(`f${f.tick}`); a.fed++; a.gave += f.value; fed++ }
  for (const n of w.night.past) if (!seen.has(`n${n.day}`)) { seen.add(`n${n.day}`); a.nights++; a.night += n.profit; a.brought += n.sold.reduce((x, y) => x + y.qty, 0); nights++ }
  if (s.ledger.length < entries) entries = Math.max(0, s.ledger.findIndex(e => e.tick >= tick)); if (entries < 0) entries = s.ledger.length
  for (; entries < s.ledger.length; entries++) { const e = s.ledger[entries], c = e.cause, p = e.amount - (c.cogs ?? 0); if (c.kind === 'order') { a.orders++; a.order += p } if (c.kind === 'swing') { a.swings++; a.swing += p } if (c.kind === 'lot') a.lots++; if (c.kind === 'fed' ) a.ate += c.cogs ?? 0; if (c.kind === 'sale' || c.kind === 'haggle') { a.sales++; a.avg += p } }
  tick = s.tick
})
at.forEach((a, m) => a.days && console.log(`seed ${seed} m${m} days ${a.days} | sales/day ${(a.sales / a.days).toFixed(0)} each +${(a.avg / a.sales).toFixed(0)} | missions/day ${(a.missions / a.days).toFixed(1)} won ${Math.round(100 * a.won / Math.max(1, a.missions))}% loot each ${Math.round(a.loot / Math.max(1, a.won))} cost ${Math.round(a.paid / Math.max(1, a.missions))} | fed/day ${(a.fed / a.days).toFixed(1)} ate ${Math.round(a.ate / Math.max(1, a.fed))} gave ${Math.round(a.gave / Math.max(1, a.fed))} | nights ${a.nights} profit each ${Math.round(a.night / Math.max(1, a.nights))} sold ${Math.round(a.brought / Math.max(1, a.nights))} | orders/day ${(a.orders / a.days).toFixed(1)} each +${Math.round(a.order / Math.max(1, a.orders))} | swings/day ${(a.swings / a.days).toFixed(1)} lots/day ${(a.lots / a.days).toFixed(1)}`))
