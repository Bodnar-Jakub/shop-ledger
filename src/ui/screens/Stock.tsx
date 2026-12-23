import { useState } from 'preact/hooks'
import { CATEGORIES, type Item, ITEMS } from '../../sim/catalog'
import { marketPrice, wholesalePrice } from '../../sim/market'
import { profitBy } from '../../sim/reports'
import { MAX_CONTACTS } from '../../sim/champion'
import { supplied } from '../../sim/rules'
import { avgCost, stockValue, units } from '../../sim/stock'
import type { GameState } from '../../sim/types'
import { NumberField } from '../fields'
import { gold, title } from '../format'
import { send } from '../store'
import { type Column, Table } from '../Table'

export function Stock({ s }: { s: GameState }) {
  const [filter, setFilter] = useState('')
  const [qty, setQty] = useState(5)
  const sold = new Map(profitBy(s, 'item', 7).map(r => [r.key, r.entries.reduce((a, e) => a + (e.amount > 0 ? e.cause.qty ?? 0 : 0), 0)]))
  const rows = ITEMS.filter(i => (!filter || i.category === filter) && (supplied(s, i.id) || s.stock[i.id]))
  const rule = (i: Item) => s.rules.restock[i.id]
  const set = (i: Item, target: unknown, maxPrice: unknown) => send({ type: 'setRestock', item: i.id, target: target as never, maxPrice: maxPrice as never })
  const columns: Column<Item>[] = [
    { id: 'item', label: 'Item', text: true, value: i => i.name },
    { id: 'category', label: 'Type', text: true, value: i => title(i.category) },
    { id: 'qty', label: 'In stock', value: i => s.stock[i.id]?.qty ?? 0, show: i => { const l = s.stock[i.id]; return l ? <>{l.qty}{l.reserved > 0 && <small title="Promised to a customer"> ({l.reserved} held)</small>}</> : '0' } },
    { id: 'sold', label: 'Sold 7d', value: i => sold.get(i.id) ?? 0 },
    { id: 'cost', label: 'Avg cost', value: i => avgCost(s, i.id), show: i => (s.stock[i.id] ? gold(avgCost(s, i.id)) : '') },
    { id: 'supplier', label: 'Supplier', value: i => (supplied(s, i.id) ? wholesalePrice(s, i.id) : 1e9), show: i => (supplied(s, i.id) ? gold(wholesalePrice(s, i.id)) : <small>none</small>) },
    { id: 'market', label: 'Market', value: i => marketPrice(s, i.id), show: i => gold(marketPrice(s, i.id)) },
    { id: 'target', label: 'Keep', hint: 'Clerks reorder up to this many', value: i => rule(i)?.target ?? 0, show: i => supplied(s, i.id) && <NumberField label={`Keep ${i.name}`} width={48} value={rule(i)?.target ?? 0} commit={t => set(i, t, rule(i)?.maxPrice ?? Math.ceil(i.basePrice * 0.78))} /> },
    { id: 'max', label: 'Pay up to', hint: 'Clerks wait if the supplier asks more', value: i => rule(i)?.maxPrice ?? 0, show: i => rule(i) && supplied(s, i.id) && <NumberField label={`Pay up to for ${i.name}`} width={56} value={rule(i).maxPrice} commit={t => set(i, rule(i).target, t)} /> },
    { id: 'buy', label: 'Buy', value: i => i.basePrice, show: i => supplied(s, i.id) && <button class="small" aria-label={`Buy ${qty} ${i.name}`} onClick={() => send({ type: 'buyStock', item: i.id, qty })}>+{qty}</button> },
  ]
  return <>
    <div class="tools">
      <select aria-label="Type of goods" value={filter} onChange={e => setFilter(e.currentTarget.value)}><option value="">All goods</option>{CATEGORIES.map(c => <option key={c} value={c}>{title(c)}</option>)}</select>
      <label>Buy <select value={qty} onChange={e => setQty(Number(e.currentTarget.value))}>{[1, 5, 10, 25].map(n => <option key={n} value={n}>{n}</option>)}</select> at a time</label>
      <span>Storage <b>{units(s)} / {s.shop.capacity}</b></span><span>Stock worth <b>{gold(stockValue(s))}</b></span><span>Trade contacts <b>{s.contacts} / {MAX_CONTACTS}</b></span>
    </div>
    <Table label="Stock" rows={rows} columns={columns} id={i => i.id} />
  </>
}
