import { useEffect, useState } from 'preact/hooks'
import { forecast } from '../sim/champion'
import { marketPrice, wholesalePrice } from '../sim/market'
import type { Opportunity } from '../sim/opportunities'
import { supplied } from '../sim/rules'
import { available, space } from '../sim/stock'
import type { GameState } from '../sim/types'
import { Draft } from './fields'
import { forDays, gold, left, name, percent, signed } from './format'
import { HagglePanel } from './HagglePanel'
import { select, send, show, useUi } from './store'

const LABEL = { haggle: 'Haggle', lot: 'Lot', order: 'Order', swing: 'Market', appraise: 'Find', champion: 'Champion' } as const

/** Buys what is missing first. If that is refused, nothing is delivered. */
function withStock(item: string, missing: number, then: () => void): void {
  if (missing <= 0 || send({ type: 'buyStock', item, qty: missing })) then()
}

function Lot({ s, o }: { s: GameState; o: Opportunity }) {
  const d = o.data as Extract<Opportunity['data'], { kind: 'lot' }>
  const [bid, setBid] = useState(String(d.guide))
  const count = d.contents.reduce((a, l) => a + l.qty, 0)
  const known = d.contents.filter(l => l.known).reduce((a, l) => a + l.qty * marketPrice(s, l.item), 0)
  const place = () => send({ type: 'bidLot', id: o.id, amount: bid as never })
  return <>
    <ul class="contents">{d.contents.map((l, i) => l.known
      ? <li key={i}><span>{l.qty} x {name(l.item)}</span><b>{gold(l.qty * marketPrice(s, l.item))}</b></li>
      : <li key={i} class="unknown"><span>Unopened crate</span><b>?</b></li>)}</ul>
    <dl class="facts"><dt>Known value</dt><dd>{gold(known)}</dd><dt>Guide price</dt><dd>{gold(d.guide)}</dd><dt>Space</dt><dd class={count > space(s) ? 'neg' : ''}>{count} needed, {space(s)} free</dd><dt>Bids left</dt><dd>{d.tries}</dd></dl>
    <div class="row"><Draft label="Your bid" value={bid} set={setBid} enter={place} /><button class="primary" onClick={place}>Place bid</button></div>
    <p class="hint">Rivals usually stop near the guide price. The highest bid wins.</p>
  </>
}

function Order({ s, o }: { s: GameState; o: Opportunity }) {
  const d = o.data as Extract<Opportunity['data'], { kind: 'order' }>
  const have = available(s, d.item), missing = Math.max(0, d.qty - have)
  const can = missing === 0 || supplied(s, d.item)
  return <>
    <dl class="facts"><dt>Wanted</dt><dd>{d.qty} x {name(d.item)}</dd><dt>In stock</dt><dd>{have}</dd><dt>Pays</dt><dd>{gold(d.reward)}</dd>
      {missing > 0 && can && <><dt>Buying {missing} more</dt><dd>{gold(missing * wholesalePrice(s, d.item))}</dd></>}</dl>
    <div class="row"><button class="primary" disabled={!can} onClick={() => withStock(d.item, missing, () => send({ type: 'fillOrder', id: o.id }))}>{missing ? 'Buy the rest and deliver' : 'Deliver'}</button></div>
  </>
}

function Swing({ s, o }: { s: GameState; o: Opportunity }) {
  const d = o.data as Extract<Opportunity['data'], { kind: 'swing' }>
  const [qty, setQty] = useState(String(d.max))
  useEffect(() => setQty(String(d.max)), [d.max])
  const n = /^\d+$/.test(qty) ? Number(qty) : 0
  const missing = d.mode === 'sell' ? Math.max(0, n - available(s, d.item)) : 0
  const take = () => withStock(d.item, n <= d.max ? missing : 0, () => send({ type: 'takeSwing', id: o.id, qty: qty as never }))
  return <>
    <dl class="facts"><dt>{d.mode === 'buy' ? 'Price each' : 'They pay each'}</dt><dd>{gold(d.price)}</dd><dt>Market</dt><dd>{gold(marketPrice(s, d.item))}</dd><dt>Up to</dt><dd>{d.max}</dd>
      <dt>In stock</dt><dd>{available(s, d.item)}</dd>{missing > 0 && n <= d.max && <><dt>Buying {missing} more</dt><dd>{gold(missing * wholesalePrice(s, d.item))}</dd></>}</dl>
    <div class="row"><Draft label="Quantity" value={qty} set={setQty} enter={take} /><button class="primary" onClick={take}>{d.mode === 'buy' ? `Buy for ${gold(n * d.price)}` : `${missing ? 'Buy the rest and sell' : 'Sell'} for ${gold(n * d.price)}`}</button></div>
  </>
}

function Find({ s, o }: { s: GameState; o: Opportunity }) {
  const d = o.data as Extract<Opportunity['data'], { kind: 'appraise' }>
  return <>
    <dl class="facts"><dt>Asking price</dt><dd>{gold(d.price)}</dd><dt>If genuine</dt><dd>worth {gold(marketPrice(s, d.item))}</dd>
      <dt>Appraisal</dt><dd>{!d.revealed ? 'Not done. It may be a fake, or something better.' : d.real === d.item ? 'Genuine' : `Really a ${name(d.real)}, worth ${gold(marketPrice(s, d.real))}`}</dd></dl>
    <div class="row">
      {!d.revealed && <button class="primary" onClick={() => send({ type: 'appraise', id: o.id })}>Appraise for {gold(d.fee)}</button>}
      <button class={d.revealed ? 'primary' : ''} onClick={() => send({ type: 'buyFind', id: o.id })}>Buy for {gold(d.price)}</button>
    </div>
  </>
}

function Hero({ s, o }: { s: GameState; o: Opportunity }) {
  const d = o.data as Extract<Opportunity['data'], { kind: 'champion' }>
  const f = forecast(s, d.champion, d.mission)
  if (!f) return null
  return <>
    <dl class="facts"><dt>Success</dt><dd>{percent(f.chance)}</dd><dt>Expected value</dt><dd>{signed(f.expectedValue)}</dd><dt>Supplies</dt><dd>{gold(f.cost)}</dd><dt>Away for</dt><dd>{forDays(f.days)}</dd></dl>
    <div class="row"><button class="primary" onClick={() => send({ type: 'sendMission', champion: d.champion, mission: d.mission })}>Send now</button><button onClick={() => show('Champion')}>Change gear or mission</button></div>
  </>
}

function Detail({ s, o }: { s: GameState; o: Opportunity }) {
  switch (o.data.kind) {
    case 'haggle': { const id = o.data.haggleId; const h = s.haggles.find(x => x.id === id); return h ? <HagglePanel s={s} h={h} /> : null }
    case 'lot': return <Lot s={s} o={o} />
    case 'order': return <Order s={s} o={o} />
    case 'swing': return <Swing s={s} o={o} />
    case 'appraise': return <Find s={s} o={o} />
    case 'champion': return <Hero s={s} o={o} />
  }
}

/** Scrolls a newly opened deal fully into view. */
function reveal(el: HTMLElement | null): void { el?.scrollIntoView({ block: 'nearest' }) }

export function Opportunities({ s }: { s: GameState }) {
  const { selected } = useUi()
  return (
    <section class="opps" aria-label="Opportunities">
      <h2>Opportunities <small>est. profit, time left</small></h2>
      <ul>{s.opportunities.map(o => {
        const open = selected === o.id
        const time = o.endsAt - s.tick
        return (
          <li key={o.id} data-testid="opportunity" class={open ? 'open' : ''}>
            <button class="head" data-testid="open" aria-expanded={open} onClick={() => select(open ? null : o.id)}>
              <em class={o.kind}>{LABEL[o.kind]}</em><span class="t">{o.title}</span>
              <span class="est">{o.low === o.high ? signed(o.low) : `${signed(o.low)} to ${signed(o.high)}`}</span>
              <span class={time < 60 ? 'left soon' : 'left'}>{left(time)}</span>
            </button>
            {open && <div class="detail" data-testid="detail" ref={reveal}><Detail s={s} o={o} /></div>}
          </li>
        )
      })}</ul>
    </section>
  )
}
