import { useEffect, useState } from 'preact/hooks'
import { ITEMS } from '../sim/catalog'
import { classOf, suits, TRADES } from '../sim/classes'
import type { Haggle } from '../sim/haggle'
import { marketPrice } from '../sim/market'
import { suggested, worthWith } from '../sim/shop'
import { available, avgCost } from '../sim/stock'
import type { GameState } from '../sim/types'
import { FRIEND, GRUDGE, readable, regularOf, temperOf } from '../sim/folk'
import { Draft } from './fields'
import { gold, name, sign, signed, tint } from './format'
import type { HaggleCommand } from '../sim/haggle'
import { notify, send as sendCommand } from './store'

/** Sends a move and, once the haggle is over, says how close to the limit it came. */
function haggling(s: GameState, h: Haggle) {
  return (c: HaggleCommand) => {
    if (!sendCommand(c)) return
    const r = s.haggleResults.find(x => x.id === h.id)
    if (!r) return
    if (!r.price) notify(c.type === 'haggleRefuse' ? 'You turned them down.' : `${r.customer} walked away. Their limit was ${gold(r.best)}.`, 'info')
    else if (r.side === 'sell') notify(`Sold for ${gold(r.price)}. Their limit was ${gold(r.best)}, and the price tag said ${gold(r.clerkPrice)}.`, 'good')
    else notify(`Bought for ${gold(r.price)}. They would have gone down to ${gold(r.best)}.`, 'good')
  }
}

/** What you learn about someone after a few talks. */
const READ = {
  hurried: 'Always in a hurry. Pays the most, but loses patience fast.',
  proud: 'Proud. Praise for the goods works well.',
  thrifty: 'Counts every coin. Loves getting something extra.',
  friendly: 'Friendly and patient. Take your time.',
}
function Who({ s, name }: { s: GameState; name: string }) {
  const r = regularOf(s, name)
  if (!r) return null
  return <p class="who"><b class="trade">{TRADES[classOf(s, name)].name}</b><span>{r.visits === 1 ? 'First visit' : `Visit ${r.visits}, bought ${r.bought} ${r.bought === 1 ? 'time' : 'times'}`}</span>{r.regard >= FRIEND ? <b class="pos">Likes you</b> : r.regard <= GRUDGE ? <b class="neg">Holds a grudge</b> : null}{readable(s, name) && <small>{READ[temperOf(s, name)]}</small>}</p>
}

export function HagglePanel({ s, h }: { s: GameState; h: Haggle }) {
  const send = haggling(s, h)
  const tag = s.world!.customers.find(c => c.haggle === h.id)?.unit ?? h.clerkPrice
  const selling = h.side === 'sell'
  const bonus = s.world!.customers.find(c => c.haggle === h.id)?.fine[0] ?? 0, market = worthWith(s, h.item, bonus)
  const [price, setPrice] = useState('')
  const [extra, setExtra] = useState('')
  useEffect(() => { setPrice(String(suggested(s, h, bonus))) }, [h.id, h.offer])
  const extras = ITEMS.filter(i => i.id !== h.item && (!h.buyer || suits(h.buyer, i.id)) && available(s, i.id) > 0 && marketPrice(s, i.id) <= market)
  const paid = avgCost(s, h.item) + (h.bundle ? avgCost(s, h.bundle) : 0)
  const counter = () => send({ type: 'haggleCounter', id: h.id, price: price as never })
  return (
    <div class="haggle">
      <Who s={s} name={h.customer} />
      <ol class="talk" aria-label="Talk">{(h.talk ?? [{ you: false, text: h.reply }]).slice(-5).map((t, i, all) => <li key={`${h.talk?.length}${i}`} class={`${t.you ? 'you' : 'them'} ${i === all.length - 1 ? 'latest' : ''}`}>{t.text}</li>)}</ol>
      <dl class="facts">
        <dt>Clue</dt><dd>{h.clue}</dd>
        <dt>Patience</dt><dd class={tint(h.patience, 3, 1)} aria-label={`${h.patience} left`}>{'●'.repeat(h.patience)}{'○'.repeat(Math.max(0, 3 - h.patience))}</dd>
        {selling && <><dt>You paid</dt><dd>{gold(paid)}</dd><dt>If you accept</dt><dd><b class={sign(h.offer - paid)}>{signed(h.offer - paid)}</b> profit</dd></>}
        <dt>Price tag</dt><dd>{gold(tag)}</dd>
        <dt>Market</dt><dd>about {gold(marketPrice(s, h.item))}{bonus > 0 && `, or ${gold(market)} for work this fine`}</dd>
        {h.bundle && <><dt>Added</dt><dd>{name(h.bundle)}</dd></>}
      </dl>
      <div class="row">
        <button class="primary" onClick={() => send({ type: 'haggleCounter', id: h.id, price: h.offer })}>{selling ? 'Accept' : 'Pay'} {gold(h.offer)}</button>
        <Draft label="Your price" value={price} set={setPrice} enter={counter} />
        <button onClick={counter}>Counter</button>
      </div>
      <div class="row">
        <button onClick={() => send({ type: 'haggleQuality', id: h.id })}>{selling ? 'Point out quality' : 'Point out flaws'}</button>
        <button onClick={() => send({ type: 'haggleRefuse', id: h.id })}>Refuse</button>
      </div>
      {selling && !h.bundle && extras.length > 0 && (
        <div class="row">
          <select aria-label="Item to add" value={extra} onChange={e => setExtra(e.currentTarget.value)}>
            <option value="">Add an item...</option>
            {extras.map(i => <option key={i.id} value={i.id}>{i.name} ({gold(marketPrice(s, i.id))})</option>)}
          </select>
          <button disabled={!extra} onClick={() => send({ type: 'haggleBundle', id: h.id, item: extra })}>Add to deal</button>
        </div>
      )}
      <p class="hint">{selling ? 'Out of patience, they settle at their last offer or leave.' : 'Out of patience, they leave.'}</p>
    </div>
  )
}
