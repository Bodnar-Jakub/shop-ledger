import { useState } from 'preact/hooks'
import { netByDay, profitBy, type ProfitRow } from '../../sim/reports'
import { clockOf, dayOf } from '../../sim/state'
import type { GameState, LedgerEntry } from '../../sim/types'
import { Chart } from '../Chart'
import { gold, name, percent, signed, title } from '../format'
import { type Column, Table } from '../Table'

type Key = 'item' | 'category' | 'clerk' | 'hour'
const KEYS: Record<Key, string> = { item: 'Item', category: 'Type', clerk: 'Seller', hour: 'Hour' }
const LIMIT = 200

function label(s: GameState, key: Key, r: ProfitRow): string {
  if (key === 'item') return name(r.key)
  if (key === 'category') return title(r.key)
  if (key === 'hour') return `${r.key.padStart(2, '0')}:00`
  if (!r.key) return 'Deals, haggles and losses'
  return s.clerks.find(k => k.id === r.key)?.name ?? `${r.entries[0].cause.note.split(' sold ')[0]} (left)`
}

export function Reports({ s }: { s: GameState }) {
  const [key, setKey] = useState<Key>('item')
  const [days, setDays] = useState(7)
  const [open, setOpen] = useState<string | null>(null)
  const rows = profitBy(s, key, days)
  const total = rows.reduce((a, r) => a + r.profit, 0)
  const net = netByDay(s).slice(-60)
  const row = rows.find(r => r.key === open)
  const columns: Column<ProfitRow>[] = [
    { id: 'key', label: KEYS[key], text: true, value: r => (key === 'hour' ? r.key.padStart(2, '0') : label(s, key, r)), show: r => label(s, key, r) },
    { id: 'count', label: 'Entries', value: r => r.entries.length },
    { id: 'revenue', label: 'Revenue', value: r => r.revenue, show: r => gold(r.revenue) },
    { id: 'cost', label: 'Cost of goods', value: r => r.cost, show: r => gold(r.cost) },
    { id: 'margin', label: 'Margin', value: r => (r.revenue ? r.profit / r.revenue : -1), show: r => (r.revenue ? percent(r.profit / r.revenue) : '') },
    { id: 'profit', label: 'Profit', value: r => r.profit, show: r => <b class={r.profit < 0 ? 'neg' : ''}>{signed(r.profit)}</b> },
  ]
  const entries: Column<LedgerEntry & { n: number }>[] = [
    { id: 'when', label: 'When', text: true, value: e => e.n, show: e => `Day ${dayOf(e.tick)}, ${clockOf(e.tick)}` },
    { id: 'what', label: 'What', text: true, value: e => e.cause.note },
    { id: 'qty', label: 'Qty', value: e => e.cause.qty ?? 0 },
    { id: 'paid', label: 'Received', value: e => e.amount, show: e => gold(e.amount) },
    { id: 'cogs', label: 'Cost', value: e => e.cause.cogs ?? 0, show: e => gold(e.cause.cogs ?? 0) },
    { id: 'profit', label: 'Profit', value: e => e.amount - (e.cause.cogs ?? 0), show: e => signed(e.amount - (e.cause.cogs ?? 0)) },
  ]
  const mine = s.haggleResults.filter(r => r.byPlayer && r.price > 0 && r.side === 'sell')
  const sum = (f: (r: (typeof mine)[number]) => number) => mine.reduce((a, r) => a + f(r), 0)
  const back = s.missionReports
  return <>
    <Chart label="Profit per day, after all running costs" days={net.map(d => d.day)} values={net.map(d => Math.round(d.net))} bars />
    <div class="tools">
      <div class="tabs small" role="group" aria-label="Group by">{(Object.keys(KEYS) as Key[]).map(k => <button key={k} class={k === key ? 'on' : ''} onClick={() => { setKey(k); setOpen(null) }}>{KEYS[k]}</button>)}</div>
      <label>Last <select aria-label="Period" value={days} onChange={e => setDays(Number(e.currentTarget.value))}>{[1, 7, 30].map(d => <option key={d} value={d}>{d === 1 ? 'today' : `${d} days`}</option>)}</select></label>
      <span>Trading profit <b data-testid="trading">{signed(total)}</b></span>
      <span>Your recent haggles <b>{mine.length}</b>{mine.length > 0 && <>, {signed(sum(r => r.price - r.clerkPrice))} against clerks, {gold(sum(r => r.best - r.price))} left on the table</>}</span>
      <span>Recent missions <b>{back.filter(r => r.success).length} of {back.length}</b> won, returned {gold(back.reduce((a, r) => a + r.value - r.cost, 0))}</span>
    </div>
    {row ? <>
      <div class="tools"><button onClick={() => setOpen(null)}>Back to all</button><b>{label(s, key, row)}: {signed(row.profit)} from {row.entries.length} entries</b>{row.entries.length > LIMIT && <span>Showing the latest {LIMIT}.</span>}</div>
      <Table key="entries" label="Entries" rows={row.entries.map((e, n) => ({ ...e, n })).slice(-LIMIT)} columns={entries} id={e => String(e.n)} sort="when" descending />
    </> : <Table key={key} label="Profit" rows={rows} columns={columns} id={r => r.key} pick={r => setOpen(r.key)} sort="profit" descending empty="No sales in this period yet." />}
  </>
}
