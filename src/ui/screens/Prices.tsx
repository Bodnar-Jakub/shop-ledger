import { CATEGORIES, type Item, ITEMS } from '../../sim/catalog'
import { marketPrice } from '../../sim/market'
import { profitBy } from '../../sim/reports'
import { listPrice } from '../../sim/rules'
import { avgCost } from '../../sim/stock'
import type { GameState } from '../../sim/types'
import { NumberField } from '../fields'
import { gold, percent, title } from '../format'
import { send } from '../store'
import { type Column, Table } from '../Table'

export function Prices({ s }: { s: GameState }) {
  const week = new Map(profitBy(s, 'item', 7).map(r => [r.key, r.profit]))
  const margin = (i: Item) => { const p = listPrice(s, i.id); return (p - avgCost(s, i.id)) / p }
  const columns: Column<Item>[] = [
    { id: 'item', label: 'Item', text: true, value: i => i.name },
    { id: 'category', label: 'Type', text: true, value: i => title(i.category) },
    { id: 'cost', label: 'Avg cost', value: i => avgCost(s, i.id), show: i => gold(avgCost(s, i.id)) },
    { id: 'market', label: 'Market', value: i => marketPrice(s, i.id), show: i => gold(marketPrice(s, i.id)) },
    { id: 'price', label: 'Your price', value: i => listPrice(s, i.id), show: i => <b>{gold(listPrice(s, i.id))}</b> },
    { id: 'margin', label: 'Margin', value: margin, show: i => percent(margin(i)) },
    { id: 'profit', label: 'Profit 7d', value: i => week.get(i.id) ?? 0, show: i => gold(week.get(i.id) ?? 0) },
    { id: 'fixed', label: 'Fixed price', hint: 'Leave empty to follow the market', value: i => s.rules.prices[i.id] ?? 0, show: i => <NumberField label={`Fixed price for ${i.name}`} width={64} allowEmpty placeholder="auto" value={s.rules.prices[i.id] ?? null} commit={t => send({ type: 'setPrice', item: i.id, price: t === '' ? null : t as never })} /> },
  ]
  const { visitors, sales, noStock, tooDear, leftQueue } = s.lastStats
  return <>
    <fieldset class="tools"><legend>Markup over market, %</legend>
      {CATEGORIES.map(c => <label key={c}>{title(c)} <NumberField label={`${title(c)} markup`} width={46} value={s.rules.markup[c]} commit={t => send({ type: 'setMarkup', category: c, percent: t as never })} /></label>)}
      <label title="Price tags never go below cost plus this">Minimum margin, % <NumberField label="Minimum margin" width={46} value={s.rules.minMargin} commit={t => send({ type: 'setMinMargin', percent: t as never })} /></label>
    </fieldset>
    <p class="summary">Yesterday: <b>{visitors}</b> customers came, <b>{sales}</b> bought, <b>{tooDear}</b> found it too expensive, <b>{noStock}</b> wanted something you did not have, <b>{leftQueue}</b> gave up waiting.</p>
    <Table label="Prices" rows={ITEMS.filter(i => s.stock[i.id] || s.rules.prices[i.id])} columns={columns} id={i => i.id} empty="You have nothing in stock." />
  </>
}
