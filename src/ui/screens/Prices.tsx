import { Pic } from '../Pic'
import { CATEGORIES, type Item, ITEMS } from '../../sim/catalog'
import { marketPrice } from '../../sim/market'
import { profitBy } from '../../sim/reports'
import { listPrice } from '../../sim/rules'
import { avgCost } from '../../sim/stock'
import type { GameState } from '../../sim/types'
import { RIVAL, rivalOpen } from '../../sim/rival'
import { Follow, Theirs } from '../Rival'
import { NumberField } from '../fields'
import { gold, percent, sign, signed, tint, title } from '../format'
import { Mark } from '../News'
import { send, ui } from '../store'
import { type Column, Table } from '../Table'

export function Prices({ s }: { s: GameState }) {
  const week = new Map(profitBy(s, 'item', 7).map(r => [r.key, r.profit]))
  const margin = (i: Item) => { const p = listPrice(s, i.id); return (p - avgCost(s, i.id)) / p }
  const seen = rivalOpen(s) ? s.world!.rival.seen : null
  const columns: Column<Item>[] = [
    { id: 'item', label: 'Item', text: true, value: i => i.name, show: i => <><Pic item={i.id} size={30} />{i.name} <Mark s={s} kind={i.category} /></> },
    { id: 'category', label: 'Type', text: true, extra: true, value: i => title(i.category) },
    { id: 'cost', label: 'Avg cost', extra: true, value: i => avgCost(s, i.id), show: i => gold(avgCost(s, i.id)) },
    { id: 'market', label: 'Market', value: i => marketPrice(s, i.id), show: i => gold(marketPrice(s, i.id)) },
    { id: 'price', label: 'Your price', value: i => listPrice(s, i.id), show: i => <b>{gold(listPrice(s, i.id))}</b> },
    ...(seen ? [{ id: 'theirs', label: 'Theirs', hint: `${RIVAL.name}, as you read it on day ${seen.day}`, value: (i: Item) => seen.tags[i.id] ?? 1e9, show: (i: Item) => <Theirs s={s} item={i.id} /> }] : []),
    { id: 'margin', label: 'Margin', value: margin, show: i => <b class={tint(margin(i), 0.35, 0.2)}>{percent(margin(i))}</b> },
    { id: 'profit', label: 'Profit 7d', extra: true, value: i => week.get(i.id) ?? 0, show: i => <span class={sign(week.get(i.id) ?? 0)}>{signed(week.get(i.id) ?? 0)}</span> },
    { id: 'fixed', label: 'Fixed price', hint: 'Leave empty to follow the market', value: i => s.rules.prices[i.id] ?? 0, show: i => <NumberField label={`Fixed price for ${i.name}`} width={64} allowEmpty placeholder="auto" value={s.rules.prices[i.id] ?? null} commit={t => send({ type: 'setPrice', item: i.id, price: t === '' ? null : t as never })} /> },
  ]
  // Reasons nobody had are left out, unless every figure is wanted.
  const full = ui.options.advanced
  const { visitors, sales, noStock, tooDear, leftQueue } = s.lastStats
  return <>
    <fieldset class="tools"><legend>Markup over market, %</legend>
      {CATEGORIES.map(c => <label key={c}>{title(c)} <NumberField label={`${title(c)} markup`} width={46} value={s.rules.markup[c]} commit={t => send({ type: 'setMarkup', category: c, percent: t as never })} /></label>)}
      <label title="Price tags never go below cost plus this">Minimum margin, % <NumberField label="Minimum margin" width={46} value={s.rules.minMargin} commit={t => send({ type: 'setMinMargin', percent: t as never })} /></label>
    </fieldset>
    <Follow s={s} />
    <p class="summary">Yesterday: <b>{visitors}</b> customers came, <b class={visitors ? tint(sales / visitors, 0.6, 0.4) : ''}>{sales}</b> bought{(full || tooDear > 0) && <>, <b class={visitors ? tint(tooDear / visitors, 0.12, 0.25) : ''}>{tooDear}</b> found it too expensive</>}{(full || noStock > 0) && <>, <b class={visitors ? tint(noStock / visitors, 0.05, 0.15) : ''}>{noStock}</b> wanted something you did not have</>}{(full || leftQueue > 0) && <>, <b class={visitors ? tint(leftQueue, 0, 1) : ''}>{leftQueue}</b> gave up waiting</>}.</p>
    <Table label="Prices" rows={ITEMS.filter(i => s.stock[i.id] || s.rules.prices[i.id])} columns={columns} id={i => i.id} empty="You have nothing in stock." />
  </>
}
