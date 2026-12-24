import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { CATEGORIES, type Category, type Item, ITEMS } from '../../sim/catalog'
import { marketPrice } from '../../sim/market'
import { profitBy } from '../../sim/reports'
import { RIVAL, rivalOpen } from '../../sim/rival'
import { floorPrice, listPrice } from '../../sim/rules'
import { takers } from '../../sim/shop'
import { avgCost } from '../../sim/stock'
import type { GameState } from '../../sim/types'
import { NumberField } from '../fields'
import { gold, percent, sign, signed, tint, title } from '../format'
import { Mark } from '../News'
import { Pic } from '../Pic'
import { FollowBox, followed, FollowFloor, Theirs } from '../Rival'
import { send, ui } from '../store'
import { type Column, Table } from '../Table'
import { FACES } from './Goods'

/** The limits of a markup, in percent. */
const LEAST = -50, MOST = 200
/** One press moves a price by one coin, or by about 2% of a dear one. */
const step = (price: number) => Math.max(1, Math.round(price * 0.02))
const Stepper = ({ what, down, up, children }: { what: string; down?: () => void; up?: () => void; children?: ComponentChildren }) =>
  <span class="stepper"><button aria-label={`Lower ${what}`} disabled={!down} onClick={down}>−</button>{children}<button aria-label={`Raise ${what}`} disabled={!up} onClick={up}>+</button></span>

export function Prices({ s }: { s: GameState }) {
  const [only, setOnly] = useState<Category | null>(null)
  const { markup, prices } = s.rules, full = ui.options.advanced
  const week = new Map(profitBy(s, 'item', 7).map(r => [r.key, r.profit]))
  const price = (i: Item) => listPrice(s, i.id), cost = (i: Item) => avgCost(s, i.id), market = (i: Item) => marketPrice(s, i.id)
  const margin = (i: Item) => (price(i) - cost(i)) / price(i), buyers = (i: Item) => takers(s, i.id, price(i)), over = (i: Item) => price(i) / market(i) - 1
  const pays = (x: number) => tint(x, 0.7, 0.4)
  const set = (i: Item, to: unknown) => send({ type: 'setPrice', item: i.id, price: to as never })
  const seen = rivalOpen(s) ? s.world!.rival.seen : null
  const rows = ITEMS.filter(i => s.stock[i.id] || prices[i.id] || s.world!.deliveries.some(d => d.item === i.id)), fixed = rows.filter(i => prices[i.id])
  const free = CATEGORIES.filter(c => !followed(s, c)), move = (by: number) => () => { for (const c of free) send({ type: 'setMarkup', category: c, percent: Math.min(MOST, Math.max(LEAST, markup[c] + by)) }) }

  /** The price tag, changed where it stands. Changing it fixes it, until it is told to follow the market again. */
  const own = (i: Item) => {
    const p = price(i), least = Math.max(1, floorPrice(s, i.id)), held = p === least && prices[i.id] !== undefined && prices[i.id] < least
    return <span class={`own ${prices[i.id] ? 'fixed' : ''}`}>
      <Stepper what={`price of ${i.name}`} down={p > least ? () => set(i, Math.max(least, p - step(p))) : undefined} up={() => set(i, p + step(p))}>
        <NumberField label={`Price of ${i.name}`} width={62} allowEmpty value={p} commit={t => set(i, t === '' ? null : t)} />
      </Stepper>
      {prices[i.id] ? <span>{held && <small class="neg" title="Your least margin keeps it from going lower">Lowest allowed. </small>}<button class="auto" aria-label={`Let ${i.name} follow the market`} title="Fixed by you. Press to let it follow the market again" onClick={() => set(i, null)}>Fixed, undo</button></span> : <small>follows market</small>}
    </span>
  }
  const columns: Column<Item>[] = [
    { id: 'item', label: 'Item', text: true, value: i => i.name, show: i => <><Pic item={i.id} size={36} /><b>{i.name}</b> <Mark s={s} kind={i.category} /></> },
    { id: 'cost', label: 'You paid', hint: 'On average, for what you have', value: cost, show: i => (s.stock[i.id] ? gold(cost(i)) : <small>on its way</small>) },
    { id: 'market', label: 'Market', hint: 'What it is worth today', value: market, show: i => gold(market(i)) },
    ...(seen ? [{ id: 'theirs', label: 'Theirs', hint: `${RIVAL.name}, as you read it on day ${seen.day}`, value: (i: Item) => seen.tags[i.id] ?? 1e9, show: (i: Item) => <Theirs s={s} item={i.id} /> }] : []),
    { id: 'price', label: 'Your price', hint: 'Type a price or press - and +. Empty it to follow the market', value: price, show: own },
    { id: 'over', label: 'Against market', value: over, show: i => `${over(i) > 0 ? '+' : ''}${percent(over(i))}` },
    { id: 'each', label: 'Profit each', hint: 'Your price less what you paid', value: i => (s.stock[i.id] ? price(i) - cost(i) : -1e9), show: i => s.stock[i.id] && <><b class={tint(margin(i), 0.35, 0.2)}>{signed(price(i) - cost(i))}</b>{full && <> <small>{percent(margin(i))}</small></>}</> },
    { id: 'takers', label: 'Would pay it', hint: 'About how many of the customers who want it, and do not haggle, would accept this price', value: buyers, show: i => <b class={pays(buyers(i))}>{percent(buyers(i))}</b> },
    { id: 'profit', label: 'Profit 7d', extra: true, value: i => week.get(i.id) ?? 0, show: i => <span class={sign(week.get(i.id) ?? 0)}>{signed(week.get(i.id) ?? 0)}</span> },
  ]
  // Reasons nobody had are left out, unless every figure is wanted.
  const { visitors, sales, noStock, tooDear, leftQueue } = s.lastStats
  return <>
    <div class="row pricing"><h4>Markup over market</h4>
      <span>All kinds <Stepper what="every markup" down={free.some(c => markup[c] > LEAST) ? move(-1) : undefined} up={free.some(c => markup[c] < MOST) ? move(1) : undefined} /></span>
      <label title="Price tags never go below what you paid plus this">Least margin, % <NumberField label="Minimum margin" width={46} value={s.rules.minMargin} commit={t => send({ type: 'setMinMargin', percent: t as never })} /></label>
      <FollowFloor s={s} />
      {fixed.length > 0 && <button class="small" onClick={() => { for (const i of fixed) set(i, null) }}>Undo {fixed.length === 1 ? 'the fixed price' : `all ${fixed.length} fixed prices`}</button>}
    </div>
    <div class="markups">{CATEGORIES.map(c => {
      const mine = rows.filter(i => i.category === c && !prices[i.id]), led = followed(s, c), m = markup[c], put = (x: unknown) => send({ type: 'setMarkup', category: c, percent: x as never })
      const share = mine.reduce((a, i) => a + buyers(i), 0) / mine.length
      return <section key={c} class={only === c ? 'on' : ''} aria-label={title(c)}>
        <button class="kind" aria-pressed={only === c} title="Show only these in the list" onClick={() => setOnly(only === c ? null : c)}><Pic item={FACES[c]} />{title(c)}<small>{rows.filter(i => i.category === c).length}</small></button>
        {led ? <p>Set to <b>{m}%</b> by your scout</p> : <span><Stepper what={`${c} markup`} down={m > LEAST ? () => put(m - 1) : undefined} up={m < MOST ? () => put(m + 1) : undefined}><NumberField label={`${title(c)} markup`} width={46} value={m} commit={put} /></Stepper> %</span>}
        <p title="On average, over what you have that follows this markup">{mine.length ? <><b class={pays(share)}>{percent(share)}</b> would pay</> : rows.some(i => i.category === c) ? 'All prices fixed' : 'None in stock'}</p>
        <FollowBox s={s} kind={c} />
      </section>
    })}</div>
    {rivalOpen(s) && !seen && <p class="hint">{RIVAL.name} has opened down the street. Read the price board there, and their prices show here beside yours.</p>}
    <p class="summary">Yesterday: <b>{visitors}</b> customers came, <b class={visitors ? tint(sales / visitors, 0.6, 0.4) : ''}>{sales}</b> bought{(full || tooDear > 0) && <>, <b class={visitors ? tint(tooDear / visitors, 0.12, 0.25) : ''}>{tooDear}</b> found it too expensive</>}{(full || noStock > 0) && <>, <b class={visitors ? tint(noStock / visitors, 0.05, 0.15) : ''}>{noStock}</b> wanted something you did not have</>}{(full || leftQueue > 0) && <>, <b class={visitors ? tint(leftQueue, 0, 1) : ''}>{leftQueue}</b> gave up waiting</>}.</p>
    <Table label="Prices" rows={only ? rows.filter(i => i.category === only) : rows} columns={columns} id={i => i.id} empty={only ? 'You have none of these.' : 'You have nothing in stock.'} />
  </>
}
