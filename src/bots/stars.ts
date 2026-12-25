/** When achievement tiers and stars arrive: npx tsx src/bots/stars.ts <seed> <days> <style> */
import { collectedStars } from '../sim/feats'
import { dayOf } from '../sim/state'
import { STYLES } from './economy'
import { solo } from './solo'

const [seed, days, style = 'full'] = process.argv.slice(2), at: string[] = []
let seen = 0
const { s } = solo(Number(seed), Number(days), STYLES[style], x => { const d = dayOf(x.tick); if (d !== seen) { seen = d; if (d % 20 === 0) at.push(`d${d}:${collectedStars(x.world!.stars)}`) } })
const tiers: Record<string, number[]> = {}
for (const [id, t] of Object.entries(s.world!.feats)) if (id.startsWith('core-')) (tiers[id.split('-')[1]] ??= [])[Number(id.split('-')[2]) - 1] = dayOf(t)
console.log(`${style} ${seed} stars`, at.join(' '), '| tiers on day', Object.entries(tiers).map(([k, d]) => `${k} ${d.join('/')}`).join('  '), '| perks', JSON.stringify(s.world!.stars.perks))
