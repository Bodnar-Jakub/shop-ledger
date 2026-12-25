import { useState } from 'preact/hooks'
import { CATEGORIES, type Category, type Item, ITEMS } from '../../sim/catalog'
import { planned } from '../../sim/stands'
import { Only } from '../Trades'
import { marketPrice, orderPrice, WHOLESALE, wholesalePrice } from '../../sim/market'
import { profitBy } from '../../sim/reports'
import { listPrice } from '../../sim/rules'
import { deliveryTime, sellsToYou } from '../../sim/shop'
import { dayOf } from '../../sim/state'
import { stockValue, units } from '../../sim/stock'
import type { GameState } from '../../sim/types'
import { incoming, inStore, onShelves } from '../../sim/world'
import { keptBack } from '../../sim/helpers'
import { NumberField } from '../fields'
import { gold, left, percent, tint, title } from '../format'
import { Mark } from '../News'
import { Pic } from '../Pic'
import { send, ui } from '../store'
import { type Column, Table } from '../Table'

/** The goods that stand for their kind on the buttons above the list. */
export const FACES: Record<Category, string> = { weapons: 'steel_sword', armor: 'plate', potions: 'healing', food: 'cheese', materials: 'iron', curios: 'jade_mask' }
const LOTS = [1, 5, 10]
/** Fewer days of goods than this count as running low. Orders take part of a day, and the shelves need filling. */
const LOW = 1.5

export function Goods({ s }: { s: GameState }) {
  const [only, setOnly] = useState<Category | 'low' | null>(null)
  const w = s.world!, full = ui.options.advanced
  const sold = new Map(profitBy(s, 'item', 7).map(r => [r.key, r.entries.reduce((a, e) => a + (e.amount > 0 && e.cause.kind !== 'fed' ? e.cause.qty ?? 0 : 0), 0)]))
  const coming = (i: Item) => w.deliveries.reduce((a, d) => a + (d.item === i.id ? d.qty : 0), 0)
  const yard = (i: Item) => w.crates.reduce((a, c) => a + (c.item === i.id ? c.qty : 0), 0)
  const here = (i: Item) => onShelves(s, i.id) + inStore(s, i.id)
  const buys = (i: Item) => sellsToYou(s, i.id)
  const cost = (i: Item) => wholesalePrice(s, i.id)
  const profit = (i: Item) => listPrice(s, i.id) - cost(i)
  const margin = (i: Item) => profit(i) / listPrice(s, i.id)
  const usual = (i: Item) => Math.max(1, i.basePrice * WHOLESALE)
  const count = (n: number) => (n ? n : <span class="faint">0</span>)
  const rule = (i: Item) => s.rules.restock[i.id], book = s.upgrades.includes('orderbook')
  const set = (i: Item, target: unknown, maxPrice: unknown) => send({ type: 'setRestock', item: i.id, target: target as never, maxPrice: maxPrice as never })
  /** How long what you have, and what is on its way, will last at the pace of the last week. */
  const lasts = (i: Item) => { const pace = (sold.get(i.id) ?? 0) / Math.min(7, dayOf(s.tick)); return pace ? (here(i) + coming(i) + yard(i)) / pace : Infinity }
  const low = (i: Item) => buys(i) && lasts(i) < LOW
  const rows = ITEMS.filter(i => buys(i) || s.stock[i.id]), short = rows.filter(low), space = s.shop.capacity - units(s) - incoming(s)
  const shown = only === 'low' ? short : only ? rows.filter(i => i.category === only) : rows

  const order = (i: Item) => buys(i) && <span class="lots">{LOTS.map(n => {
    const price = orderPrice(s, i.id, n), why = n > space ? 'No room left in the shop' : price > s.gold ? 'Not enough gold' : ''
    return <button key={n} aria-label={`Order ${n} ${i.name}`} disabled={!!why} title={why || `Order ${n} for ${gold(price)} gold`} onClick={() => send({ type: 'order', item: i.id, qty: n })}><b>+{n}</b><small>{gold(price)}</small></button>
  })}</span>
  const columns: Column<Item>[] = [
    { id: 'item', label: 'Item', text: true, value: i => i.name, show: i => <span class="thing"><Pic item={i.id} size={42} /><span><b>{i.name}</b> <Mark s={s} kind={i.category} /><Only item={i.id} />{w.stars.showcase?.item === i.id && <small class="gold"> Showcase</small>}
      {low(i) && <small class="low">{lasts(i) ? 'Running low' : 'Sold out'}</small>}</span></span> },
    { id: 'have', label: 'In the shop', hint: 'On shelves and in the storeroom', value: here, show: i => { const n = here(i), out = onShelves(s, i.id); return <><b>{count(n)}</b>{n > 0 && (out ? <small>{out} on shelves</small> : <small class="neg" title="You have some, but customers cannot see it">none on shelves</small>)}</> } },
    ...(full ? [{ id: 'yard', label: 'Crates', value: yard, show: (i: Item) => count(yard(i)) }, { id: 'coming', label: 'On the way', value: coming, show: (i: Item) => count(coming(i)) }]
      : [{ id: 'coming', label: 'Coming', hint: 'On the way, or in crates still to be put away', value: (i: Item) => coming(i) + yard(i), show: (i: Item) => { const n = coming(i) + yard(i); return n ? <b class="gold">+{n}</b> : count(0) } }]),
    { id: 'sold', label: 'Sold 7d', extra: true, value: i => sold.get(i.id) ?? 0, show: i => count(sold.get(i.id) ?? 0) },
    { id: 'lasts', label: 'Lasts, days', extra: true, hint: 'At the pace of the last seven days', value: i => Math.min(lasts(i), 1e9), show: i => (lasts(i) < 1e9 ? <span class={tint(lasts(i), 3, LOW)}>{lasts(i).toFixed(1)}</span> : <small>not sold</small>) },
    { id: 'market', label: 'Market', extra: true, value: i => marketPrice(s, i.id), show: i => gold(marketPrice(s, i.id)) },
    { id: 'supplier', label: 'Costs you', hint: 'What the supplier asks for one today', value: i => (buys(i) ? cost(i) : 1e9), show: i => { if (!buys(i)) return <small>no supplier</small>
      const k = cost(i) / usual(i), off = Math.round(Math.abs(k - 1) * 100); return <><b class={tint(k, 0.95, 1.1)}>{gold(cost(i))}</b>{(k <= 0.95 || k >= 1.1) && <small title={`Usually ${gold(usual(i))}`}>{off}% {k < 1 ? 'cheaper' : 'dearer'}</small>}</> } },
    { id: 'price', label: 'You ask', hint: 'Your price tag, set on the Prices page', value: i => listPrice(s, i.id), show: i => gold(listPrice(s, i.id)) },
    { id: 'margin', label: 'Profit each', hint: 'Your price less what one costs today', value: i => (buys(i) ? profit(i) : -1e9), show: i => buys(i) && <><b class={tint(margin(i), 0.35, 0.2)}>{gold(profit(i))}</b>{full && <small>{percent(margin(i))}</small>}</> },
    { id: 'buy', label: 'Order', hint: 'How many, and what they cost together', value: i => (buys(i) ? cost(i) : 1e9), show: order },
    ...(book ? [
      { id: 'keep', label: 'Keep', hint: 'The order book reorders up to this many', value: (i: Item) => rule(i)?.target ?? 0, show: (i: Item) => buys(i) && <NumberField label={`Keep ${i.name}`} width={42} value={rule(i)?.target ?? 0} commit={t => set(i, t, rule(i)?.maxPrice ?? Math.ceil(i.basePrice * 0.78))} /> },
      { id: 'max', label: 'Pay up to', hint: 'The order book waits while the supplier asks more', value: (i: Item) => rule(i)?.maxPrice ?? 0, show: (i: Item) => rule(i) && buys(i) && <NumberField label={`Pay up to for ${i.name}`} width={48} value={rule(i).maxPrice} commit={t => set(i, rule(i).target, t)} /> },
    ] : []),
    ...(w.helpers.length ? [{ id: 'show', label: 'Shelve', hint: 'Whether helpers put this on shelves. Materials on your craft list are always kept back', value: (i: Item) => (keptBack(s, i.id) ? 0 : 1), show: (i: Item) => <input type="checkbox" aria-label={`Helpers shelve ${i.name}`} checked={!keptBack(s, i.id)} disabled={planned(w, i.id) || (!w.hidden[i.id] && keptBack(s, i.id))} title={planned(w, i.id) ? 'It has a place in your shelf plan' : undefined} onChange={e => send({ type: 'setHidden', item: i.id, hidden: !e.currentTarget.checked })} /> }] : []),
  ]
  const used = s.shop.capacity - space, pick = (to: typeof only) => () => setOnly(only === to ? null : to)
  // Orders of the same goods that arrive together count as one.
  const way = w.deliveries.reduce<{ item: string; qty: number; at: number; last: number }[]>((all, d) => { const same = all.find(x => x.item === d.item && Math.abs(x.last - d.at) < 15); if (same) { same.qty += d.qty; same.last = Math.max(same.last, d.at) } else all.push({ item: d.item, qty: d.qty, at: d.at, last: d.at }); return all }, [])
  const takes = `reach the yard after about ${Math.round(deliveryTime(s) / 60 * 10) / 10} hours`
  return <>
    <div class="kinds goods" role="group" aria-label="Which goods to show">
      <button class={only ? '' : 'on'} aria-pressed={!only} onClick={() => setOnly(null)}>All <small>{rows.length}</small></button>
      {CATEGORIES.map(c => { const n = rows.filter(i => i.category === c).length; return n > 0 && <button key={c} class={only === c ? 'on' : ''} aria-pressed={only === c} onClick={pick(c)}><Pic item={FACES[c]} />{title(c)} <small>{n}</small></button> })}
      {(short.length > 0 || only === 'low') && <button class={`short ${only === 'low' ? 'on' : ''}`} aria-pressed={only === 'low'} title={`Sold in the last seven days, with less than ${LOW} days left`} onClick={pick('low')}>Running low <small>{short.length}</small></button>}
      <span class="space" title="Everything in the shop and on its way takes up room">Room for <b class={tint(used / s.shop.capacity, 0.8, 0.97)}>{Math.max(0, space)}</b> more<span class="bar"><i style={{ width: `${Math.min(100, (100 * used) / s.shop.capacity)}%` }} /></span></span>
      {full && <span>Stock worth <b>{gold(stockValue(s))}</b></span>}
    </div>
    {way.length > 0 ? <p class="way" aria-label="On the way"><span>On the way to the yard:</span>{way.slice(0, 8).map((d, k) => <span key={k} title={`${ITEMS.find(i => i.id === d.item)!.name} x${d.qty}`}><Pic item={d.item} /><b>{d.qty}</b> <small>{left(d.at - s.tick)}</small></span>)}{way.length > 8 && <small>and {way.length - 8} more</small>}<span class="hint">New orders {takes}.</span></p>
      : <p class="way hint">Pick how many to order. Orders {takes} on the shop clock, and sell once they are on a shelf.</p>}
    <Table label="Goods" rows={shown} columns={columns} id={i => i.id} empty={only === 'low' ? 'Nothing is running low.' : undefined} />
  </>
}
