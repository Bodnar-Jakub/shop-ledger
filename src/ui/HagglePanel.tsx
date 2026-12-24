import { useEffect, useState } from 'preact/hooks'
import { ITEMS } from '../sim/catalog'
import { classOf, suits, TRADES } from '../sim/classes'
import { FRIEND, GRUDGE, readable, regularOf, temperOf } from '../sim/folk'
import type { Haggle, HaggleCommand } from '../sim/haggle'
import { marketPrice } from '../sim/market'
import { suggested, worthWith } from '../sim/shop'
import { available, avgCost } from '../sim/stock'
import type { GameState } from '../sim/types'
import { Draft } from './fields'
import { gold, name, percent, sign, signed, tint } from './format'
import { Pic } from './Pic'
import { notify, send as sendCommand } from './store'

/** Sends a move and, once the haggle is over, says how close to the limit it came. */
function haggling(s: GameState, h: Haggle) {
  return (c: HaggleCommand) => {
    if (!sendCommand(c)) return
    const r = s.haggleResults.find(x => x.id === h.id)
    if (!r) return
    if (!r.price) notify(c.type === 'haggleRefuse' ? 'You turned them down.' : `${r.customer} walked away. Their limit was ${gold(r.best)}.`, 'info')
    else notify(`Sold for ${gold(r.price)}. Their limit was ${gold(r.best)}, and the price tag said ${gold(r.clerkPrice)}.`, 'good')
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

/** The talk at the counter. In the 3D shop customers only ever buy; whoever sells to you is on the notice board. */
export function HagglePanel({ s, h }: { s: GameState; h: Haggle }) {
  const send = haggling(s, h)
  const bonus = s.world!.customers.find(c => c.haggle === h.id)?.fine[0] ?? 0
  const main = worthWith(s, h.item, bonus), worth = main + (h.bundle ? marketPrice(s, h.bundle) : 0)
  const paid = avgCost(s, h.item) + (h.bundle ? avgCost(s, h.bundle) : 0)
  const start = () => String(suggested(s, h, bonus))
  const [text, setText] = useState(start), [adding, setAdding] = useState(false)
  useEffect(() => { setText(start()); setAdding(false) }, [h.id, h.offer, h.bundle])
  const price = /^\d+$/.test(text.trim()) ? Number(text) : null, more = price !== null && price > h.offer
  const counter = () => { if (price !== null && !more) notify(`They already offer ${gold(h.offer)}. Accept it, or ask for more.`, 'info'); else send({ type: 'haggleCounter', id: h.id, price: text as never }) }
  const extras = ITEMS.filter(i => i.id !== h.item && (!h.buyer || suits(h.buyer, i.id)) && available(s, i.id) > 0 && marketPrice(s, i.id) <= marketPrice(s, h.item))
  // The scale runs a little past everything you know. It must never follow their limit, which would give it away.
  const known = [paid, h.offer, h.clerkPrice, worth], low = Math.max(1, Math.floor(Math.min(...known) * 0.85)), high = Math.ceil(Math.max(...known) * 1.25) + 1
  const at = (x: number) => ({ '--at': Math.min(1, Math.max(0, (x - low) / (high - low))) })
  const step = (by: number) => setText(String(Math.max(1, (price ?? h.offer) + by)))
  const over = price === null ? 0 : price / worth - 1
  const last = h.patience <= 1
  return (
    <div class="haggle">
      <header>
        <Pic item={h.item} size={64} />
        <div><h3>{h.customer} wants {name(h.item)}</h3><Who s={s} name={h.customer} /><p class="clue">{h.clue}.</p></div>
        <p class={`patience ${tint(h.patience, 3, 1)}`}><small>Patience</small><span role="img" aria-label={`${h.patience} left`}>{'●'.repeat(h.patience)}{'○'.repeat(Math.max(0, 3 - h.patience))}</span></p>
      </header>
      {adding
        ? <ul class="well extras" aria-label="Items to add">{extras.map(i => <li key={i.id}><button aria-label={`Add ${i.name} to the deal`} onClick={() => send({ type: 'haggleBundle', id: h.id, item: i.id })}><Pic item={i.id} size={30} /><span>{i.name}<small>worth {gold(marketPrice(s, i.id))}, you paid {gold(avgCost(s, i.id))}</small></span></button></li>)}</ul>
        : <div class="well"><ol class="talk" aria-label="Talk">{(h.talk ?? [{ you: false, text: h.reply }]).map((t, i, all) => <li key={`${h.id}${i}`} class={`${t.you ? 'you' : 'them'} ${i === all.length - 1 ? 'latest' : ''}`}>{t.text}</li>)}</ol></div>}
      <div class="marks">
        <div class="paid"><small>You paid</small><b>{gold(paid)}</b></div>
        <button class="theirs" title="Set your price to this" onClick={() => setText(String(h.offer))}><small>They offer</small><b>{gold(h.offer)}</b></button>
        <button class="tag" title="Set your price to this" onClick={() => setText(String(h.clerkPrice))}><small>Price tag</small><b>{gold(h.clerkPrice)}</b></button>
        <button class="worth" title={bonus > 0 ? `The market pays ${gold(marketPrice(s, h.item))}, and more for work this fine` : 'Set your price to this'} onClick={() => setText(String(worth))}><small>{bonus > 0 ? 'Worth, fine work' : 'Market'}</small><b>{gold(worth)}</b></button>
      </div>
      <div class="scale">
        <i class="loss" style={at(paid)} />
        {([['paid', paid], ['theirs', h.offer], ['tag', h.clerkPrice], ['worth', worth]] as const).map(([k, x]) => <i key={k} class={`tick ${k}`} style={at(x)} />)}
        <input type="range" aria-label="Price slider" min={low} max={high} step={1} value={price ?? h.offer} onInput={e => setText(e.currentTarget.value)} />
      </div>
      <div class="ask">
        <button aria-label="One less" onClick={() => step(-1)}>−</button>
        <Draft label="Your price" width={104} value={text} set={setText} enter={counter} />
        <button aria-label="One more" onClick={() => step(1)}>+</button>
        <p data-testid="ask">{price === null ? 'Type a whole number.' : <><b class={sign(price - paid)}>{signed(price - paid)}</b> profit, {Math.round(over * 100) === 0 ? 'the market price' : `${percent(Math.abs(over))} ${over > 0 ? 'over' : 'under'} market`}</>}</p>
      </div>
      <div class="moves">
        <button class="primary" onClick={() => send({ type: 'haggleCounter', id: h.id, price: h.offer })}>Accept {gold(h.offer)}<small>{signed(h.offer - paid)} profit</small></button>
        <button class="bid" disabled={price !== null && !more} onClick={counter}>Counter{more && ` ${gold(price)}`}<small>{price !== null && !more ? 'Ask for more than they offer' : last ? 'Your last word: they take it or leave' : 'Takes patience if they say no'}</small></button>
      </div>
      <div class="row also">
        <button onClick={() => send({ type: 'haggleQuality', id: h.id })}>Point out quality</button>
        {h.bundle ? <span class="added"><Pic item={h.bundle} />{name(h.bundle)} added</span>
          : extras.length > 0 && <button class={adding ? 'on' : ''} aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? 'Back to the talk' : 'Add an item'}</button>}
        <button class="refuse" onClick={() => send({ type: 'haggleRefuse', id: h.id })}>Refuse</button>
      </div>
      <p class={`hint ${last ? 'warn' : ''}`}>{last ? 'Their patience is nearly gone. After your next move they settle or leave.' : 'Haggling takes patience. Esc steps away, and they wait a little.'}</p>
    </div>
  )
}
