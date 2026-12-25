import { useState } from 'preact/hooks'
import { byId, ITEMS } from '../sim/catalog'
import { buzz, isMarketDay, mostBuzz, NIGHT, type NightResult, nextMarket, nightPrice, nightRent, nightRoom, nightTakers, onStall, phase, purses, sought, spare, stallRoom, waitingAt } from '../sim/night'
import { avgCost } from '../sim/stock'
import { DAY, dayOf } from '../sim/state'
import type { GameState } from '../sim/types'
import { Chart } from './Chart'
import { NumberField } from './fields'
import { forDays, gold, left, name, percent, sign, signed, tint } from './format'
import { Pic } from './Pic'
import { close, open, send, ui } from './store'

export const Lantern = () => <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M11 1h2v3h3l1.500 3c1.700 1.600 2.500 3.500 2.500 5.500s-.8 3.900-2.500 5.500L16 21h-3v2h-2v-2H8l-1.500-3C4.800 16.400 4 14.500 4 12.500S4.800 8.600 6.500 7L8 4h3zm1 7c-1.800 2-3 3.300-3 5a3 3 0 0 0 6 0c0-1.700-1.200-3-3-5z" /></svg>
const pays = (x: number) => tint(x, 0.6, 0.35)
const kinds = (s: GameState, day = nextMarket(s)) => sought(s, day).join(' and ')
const ends = (s: GameState) => left(NIGHT.closes - (s.tick % DAY)), starts = (s: GameState) => left(NIGHT.opens - (s.tick % DAY))
const Auto = ({ s }: { s: GameState }) => <label class="check" title="At 16:00 on market days the goblin rents the stall and fills it from the storeroom, if there is enough gold and stock"><input type="checkbox" checked={s.world!.night.auto} onChange={e => send({ type: 'setNightAuto', on: e.currentTarget.checked })} /> Let the goblin rent and fill it every time</label>

/** Everything about your stall in one window: rent it, set the price, choose what to bring. */
export function NightMenu({ s }: { s: GameState }) {
  const [all, setAll] = useState(false)
  const n = s.world!.night, t = n.stall, now = phase(s), rent = nightRent(s), [low, high] = purses(s), hot = sought(s, nextMarket(s))
  if (now === 'none' || now === 'over') return null
  const head = <><h3><Lantern /> Your stall at the night market <small>{now === 'open' ? `closes in ${ends(s)}` : `opens in ${starts(s)}`}</small></h3>
    <p>Most come for <b class="gold">{kinds(s)}</b>. Half of them carry between <b>{low}</b> and <b>{high}</b> gold. Anyone may buy goods made for one class.</p></>
  if (!t) return <div class="menu middle nightstall" role="dialog" aria-label="Night market stall">{head}
    <p>You may bring {stallRoom(s)} goods. Selling them yourself pays best: every sale in a row adds {percent(NIGHT.buzz)} to the next, up to {percent(mostBuzz(s))}. A goblin comes with the stall and sells when you are slow or away, for {percent(NIGHT.cut)} of the price.</p>
    <div class="row"><button class="primary" disabled={s.gold < rent} onClick={() => send({ type: 'rentNight' })}>Rent the stall for {gold(rent)}</button><button onClick={close}>Leave</button></div><Auto s={s} /></div>
  const room = Math.max(0, nightRoom(s, t)), of = (id: string) => hot.includes(byId(id).category)
  const list = ITEMS.filter(i => spare(s, i.id) > 0).sort((a, b) => Number(of(b.id)) - Number(of(a.id)) || nightTakers(s, b.id) * nightPrice(s, b.id) - nightTakers(s, a.id) * nightPrice(s, a.id)), few = all ? list : list.slice(0, 8)
  const each = (id: string) => nightPrice(s, id) - avgCost(s, id)
  const figures = (id: string) => <><td>{gold(nightPrice(s, id))}</td><td class={tint(each(id), 1, -1)}>{signed(each(id))}</td><td><b class={pays(nightTakers(s, id))}>{percent(nightTakers(s, id))}</b></td></>
  const headings = (last: string) => <thead><tr><th>Item</th><th>{last}</th><th>Price</th><th>Profit each</th><th title="Of those who come for this kind: about how many would accept the price and have the gold for one">Would buy</th><th /></tr></thead>
  return <div class="menu middle nightstall" role="dialog" aria-label="Night market stall">{head}
    <div class="row markup"><span>Price over market</span><span class="stepper"><button aria-label="Lower the stall price" disabled={n.markup < 5} onClick={() => send({ type: 'setNightPrice', percent: n.markup - 5 })}>−</button><NumberField label="Stall price over market" width={46} value={n.markup} commit={x => send({ type: 'setNightPrice', percent: x as never })} /><button aria-label="Raise the stall price" disabled={n.markup > 145} onClick={() => send({ type: 'setNightPrice', percent: n.markup + 5 })}>+</button></span><span>%</span>
      <span class="space">{room ? <>Room for <b>{room}</b> more</> : 'The stall is full'}</span></div>
    <table class="versus" aria-label="On your stall">{headings('There')}<tbody>
      {t.goods.filter(p => p.qty).map(p => <tr key={p.item}><td><Pic item={p.item} />{name(p.item)}</td><td>{p.qty}</td>{figures(p.item)}<td><button class="small" aria-label={`Take back ${name(p.item)}`} onClick={() => send({ type: 'unstockNight', item: p.item })}>Take back</button></td></tr>)}
      {!onStall(t) && <tr><td colSpan={6} class="faint">{t.sold.length ? 'Everything is sold' : 'Nothing yet'}</td></tr>}</tbody></table>
    <h4>In your storeroom and yard</h4>
    {list.length ? <table class="versus" aria-label="To bring">{headings('Have')}<tbody>
      {few.map(i => { const have = spare(s, i.id), most = Math.min(have, room); return <tr key={i.id}><td><Pic item={i.id} />{i.name}{of(i.id) && <small class="gold"> wanted</small>}</td><td>{have}</td>{figures(i.id)}<td class="bring">{[1, 5].map(q => <button key={q} class="small" disabled={q > most} aria-label={`Bring ${q} ${i.name}`} onClick={() => send({ type: 'stockNight', item: i.id, qty: q })}>+{q}</button>)}<button class="small" disabled={!most} aria-label={`Bring all ${i.name}`} onClick={() => send({ type: 'stockNight', item: i.id, qty: most })}>All</button></td></tr> })}</tbody></table>
      : <p class="hint">Nothing to bring. Goods on shelves stay there, so order some or take them down.</p>}
    {list.length > 8 && <button class="small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
    {list.length > 0 && room > list.reduce((x, i) => x + spare(s, i.id), 0) && <p class="hint">That will not fill the stall. Goods on shelves stay there, but what you order can be brought as soon as it is in the yard.</p>}
    <div class="row"><button class="primary" disabled={!room || !list.length} onClick={() => send({ type: 'fillNight' })}>Fill it for me</button><button onClick={close}>{now === 'open' ? 'Back to selling' : 'Done'}</button><Auto s={s} /></div></div>
}

const total = (r: NightResult) => r.sold.reduce((a, x) => a + x.qty, 0)
/** Shown once the lanterns go out. */
export function NightOver({ s }: { s: GameState }) {
  const n = s.world!.night, r = n.past.at(-1)
  if (!r) return null
  const m = r.missed, record = r.before === null || r.profit > r.before, sold = [...r.sold].sort((a, b) => b.earned - a.earned)
  const why: [number, string][] = [[m.none, 'found nothing they were after'], [m.dear, 'found it too expensive'], [m.poor, 'had too little gold with them'], [m.full, 'saw no room at your stall'], [m.tired, 'grew tired of waiting']]
  return <div class="menu middle nightstall" role="dialog" aria-label="Night market results"><h3><Lantern /> The lanterns go out <small>day {r.day}</small></h3>
    <p class="verdict"><b class={sign(r.profit)}>{signed(r.profit)}</b><span>{r.before === null ? 'Your first night market. This is the one to beat.' : record ? <b class="pos">Your best night yet. It was {gold(r.before)}.</b> : <>Your best is {gold(n.best!.profit)}, on day {n.best!.day}.</>}</span></p>
    <dl class="facts"><dt>Earned</dt><dd class="pos">{gold(r.earned)}</dd><dt>What the goods cost you</dt><dd>{gold(r.cost)}</dd><dt>Rent</dt><dd>{gold(r.rent)}</dd><dt>Sales</dt><dd>{r.mine} by you, {r.theirs} by the goblin</dd><dt>Most in a row</dt><dd>{r.top}</dd>{r.left > 0 && <><dt>Back in the storeroom</dt><dd>{r.left}</dd></>}</dl>
    {sold.length > 0 && <table class="versus" aria-label="Sold tonight"><thead><tr><th>{total(r)} sold</th><th>Sold</th><th>Earned</th><th>Profit</th></tr></thead><tbody>{sold.map(x => <tr key={x.item}><td><Pic item={x.item} />{name(x.item)}</td><td>{x.qty}</td><td>{gold(x.earned)}</td><td class={sign(x.earned - x.cost)}>{signed(x.earned - x.cost)}</td></tr>)}</tbody></table>}
    {why.some(([k]) => k) && <p class="hint">Of those who walked on, {why.filter(([k]) => k).map(([k, text]) => `${k} ${text}`).join(', ')}.</p>}
    <div class="row"><button class="primary" onClick={close}>Good night</button></div></div>
}

/** On the Market page. */
export function NightCard({ s }: { s: GameState }) {
  const n = s.world!.night, now = phase(s), next = nextMarket(s), away = next - dayOf(s.tick), t = n.stall, past = n.past
  return <section class="card" aria-label="Night market"><h3><Lantern /> Night market <small>{now === 'open' ? `open now, closes in ${ends(s)}` : away ? `in ${forDays(away)}, on day ${next}` : `tonight, opens in ${starts(s)}`}</small></h3>
    <p>Most will come for <b class="gold">{kinds(s, next)}</b>. {t ? <>Your stall holds <b>{onStall(t)}</b> of {stallRoom(s)}.</> : away ? `Keep some in the storeroom. A stall costs ${gold(nightRent(s))}.` : ''}</p>
    {!away && <div class="row"><button class="primary" onClick={() => { close(); open({ kind: 'night' }) }}>{t ? 'Look after your stall' : `Rent a stall for ${gold(nightRent(s))}`}</button></div>}
    <Auto s={s} />
    {n.best && <p class="hint">{n.held === 1 ? 'One evening' : `${n.held} evenings`} so far. Your best made <b class={sign(n.best.profit)}>{gold(n.best.profit)}</b>, on day {n.best.day}.</p>}
    {ui.options.advanced && past.length > 1 && <Chart label="Profit at the night market" days={past.map(r => r.day)} values={past.map(r => r.profit)} />}
  </section>
}

/** In the corner of the screen, on the day and the day before. */
export function NightCorner({ s }: { s: GameState }) {
  const now = phase(s), t = s.world!.night.stall, day = dayOf(s.tick)
  if (now === 'over' || (now === 'none' && !isMarketDay(day + 1))) return null
  if (now === 'none') return <article class="soon market"><Lantern /><div><b>Tomorrow: night market</b><small>They come for {kinds(s)}</small></div></article>
  const wait = waitingAt(t).length
  return <article class="good market"><Lantern /><div><b>Night market</b>
    {now === 'before' ? <small>They come for {kinds(s)}. Opens in {starts(s)}. {t ? `${onStall(t)} of ${stallRoom(s)} on your stall` : 'You have no stall'}</small>
      : t ? <><ul class="effects"><li>{wait ? <b class="gold">{wait} waiting</b> : 'Nobody waiting'}, {onStall(t)} left</li>{t.rush > 0 && <li class="pos">{t.rush} in a row: +{percent(buzz(s, t))}</li>}</ul><small>Earned {gold(t.sold.reduce((a, r) => a + r.earned, 0))}. Closes in {ends(s)}</small></>
        : <small>You have no stall. Closes in {ends(s)}</small>}
  </div>{now === 'open' && <i style={{ width: `${(100 * (NIGHT.closes - (s.tick % DAY))) / (NIGHT.closes - NIGHT.opens)}%` }} />}</article>
}
