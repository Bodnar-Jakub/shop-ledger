import { execFile } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { apply, newGame, tick } from '../sim/engine'
import { DAY, dayOf } from '../sim/state'
import { stockValue } from '../sim/stock'
import { type BotName, BOTS } from './bots'

/** Spending that builds or settles things is not an operating loss. */
const CAPITAL = new Set(['upgrade', 'debt', 'loan'])

export interface Outcome { bot: BotName; seed: number; bankrupt: boolean; finishedDay: number | null; profit: number[]; haggleGain: number; missions: [won: number, sent: number]; sources: Record<string, number> }

export function playGame(bot: BotName, seed: number, days: number, stopWhenFinished = false): Outcome {
  const s = newGame(seed)
  const start = stockValue(s)
  const profit: number[] = []
  const sources: Record<string, number> = {}
  let earned = 0, seen = 0, haggleGain = 0
  const settled = new Set<string>()
  const missions: [number, number] = [0, 0]
  for (let t = 0; t < days * DAY; t++) {
    tick(s)
    if (s.tick % 10 === 0) for (const c of BOTS[bot](s)) apply(s, c)
    if (s.tick % DAY === DAY - 1) {
      // Entries are only rolled up after 30 days, so counting back by tick is safe.
      for (let i = s.ledger.length - 1; i >= 0 && s.ledger[i].tick > seen; i--) {
        const e = s.ledger[i]
        if (CAPITAL.has(e.cause.kind)) continue
        earned += e.amount
        sources[e.cause.kind] = (sources[e.cause.kind] ?? 0) + e.amount
      }
      for (const r of s.haggleResults) if (r.byPlayer && !settled.has(r.id)) {
        settled.add(r.id)
        if (r.side === 'sell') haggleGain += r.price - r.clerkPrice
        else if (r.price) haggleGain += Math.round(r.best / 0.9) - r.price
      }
      for (const r of s.missionReports) if (!settled.has(r.id)) { settled.add(r.id); missions[1]++; if (r.success) missions[0]++ }
      seen = s.tick
      profit.push(earned + stockValue(s) - start)
    }
    if (s.campaign.mode === 'bankrupt' || (stopWhenFinished && s.campaign.mode === 'endless')) break
  }
  return { bot, seed, bankrupt: s.campaign.mode === 'bankrupt', finishedDay: s.campaign.finishedAt === undefined ? null : dayOf(s.campaign.finishedAt), profit, haggleGain, missions, sources }
}

export const median = (xs: number[]) => { const a = [...xs].sort((p, q) => p - q); return a.length ? a[Math.floor(a.length / 2)] : NaN }

/** Plays every bot over the same seeds, spread over the available cores. */
export async function playAll(bots: BotName[], first: number, games: number, days: number): Promise<Record<BotName, Outcome[]>> {
  const jobs: { bot: BotName; seed: number; n: number }[] = []
  const chunk = Math.max(1, Math.ceil(games / 8))
  for (const bot of bots) for (let i = 0; i < games; i += chunk) jobs.push({ bot, seed: first + i, n: Math.min(chunk, games - i) })
  const out = Object.fromEntries(bots.map(b => [b, [] as Outcome[]])) as Record<BotName, Outcome[]>
  const worker = async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      const args = ['--import', 'tsx', fileURLToPath(import.meta.url), '--worker', j.bot, String(j.seed), String(j.n), String(days)]
      const { stdout } = await promisify(execFile)(process.execPath, args, { maxBuffer: 1 << 28 })
      out[j.bot].push(...(JSON.parse(stdout) as Outcome[]))
    }
  }
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), jobs.length) }, worker))
  for (const b of bots) out[b].sort((x, y) => x.seed - y.seed)
  return out
}

async function main(): Promise<void> {
  const w = process.argv.indexOf('--worker')
  if (w > 0) {
    const [bot, seed, n, days] = process.argv.slice(w + 1)
    process.stdout.write(JSON.stringify(Array.from({ length: Number(n) }, (_, i) => playGame(bot as BotName, Number(seed) + i, Number(days)))))
    return
  }
  const arg = (name: string, fallback: number) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : Number(process.argv[i + 1]) }
  const games = arg('games', 100), first = arg('seed', 10_000), days = arg('days', 130)
  const results = await playAll(Object.keys(BOTS) as BotName[], first, games, days)
  for (const [bot, all] of Object.entries(results)) {
    const done = all.filter(o => o.finishedDay !== null).map(o => o.finishedDay!).sort((a, b) => a - b)
    const at = (d: number) => Math.round(median(all.map(o => o.profit[d - 1] ?? 0)))
    const income: Record<string, number> = {}
    for (const o of all) for (const [k, v] of Object.entries(o.sources)) if (v > 0) income[k] = (income[k] ?? 0) + v
    const sum = Object.values(income).reduce((a, b) => a + b, 0)
    console.log(`${bot.padEnd(15)} survived ${((100 * all.filter(o => !o.bankrupt).length) / games).toFixed(1)}%  finished ${((100 * done.length) / games).toFixed(1)}%  finish day p10/p50/p90 ${[0.1, 0.5, 0.9].map(q => done[Math.floor(done.length * q)]).join('/')}  profit d20/d60/d100 ${at(20)}/${at(60)}/${at(100)}  haggle gain ${Math.round(median(all.map(o => o.haggleGain)))}  missions won ${Math.round((100 * all.reduce((a, o) => a + o.missions[0], 0)) / Math.max(1, all.reduce((a, o) => a + o.missions[1], 0)))}%`)
    console.log(`                ${Object.entries(income).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round((100 * v) / sum)}%`).join('  ')}`)
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) void main()
