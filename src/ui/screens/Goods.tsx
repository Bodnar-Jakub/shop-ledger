import { useState } from 'preact/hooks'
import { type Item, ITEMS } from '../../sim/catalog'
import { marketPrice, wholesalePrice } from '../../sim/market'
import { profitBy } from '../../sim/reports'
import { listPrice } from '../../sim/rules'
import { sellsToYou, SOLO } from '../../sim/shop'
import { stockValue, units } from '../../sim/stock'
import type { GameState } from '../../sim/types'
import { incoming, inStore, onShelves } from '../../sim/world'
import { gold, percent, title } from '../format'
import { send } from '../store'
import { type Column, Table } from '../Table'

export function Goods({ s }: { s: GameState }) {
  const [qty, setQty] = useState(5)
  const w = s.world!
  const sold = new Map(profitBy(s, 'item', 7).map(r => [r.key, r.entries.reduce((a, e) => a + (e.amount > 0 ? e.cause.qty ?? 0 : 0), 0)]))
  const coming = (i: Item) => w.deliveries.reduce((a, d) => a + (d.item === i.id ? d.qty : 0), 0)
  const yard = (i: Item) => w.crates.reduce((a, c) => a + (c.item === i.id ? c.qty : 0), 0)
  const buys = (i: Item) => sellsToYou(s, i.id)
  const margin = (i: Item) => { const p = listPrice(s, i.id); return (p - wholesalePrice(s, i.id)) / p }
  const count = (n: number) => (n ? n : <span class="faint">0</span>)
  const columns: Column<Item>[] = [
    { id: 'item', label: 'Item', text: true, value: i => i.name },
    { id: 'category', label: 'Type', text: true, value: i => title(i.category) },
    { id: 'shelf', label: 'On shelves', value: i => onShelves(s, i.id), show: i => { const n = onShelves(s, i.id); return n || !s.stock[i.id] ? count(n) : <b class="neg" title="You have some, but customers cannot see it">0</b> } },
    { id: 'store', label: 'Storeroom', value: i => inStore(s, i.id), show: i => count(inStore(s, i.id)) },
    { id: 'yard', label: 'Crates', value: yard, show: i => count(yard(i)) },
    { id: 'coming', label: 'On the way', value: coming, show: i => count(coming(i)) },
    { id: 'sold', label: 'Sold 7d', value: i => sold.get(i.id) ?? 0, show: i => count(sold.get(i.id) ?? 0) },
    { id: 'market', label: 'Market', value: i => marketPrice(s, i.id), show: i => gold(marketPrice(s, i.id)) },
    { id: 'supplier', label: 'Supplier', value: i => (buys(i) ? wholesalePrice(s, i.id) : 1e9), show: i => (buys(i) ? gold(wholesalePrice(s, i.id)) : <small>none</small>) },
    { id: 'margin', label: 'Margin', hint: 'At your price, if ordered now', value: margin, show: i => buys(i) && percent(margin(i)) },
    { id: 'buy', label: 'Order', value: i => wholesalePrice(s, i.id) * qty, show: i => buys(i) && <button class="small" aria-label={`Order ${qty} ${i.name}`} onClick={() => send({ type: 'order', item: i.id, qty })}>+{qty} for {gold(wholesalePrice(s, i.id) * qty)}</button> },
  ]
  return <>
    <div class="tools">
      <label>Order <select value={qty} onChange={e => setQty(Number(e.currentTarget.value))}>{[1, 3, 5, 10, 20].map(n => <option key={n} value={n}>{n}</option>)}</select> at a time</label>
      <span>Space used <b>{units(s) + incoming(s)} / {s.shop.capacity}</b></span><span>Stock worth <b>{gold(stockValue(s))}</b></span>
      <span class="hint">Orders reach the yard after about {Math.round(SOLO.delivery / 60 * 10) / 10} hours on the shop clock. Only goods on shelves sell.</span>
    </div>
    <Table label="Goods" rows={ITEMS.filter(i => buys(i) || s.stock[i.id])} columns={columns} id={i => i.id} />
  </>
}
