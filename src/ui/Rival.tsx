import { useState } from 'preact/hooks'
import { Pic } from './Pic'
import { byId, type Category, ITEMS } from '../sim/catalog'
import { classOf, TRADES } from '../sim/classes'
import { FOLK } from '../sim/folk'
import { wholesalePrice } from '../sim/market'
import { branchPay, buyoutPrice, fortune, loyal, RIVAL, rivalOpen, STALLS } from '../sim/rival'
import { listPrice } from '../sim/rules'
import { sellsToYou } from '../sim/shop'
import { dayOf } from '../sim/state'
import type { GameState } from '../sim/types'
import { onShelves } from '../sim/world'
import { Chart } from './Chart'
import { NumberField } from './fields'
import { gold, percent, tint } from './format'
import { close, hear, send, ui } from './store'
import { Only } from './Trades'

/** Their price for something, green when yours is lower. */
export function Theirs({ s, item }: { s: GameState; item: string }) {
  const p = s.world!.rival.seen?.tags[item]
  return p === undefined ? <small title="They do not sell this">none</small> : <b class={tint(p - listPrice(s, item), 1, -1)}>{gold(p)}</b>
}
const People = ({ s }: { s: GameState }) => { const n = s.world!.rival.won.length; return <><b class={tint(n, 4, 9)}>{n}</b> of {FOLK.length} townspeople shop there</> }

/** Standing at their counter, or before their price board. */
export function RivalMenu({ s }: { s: GameState }) {
  const r = s.world!.rival, price = buyoutPrice(s)
  if (!rivalOpen(s) || !r.seen) return null
  // What you sell yourself comes first: that is where they can hurt you.
  const both = ITEMS.filter(i => r.seen!.tags[i.id] !== undefined && onShelves(s, i.id) > 0), dearer = both.filter(i => r.seen!.tags[i.id] < listPrice(s, i.id)).length
  return <div class="menu" role="dialog" aria-label={RIVAL.name}><h3>{RIVAL.name}</h3>
    <p><People s={s} />. The shop is <b>{fortune(s)}</b>.</p>
    {r.seen.sale && <p class="neg">Sale: {r.seen.sale} {percent(RIVAL.sale)} off</p>}
    {both.length ? <>
      <p>They are cheaper on <b class={tint(dearer / both.length, 0.2, 0.6)}>{dearer}</b> of the {both.length} goods you both have out.</p>
      <table class="versus" aria-label="Prices compared"><thead><tr><th>Item</th><th>Theirs</th><th>Yours</th></tr></thead>
        <tbody>{both.map(i => <tr key={i.id}><td><Pic item={i.id} />{i.name}</td><td>{gold(r.seen!.tags[i.id])}</td><td><b class={tint(r.seen!.tags[i.id] - listPrice(s, i.id), 0, -1)}>{gold(listPrice(s, i.id))}</b></td></tr>)}</tbody></table>
    </> : <p class="hint">You have nothing on your shelves that they sell too.</p>}
    <p class="hint">The Prices page now shows these beside yours.</p>
    <div class="offer"><p>{RIVAL.keeper} would sell the shop for <b class={s.gold >= price ? 'pos' : 'neg'}>{gold(price)}</b>. Everyone comes back to you, and it pays you about <b class="pos">{gold(branchPay(s))}</b> each night.</p>
      <p class="hint">He asks less when he has little gold and few customers.</p>
      <button disabled={s.gold < price} onClick={() => { if (send({ type: 'buyOut' })) { hear('milestone'); close() } }}>Buy the shop for {gold(price)}</button></div>
    <button class="primary" onClick={close}>Leave</button></div>
}

export function StallMenu({ s, stall }: { s: GameState; stall: number }) {
  const b = s.world!.rival.stalls[stall], who = STALLS[stall]
  if (!b) return null
  const { name } = byId(b.item), usual = wholesalePrice(s, b.item), most = Math.min(b.left, Math.floor(s.gold / b.price))
  const buy = (qty: number) => { if (send({ type: 'buyStall', stall, qty }) && !s.world!.rival.stalls[stall].left) close() }
  return <div class="menu" role="dialog" aria-label={who.name}><h3>{who.name} <small>{who.keeper}</small></h3>
    {b.left ? <>
      <p class="bargain"><Pic item={b.item} size={72} /><span><b>{name}</b> <Only item={b.item} /> for <b>{gold(b.price)}</b> each, {b.left} left.</span></p>
      <p>{sellsToYou(s, b.item) ? 'Your supplier asks' : 'No supplier sells it to you yet. The usual price is'} {gold(usual)}, so you save <b class="pos">{percent(1 - b.price / usual)}</b>.</p>
      <div class="row">{[1, 5].filter(n => n < b.left).map(n => <button key={n} disabled={n > most} onClick={() => buy(n)}>Buy {n} for {gold(n * b.price)}</button>)}<button class="primary" disabled={b.left > most} onClick={() => buy(b.left)}>Buy all {b.left} for {gold(b.left * b.price)}</button></div>
      <p class="hint">A boy carries it to your yard in a moment. There is something new every morning.</p>
    </> : <p>Sold out. There will be something new tomorrow morning.</p>}
    <button onClick={close}>Leave</button></div>
}

/** Some achievements need a rival. Giving the shop away asks first. */
function HandBack() {
  const [sure, setSure] = useState(false)
  if (!sure) return <div class="row"><button onClick={() => setSure(true)}>Hand it back to Silas</button></div>
  return <><p>You get <b class="neg">nothing</b> for it and lose its nightly pay. {RIVAL.keeper} opens again in three days and competes with you as before.</p>
    <div class="row"><button class="primary" onClick={() => send({ type: 'handBack' })}>Yes, hand it back</button><button onClick={() => setSure(false)}>Keep it</button></div></>
}

/** Where things stand with them, on the Market page. */
export function RivalCard({ s }: { s: GameState }) {
  const r = s.world!.rival, day = dayOf(s.tick), full = ui.options.advanced
  if (r.bought !== null) return <section class="card" aria-label={RIVAL.name}><h3>{RIVAL.name} <small>yours since day {dayOf(r.bought)}</small></h3><p>It pays you about <b class="pos">{gold(branchPay(s))}</b> each night, more as your reputation grows.</p><HandBack /></section>
  if (day < r.opens) return day >= r.opens - 2 ? <section class="card" aria-label={RIVAL.name}><h3>{RIVAL.name} <small>opens on day {r.opens}</small></h3><p class="hint">Another shop, to the right of your door. People will compare prices.</p></section> : null
  const today = r.history.length
  return <section class="card" aria-label={RIVAL.name}><h3>{RIVAL.name} <small>down the street</small></h3>
    <p><People s={s} />, which costs you <b class={tint(1 - loyal(s), 0.05, 0.11)}>{percent(1 - loyal(s))}</b> of your visitors. The shop is <b>{fortune(s)}</b>.{r.sale && s.tick < r.sale.until && <> There is a sale on <b class="neg">{r.sale.kind}</b>.</>}</p>
    <p class="hint">People stay with you for fair prices, full shelves, goods made for their class, and being treated well. {r.seen ? `You last read their prices on day ${r.seen.day}.` : 'Walk to the right of your door to read their prices.'}</p>
    {full && r.won.length > 0 && <p><small>Over there: {r.won.map(n => `${n} (${TRADES[classOf(s, n)].name.toLowerCase()})`).join(', ')}</small></p>}
    {full && today > 1 && <Chart label="Townspeople who shop there" days={r.history.map((_, i) => day - today + 1 + i)} values={r.history} />}
  </section>
}

/** Keeping prices just below theirs needs someone to read the board every morning. */
export const canFollow = (s: GameState) => rivalOpen(s) && s.upgrades.includes('scout')
export const followed = (s: GameState, c: Category) => canFollow(s) && s.world!.rival.follow.includes(c)
export const FollowBox = ({ s, kind }: { s: GameState; kind: Category }) => canFollow(s)
  ? <label class="check" title={`Each morning this markup is set just below ${RIVAL.name}. Your own returns when you untick it.`}><input type="checkbox" aria-label={`Follow their ${kind}`} checked={followed(s, kind)} onChange={e => send({ type: 'setFollow', category: kind, on: e.currentTarget.checked })} /> Stay below rival</label> : null
export const FollowFloor = ({ s }: { s: GameState }) => canFollow(s)
  ? <label title={`When staying below ${RIVAL.name}, the markup is never set lower than this. They answer by going lower still, which empties their purse, and yours.`}>Never follow below, % <NumberField label="Lowest markup" width={46} value={s.world!.rival.floor} commit={t => send({ type: 'setFollowFloor', percent: t as never })} /></label> : null
