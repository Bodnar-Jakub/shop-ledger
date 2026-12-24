import { useState } from 'preact/hooks'
import { type Item, ITEMS } from '../../sim/catalog'
import { planned } from '../../sim/stands'
import { Only } from '../Trades'
import { marketPrice, WHOLESALE, wholesalePrice } from '../../sim/market'
import { profitBy } from '../../sim/reports'
import { listPrice } from '../../sim/rules'
import { deliveryTime, sellsToYou } from '../../sim/shop'
import { stockValue, units } from '../../sim/stock'
import type { GameState } from '../../sim/types'
import { incoming, inStore, onShelves } from '../../sim/world'
import { keptBack } from '../../sim/helpers'
import { NumberField } from '../fields'
import { gold, percent, tint, title } from '../format'
import { Mark } from '../News'
import { send, ui } from '../store'
import { type Column, Table } from '../Table'

export function Goods({ s }: { s: GameState }) {
  const [qty, setQty] = useState(5)
  const w = s.world!, full = ui.options.advanced
  const sold = new Map(profitBy(s, 'item', 7).map(r => [r.key, r.entries.reduce((a, e) => a + (e.amount > 0 && e.cause.kind !== 'fed' ? e.cause.qty ?? 0 : 0), 0)]))
  const coming = (i: Item) => w.deliveries.reduce((a, d) => a + (d.item === i.id ? d.qty : 0), 0)
  const yard = (i: Item) => w.crates.reduce((a, c) => a + (c.item === i.id ? c.qty : 0), 0)
  const buys = (i: Item) => sellsToYou(s, i.id)
  const margin = (i: Item) => { const p = listPrice(s, i.id); return (p - wholesalePrice(s, i.id)) / p }
  const usual = (i: Item) => Math.max(1, i.basePrice * WHOLESALE)
  const count = (n: number) => (n ? n : <span class="faint">0</span>)
  const rule = (i: Item) => s.rules.restock[i.id], book = s.upgrades.includes('orderbook')
  const set = (i: Item, target: unknown, maxPrice: unknown) => send({ type: 'setRestock', item: i.id, target: target as never, maxPrice: maxPrice as never })
  const columns: Column<Item>[] = [
    { id: 'item', label: 'Item', text: true, value: i => i.name, show: i => <>{i.name} <Mark s={s} kind={i.category} /><Only item={i.id} /></> },
    // Rules take the room that types had.
    ...(book ? [] : [{ id: 'category', label: 'Type', text: true, extra: true, value: (i: Item) => title(i.category) }]),
    { id: 'shelf', label: 'On shelves', value: i => onShelves(s, i.id), show: i => { const n = onShelves(s, i.id); return n || !s.stock[i.id] ? count(n) : <b class="neg" title="You have some, but customers cannot see it">0</b> } },
    { id: 'store', label: 'Storeroom', value: i => inStore(s, i.id), show: i => count(inStore(s, i.id)) },
    // One figure for everything not yet put away, or two when you want to know.
    ...(full ? [{ id: 'yard', label: 'Crates', value: yard, show: (i: Item) => count(yard(i)) }, { id: 'coming', label: 'On the way', value: coming, show: (i: Item) => count(coming(i)) }]
      : [{ id: 'coming', label: 'Coming', hint: 'On the way, or in crates still to be put away', value: (i: Item) => coming(i) + yard(i), show: (i: Item) => count(coming(i) + yard(i)) }]),
    { id: 'sold', label: 'Sold 7d', extra: true, value: i => sold.get(i.id) ?? 0, show: i => count(sold.get(i.id) ?? 0) },
    { id: 'market', label: 'Market', extra: true, value: i => marketPrice(s, i.id), show: i => gold(marketPrice(s, i.id)) },
    { id: 'supplier', label: 'Supplier', value: i => (buys(i) ? wholesalePrice(s, i.id) : 1e9), show: i => (buys(i) ? <span title={`Usually ${gold(usual(i))}`} class={tint(wholesalePrice(s, i.id) / usual(i), 0.95, 1.1)}>{gold(wholesalePrice(s, i.id))}</span> : <small>none</small>) },
    { id: 'margin', label: 'Margin', hint: 'At your price, if ordered now', value: margin, show: i => buys(i) && <b class={tint(margin(i), 0.35, 0.2)}>{percent(margin(i))}</b> },
    { id: 'buy', label: 'Order', value: i => wholesalePrice(s, i.id) * qty, show: i => buys(i) && <button class="small" aria-label={`Order ${qty} ${i.name}`} onClick={() => send({ type: 'order', item: i.id, qty })}>+{qty} for {gold(wholesalePrice(s, i.id) * qty)}</button> },
    ...(book ? [
      { id: 'keep', label: 'Keep', hint: 'The order book reorders up to this many', value: (i: Item) => rule(i)?.target ?? 0, show: (i: Item) => buys(i) && <NumberField label={`Keep ${i.name}`} width={42} value={rule(i)?.target ?? 0} commit={t => set(i, t, rule(i)?.maxPrice ?? Math.ceil(i.basePrice * 0.78))} /> },
      { id: 'max', label: 'Pay up to', hint: 'The order book waits while the supplier asks more', value: (i: Item) => rule(i)?.maxPrice ?? 0, show: (i: Item) => rule(i) && buys(i) && <NumberField label={`Pay up to for ${i.name}`} width={48} value={rule(i).maxPrice} commit={t => set(i, rule(i).target, t)} /> },
    ] : []),
    ...(w.helpers.length ? [{ id: 'show', label: 'Shelve', hint: 'Whether helpers put this on shelves. Materials on your craft list are always kept back', value: (i: Item) => (keptBack(s, i.id) ? 0 : 1), show: (i: Item) => <input type="checkbox" aria-label={`Helpers shelve ${i.name}`} checked={!keptBack(s, i.id)} disabled={planned(w, i.id) || (!w.hidden[i.id] && keptBack(s, i.id))} title={planned(w, i.id) ? 'It has a place in your shelf plan' : undefined} onChange={e => send({ type: 'setHidden', item: i.id, hidden: !e.currentTarget.checked })} /> }] : []),
  ]
  return <>
    <div class="tools">
      <label>Order <select value={qty} onChange={e => setQty(Number(e.currentTarget.value))}>{[1, 3, 5, 10, 20].map(n => <option key={n} value={n}>{n}</option>)}</select> at a time</label>
      <span>Space used <b class={tint((units(s) + incoming(s)) / s.shop.capacity, 0.8, 0.97)}>{units(s) + incoming(s)} / {s.shop.capacity}</b></span>{full && <span>Stock worth <b>{gold(stockValue(s))}</b></span>}
      <span class="hint">Orders reach the yard after about {Math.round(deliveryTime(s) / 60 * 10) / 10} hours on the shop clock. Only goods on shelves sell.</span>
    </div>
    <Table label="Goods" rows={ITEMS.filter(i => buys(i) || s.stock[i.id])} columns={columns} id={i => i.id} />
  </>
}
