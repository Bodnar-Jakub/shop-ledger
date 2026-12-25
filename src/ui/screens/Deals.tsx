import { Pic } from '../Pic'
import { useEffect, useState } from 'preact/hooks'
import { marketPrice, orderPrice } from '../../sim/market'
import { feeOf, type Opportunity, RUNNER_CUT } from '../../sim/opportunities'
import { deliveryTime, sellsToYou } from '../../sim/shop'
import { available } from '../../sim/stock'
import type { GameState } from '../../sim/types'
import { freeSpace } from '../../sim/yard'
import { Draft } from '../fields'
import { gold, left, name, percent, sign, signed } from '../format'
import { send, show } from '../store'

const LABEL: Record<string, string> = { lot: 'Auction', order: 'Order', swing: 'Market', appraise: 'Find' }
type Of<K> = Extract<Opportunity['data'], { kind: K }>

function Lot({ s, id, d }: { s: GameState; id: string; d: Of<'lot'> }) {
  const [bid, setBid] = useState(String(d.guide))
  const count = d.contents.reduce((a, l) => a + l.qty, 0), known = d.contents.filter(l => l.known).reduce((a, l) => a + l.qty * marketPrice(s, l.item), 0), free = freeSpace(s)
  const place = () => send({ type: 'bidLot', id, amount: bid as never })
  return <>
    <ul class="contents">{d.contents.map((l, i) => l.known ? <li key={i}><span><Pic item={l.item} />{l.qty} x {name(l.item)}</span><b>{gold(l.qty * marketPrice(s, l.item))}</b></li> : <li key={i} class="faint"><span>Unopened crate</span><b>?</b></li>)}</ul>
    <dl class="facts"><dt>Known value</dt><dd class={known >= d.guide ? 'pos' : ''}>{gold(known)}</dd><dt>Guide price</dt><dd>{gold(d.guide)}</dd><dt>Space</dt><dd class={count > free ? 'neg' : 'pos'}>{count} needed, {free} free</dd><dt>Bids left</dt><dd>{d.tries}</dd></dl>
    <div class="row"><Draft label="Your bid" value={bid} set={setBid} enter={place} /><button class="primary" onClick={place}>Place bid</button></div>
    <p class="hint">Rivals usually stop near the guide price. The highest bid wins.</p>
  </>
}

function Order({ s, id, d, ends }: { s: GameState; id: string; d: Of<'order'>; ends: number }) {
  const have = available(s, d.item), coming = s.world!.deliveries.reduce((a, x) => a + (x.item === d.item ? x.qty : 0), 0), short = Math.max(0, d.qty - have - coming)
  const late = ends - s.tick <= deliveryTime(s), can = sellsToYou(s, d.item)
  return <>
    <dl class="facts"><dt>Wanted</dt><dd><Pic item={d.item} />{d.qty} x {name(d.item)}</dd><dt>In the shop</dt><dd class={have < d.qty ? 'neg' : 'pos'}>{have}{coming > 0 && `, and ${coming} on the way`}</dd><dt>Pays</dt><dd><b class={sign(d.reward - d.qty * marketPrice(s, d.item))}>{gold(d.reward)}</b>, against {gold(d.qty * marketPrice(s, d.item))} at market</dd></dl>
    <div class="row"><button class="primary" disabled={have < d.qty} onClick={() => send({ type: 'fillOrder', id })}>Hand it over</button>
      {short > 0 && can && <button onClick={() => send({ type: 'order', item: d.item, qty: short })}>Order {short} more for {gold(orderPrice(s, d.item, short))}</button>}</div>
    {short > 0 && <p class="hint">{!can ? 'No supplier sells you this yet.' : late ? 'A delivery ordered now would arrive too late.' : 'A delivery would arrive in time.'}</p>}
  </>
}

function Swing({ s, id, d }: { s: GameState; id: string; d: Of<'swing'> }) {
  const have = available(s, d.item), most = d.mode === 'sell' ? Math.min(d.max, have) : d.max
  const [qty, setQty] = useState(String(most))
  useEffect(() => setQty(String(most)), [most])
  const n = /^\d+$/.test(qty) ? Number(qty) : 0, take = () => send({ type: 'takeSwing', id, qty: qty as never })
  return <>
    <dl class="facts"><dt>{d.mode === 'buy' ? 'Price each' : 'They pay each'}</dt><dd class={sign((marketPrice(s, d.item) - d.price) * (d.mode === 'buy' ? 1 : -1))}>{gold(d.price)}</dd><dt>Market</dt><dd>{gold(marketPrice(s, d.item))}</dd><dt>Up to</dt><dd>{d.max}</dd><dt>In the shop</dt><dd>{have}</dd></dl>
    <div class="row"><Draft label="Quantity" value={qty} set={setQty} enter={take} /><button class="primary" disabled={!most} onClick={take}>{d.mode === 'buy' ? 'Buy' : 'Sell'} for {gold(n * d.price)}</button></div>
  </>
}

function Find({ s, id, d }: { s: GameState; id: string; d: Of<'appraise'> }) {
  return <>
    <dl class="facts"><dt>Asking price</dt><dd>{gold(d.price)}</dd><dt>If genuine</dt><dd>worth {gold(marketPrice(s, d.item))}</dd>
      <dt>Appraisal</dt><dd class={d.revealed ? sign(marketPrice(s, d.real) - d.price) : ''}>{!d.revealed ? 'Not done. It may be a fake, or something better.' : d.real === d.item ? 'Genuine' : `Really a ${name(d.real)}, worth ${gold(marketPrice(s, d.real))}`}</dd></dl>
    <div class="row">{!d.revealed && <button class="primary" onClick={() => send({ type: 'appraise', id })}>Appraise for {gold(feeOf(s, d))}</button>}<button class={d.revealed ? 'primary' : ''} onClick={() => send({ type: 'buyFind', id })}>Buy for {gold(d.price)}</button></div>
  </>
}

export function Deals({ s }: { s: GameState }) {
  if (!s.upgrades.includes('board')) return <section class="card"><h3>No notice board yet</h3><p>With a notice board, people leave special orders, auctions, cheap shipments and odd finds here, a few each day. It is on the Upgrades page.</p><div class="row"><button onClick={() => show('Upgrades')}>Go to Upgrades</button></div></section>
  return <>
    {s.upgrades.includes('runner') && <div class="tools"><label class="check"><input type="checkbox" checked={s.world!.autoOrders} onChange={e => send({ type: 'setAutoOrders', on: e.currentTarget.checked })} /> The runner fills orders from stock, for {percent(RUNNER_CUT)} of the pay. Goods you keep off the shelves, craft materials and fine pieces are left alone</label></div>}
    {!s.opportunities.length && <section class="card"><p>Nothing on the board right now. New notices go up a few times a day.</p></section>}
    <div class="cards">{s.opportunities.map(o => <article key={o.id} class="card" data-testid="deal">
      <h3>{o.title}</h3><p><small>{LABEL[o.kind]}. {left(o.endsAt - s.tick)} left. Likely profit <b class={sign(o.low)}>{signed(o.low)}</b>{o.low !== o.high && <> to <b class={sign(o.high)}>{signed(o.high)}</b></>}</small></p>
      {o.data.kind === 'lot' ? <Lot s={s} id={o.id} d={o.data} /> : o.data.kind === 'order' ? <Order s={s} id={o.id} d={o.data} ends={o.endsAt} /> : o.data.kind === 'swing' ? <Swing s={s} id={o.id} d={o.data} /> : o.data.kind === 'appraise' ? <Find s={s} id={o.id} d={o.data} /> : null}
    </article>)}</div>
    <p class="hint">Goods you buy here arrive in the yard soon after. Times are at 1x speed.</p>
  </>
}
