import type { Category } from '../sim/catalog'
import { coming, morning, NEWS, type News, newsFacts, newsMark, running } from '../sim/news'
import { DAY, dayOf } from '../sim/state'
import { RIVAL, rivalNews, rivalSale } from '../sim/rival'
import { isMarketDay, nightNews, phase } from '../sim/night'
import { calendar, seasonal, seasonFacts, type SeasonId, seasonNews, SEASONS, WARNING } from '../sim/seasons'
import type { GameState } from '../sim/types'
import { gold, left } from './format'
import { Lantern, NightCorner } from './Night'
import { useUi } from './store'

/** Small drawings for each kind of goods, and for news about the whole town. */
const DRAWN: Record<string, string> = {
  weapons: 'M19 3l2 2-9 10 2 2-1.5 1.5-2.6-2.6L6 20l-2-2 4.1-3.9L5.5 11.5 7 10l2 2z',
  armor: 'M12 2l8 3v6c0 5-3.3 9-8 11-4.7-2-8-6-8-11V5zm0 3.200L7 7v4c0 3.3 1.9 6 5 7.700z',
  potions: 'M9 2h6v2h-1v5l5 9a2.5 2.5 0 0 1-2.2 3.800H7.200A2.5 2.5 0 0 1 5 18l5-9V4H9zm1.6 10L8 17h8l-2.6-5z',
  food: 'M4 11c0-4 3.6-6 8-6s8 2 8 6c0 1.5-.8 2.3-2 2.600V19H6v-5.400C4.8 13.3 4 12.5 4 11zm5-2.5 1.5 3M13 8l1.5 3',
  materials: 'M3 9l12-4 6 3v4L9 16l-6-3zm0 6 6 3 12-4v3L9 21l-6-3z',
  curios: 'M7 3h10l4 6-9 12L3 9zm1.5 2L6 8.500h12L15.5 5zM8 10.500l4 7 4-7z',
  fair: 'M12 2l1 3 8 6v2h-1v8h-5v-6H9v6H4v-8H3v-2l8-6z',
  payday: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 3 1.8 3.9 4.2.5-3.1 2.9.8 4.200L12 15.400l-3.7 2.1.8-4.200L6 10.400l4.2-.5z',
  rain: 'M7 14a4 4 0 0 1-.5-8A6 6 0 0 1 18 7.5 3.3 3.3 0 0 1 17.5 14zm0 2h2l-1.5 5h-2zm5 0h2l-1.5 5h-2zm5 0h2l-1.5 5h-2z',
}
export const Icon = ({ id }: { id: string }) => <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d={DRAWN[NEWS[id].goods.length && id !== 'fair' ? NEWS[id].goods[0] : id]} /></svg>

const SEASON_DRAWN: Record<SeasonId, string> = {
  spring: 'M11 21v-8C6 13 3 10 3 5c5 0 8 2 9 6 1-3 4-5 9-5 0 5-3 8-8 8v7z',
  summer: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 1h2v4h-2zm0 18h2v4h-2zM1 11h4v2H1zm18 0h4v2h-4zM3.500 4.900l1.400-1.400 2.800 2.800-1.400 1.400zm12.800 12.800 1.400-1.400 2.800 2.800-1.400 1.400zM19.100 3.500l1.400 1.400-2.800 2.800-1.400-1.400zM6.300 16.300l1.400 1.400-2.800 2.800-1.400-1.400z',
  autumn: 'M20 3c1 9-2 15-9 15-1.500 0-2.700-.4-3.700-1L4 21l-1.500-1.500L6 15.500C3 9 9 4 20 3zm-4 4C12 8.500 9 11 7.500 14.500 11 12 14 10 16 7z',
  winter: 'M11 2h2v3.500l2-1.500 1 1.600-3 2.200v2.500l2.200-1.300.4-3.700 1.900.2-.3 2.500 3-1.700 1 1.700-3 1.800 2.300 1-.8 1.800-3.400-1.500L14 12l2.300 1.300 3.400-1.500.8 1.800-2.300 1 3 1.700-1 1.700-3-1.700.3 2.500-1.900.2-.4-3.700-2.200-1.300v2.500l3 2.200-1 1.600-2-1.500V22h-2v-3.200l-2 1.500-1-1.600 3-2.200V14l-2.200 1.300-.4 3.700-1.900-.2.3-2.500-3 1.700-1-1.700 3-1.700-2.300-1 .8-1.800 3.400 1.500L10 12l-2.300-1.300-3.400 1.500-.8-1.800 2.300-1-3-1.800 1-1.700 3 1.700-.3-2.500 1.900-.2.4 3.700L11 10V7.800L8 5.600 9 4l2 1.500z',
}
const SeasonIcon = ({ id }: { id: SeasonId }) => <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d={SEASON_DRAWN[id]} /></svg>
const SeasonFacts = ({ id, few }: { id: SeasonId; few?: boolean }) => <ul class="effects">{seasonFacts(id).slice(0, few ? 2 : 9).map(f => <li key={f.text} class={f.tone}>{f.text}</li>)}</ul>
const inDays = (n: number) => (n === 1 ? 'tomorrow' : `in ${n} days`)

const Coin = () => <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d={DRAWN.payday} /></svg>

const daysLeft = (s: GameState, n: News) => { const d = Math.ceil((n.endsAt - s.tick) / DAY); return d === 1 ? 'last day' : `${d} days left` }
export const Facts = ({ id, few }: { id: string; few?: boolean }) => <ul class="effects">{newsFacts(id).slice(0, few ? 2 : 9).map(f => <li key={f.text} class={f.tone}>{f.text}</li>)}</ul>

/** The corner of the screen that always says what is going on in town. */
export function TownCorner({ s }: { s: GameState }) {
  const now = running(s), soon = coming(s), sale = rivalSale(s), night = isMarketDay(dayOf(s.tick)) ? phase(s) !== 'over' : isMarketDay(dayOf(s.tick) + 1)
  const { next, left: days } = calendar(s), turning = days <= WARNING
  if (!now.length && !soon.length && !sale && !night && !turning) return null
  return <section class="town" aria-label="Town news">
    <NightCorner s={s} />
    {now.map(n => <article key={n.id} class={NEWS[n.id].mood}><Icon id={n.id} /><div><b>{NEWS[n.id].name}</b><Facts id={n.id} few /><small>{daysLeft(s, n)}</small></div><i style={{ width: `${(100 * (n.endsAt - s.tick)) / (n.endsAt - n.startsAt)}%` }} /></article>)}
    {soon.map(n => <article key={n.id} class="soon"><Icon id={n.id} /><div><b>Tomorrow: {NEWS[n.id].name}</b><Facts id={n.id} few /><small>starts in {left(n.startsAt - s.tick)}</small></div></article>)}
    {sale && <article class="bad"><Coin /><div><b>{RIVAL.name}: sale</b><ul class="effects"><li class="neg">Their {sale.kind} {Math.round(RIVAL.sale * 100)}% off</li></ul><small>{left(sale.until - s.tick)} left</small></div><i style={{ width: `${(100 * (sale.until - s.tick)) / (sale.until - sale.from)}%` }} /></article>}
    {turning && <article class="soon"><SeasonIcon id={next} /><div><b>{SEASONS[next].name} starts {inDays(days)}</b><SeasonFacts id={next} few /></div></article>}
  </section>
}

const outcome = (n: News) => (n.sold ? <>You sold {n.sold} for <b>{gold(n.earned)}</b> gold.</> : <>It passed your shop by.</>)

/** The crier's sheet, pinned up for a while each morning there is news. */
export function Crier({ s }: { s: GameState }) {
  const { crier, panel } = useUi()
  if (crier !== dayOf(s.tick) || panel) return null
  const { over, begun, soon } = morning(s), next = rivalNews(s), night = nightNews(s), turn = seasonNews(s), year = calendar(s)
  return <section class="crier" role="status" aria-label="Town crier">
    <header><span>Town crier</span><span>Day {crier}</span></header>
    {turn === 'begun' && <article><SeasonIcon id={year.id} /><div><h3>{SEASONS[year.id].name} is here</h3><p>{SEASONS[year.id].text}</p><SeasonFacts id={year.id} /></div></article>}
    {turn === 'soon' && <article class="soon"><SeasonIcon id={year.next} /><div><h3>{SEASONS[year.next].name} starts {inDays(year.left)}</h3><SeasonFacts id={year.next} /><p class="tip">{SEASONS[year.next].ready}</p></div></article>}
    {begun.map(n => <article key={n.id}><Icon id={n.id} /><div><h3>{NEWS[n.id].name}</h3><p>{NEWS[n.id].text}</p><Facts id={n.id} /></div></article>)}
    {soon.map(n => <article key={n.id} class="soon"><Icon id={n.id} /><div><h3>Tomorrow: {NEWS[n.id].name}</h3><p>{NEWS[n.id].rumour}</p><Facts id={n.id} /><p class="tip">{NEWS[n.id].tip}</p></div></article>)}
    {next && <article class="bad"><Coin /><div><h3>{next.title}</h3><p>{next.text}</p><p class="tip">{next.tip}</p></div></article>}
    {night && <article><Lantern /><div><h3>{night.title}</h3><p>{night.text}</p><p class="tip">{night.tip}</p></div></article>}
    {over.map(n => <p key={n.id} class="over"><b>{NEWS[n.id].name}</b> is over. {outcome(n)}</p>)}
  </section>
}

/** The season on the Market page: what it does now, and what the next one will do. */
export function SeasonCard({ s }: { s: GameState }) {
  const { id, next, left: days } = calendar(s)
  return <section class="townpage" aria-label="Season">
    <article class="card"><h3><SeasonIcon id={id} /> {SEASONS[id].name} <small>{days === 1 ? 'last day' : `${days} days left`}</small></h3><p>{SEASONS[id].text}</p><SeasonFacts id={id} /><p class="tip">{SEASONS[id].tip}</p></article>
    <article class="card soon"><h3><SeasonIcon id={next} /> {SEASONS[next].name} <small>starts {inDays(days)}</small></h3><SeasonFacts id={next} /><p class="tip">{days <= WARNING ? SEASONS[next].ready : `The crier warns you ${WARNING} days before it starts.`}</p></article>
  </section>
}

/** The town section of the Market page. */
export function TownPage({ s }: { s: GameState }) {
  const { options } = useUi(), now = running(s), soon = coming(s), past = [...s.world!.town.past].reverse()
  return <section class="townpage" aria-label="Town news">
    {now.map(n => <article key={n.id} class={`card ${NEWS[n.id].mood}`}><h3><Icon id={n.id} /> {NEWS[n.id].name} <small>{daysLeft(s, n)}</small></h3><p>{NEWS[n.id].text}</p><Facts id={n.id} /><p class="hint">{n.sold ? <>Sold so far: {n.sold} for <b class="pos">{gold(n.earned)}</b></> : 'Nothing sold because of it yet'}</p></article>)}
    {soon.map(n => <article key={n.id} class="card soon"><h3><Icon id={n.id} /> {NEWS[n.id].name} <small>starts tomorrow</small></h3><p>{NEWS[n.id].rumour}</p><Facts id={n.id} /><p class="tip">{NEWS[n.id].tip}</p></article>)}
    {!now.length && !soon.length && <article class="card"><h3>A quiet town</h3><p class="hint">No news today. The crier always tells you a day ahead, so there is time to prepare.</p></article>}
    {options.advanced && past.length > 0 && <article class="card"><h3>Lately</h3><ul class="contents">{past.slice(0, 5).map(n => <li key={`${n.id}${n.startsAt}`}><span>{NEWS[n.id].name} <small>day {dayOf(n.startsAt)}</small></span><span>{n.sold ? <>{n.sold} sold, <b class="pos">{gold(n.earned)}</b></> : <small>nothing sold</small>}</span></li>)}</ul></article>}
  </section>
}

/** A small arrow beside goods the news has moved, or else the season. */
export function Mark({ s, kind }: { s: GameState; kind: Category }) {
  const news = newsMark(s, kind), m = news || Math.sign(seasonal(s, 'price', kind) - 1), why = news ? 'Town news' : SEASONS[calendar(s).id].name
  return m ? <span class={`mark ${m > 0 ? 'pos' : 'down'}`} title={`${why}: ${m > 0 ? 'fetches more' : 'cheaper'} than usual`}>{m > 0 ? '▲' : '▼'}</span> : null
}
