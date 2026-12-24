import { useState } from 'preact/hooks'
import { advice } from '../../sim/advice'
import { goalsOf, nextPayment } from '../../sim/campaign'
import { CATEGORIES } from '../../sim/catalog'
import { type Choice, madeChoices, openChoices } from '../../sim/choices'
import { dailyBills, interest, loanLimit, rent } from '../../sim/costs'
import { type Gain, gainOf, week } from '../../sim/gains'
import { ALL_UPGRADES, type ShopUpgrade } from '../../sim/shop'
import type { GameState } from '../../sim/types'
import { Draft } from '../fields'
import { forDays, gold, tint, title } from '../format'
import { send } from '../store'

const BRANCHES = {
  Shop: ['shelf2', 'supplier1', 'sign1', 'rack', 'basket', 'boots', 'lamps', 'cases', 'coach', 'charter'],
  Helpers: ['nook'],
  Workshop: ['workshop'],
  Luck: ['champion', 'board', 'chute'],
} as const
type Branch = keyof typeof BRANCHES
type Tab = Branch | 'Choices' | 'Debt and loan'
const byName = (id: string) => ALL_UPGRADES.find(u => u.id === id)!
const roots = new Set<string>(Object.values(BRANCHES).flat())
const after = (id: string) => ALL_UPGRADES.filter(u => u.after === id && !roots.has(u.id))
const family = (id: string): string[] => [id, ...after(id).flatMap(u => family(u.id))]
const members = (b: Branch) => BRANCHES[b].flatMap(family)
const branchOf = (id: string) => (Object.keys(BRANCHES) as Branch[]).find(b => members(b).includes(id))!

const early = (s: GameState, u: ShopUpgrade) => s.campaign.milestone < (u.milestone ?? 0)
const blocked = (s: GameState, u: ShopUpgrade) => early(s, u) || (!!u.after && !s.upgrades.includes(u.after))
/** What it changes in this shop, now and after. */
const Numbers = ({ gain }: { gain: Gain }) => <>{gain.changes.length > 0 && <dl class="change">{gain.changes.map(c => { const show = (n: number) => (Number.isInteger(n) ? gold(n) : n.toFixed(1)) + (c.unit === '%' ? '%' : c.unit ? ` ${c.unit}` : '')
  return <div key={c.label}><dt>{c.label}</dt><dd>{show(c.now)} <span aria-hidden="true">→</span><span class="unseen"> to </span> <b class={c.better ? 'pos' : 'neg'}>{show(c.then)}</b></dd></div> })}</dl>}
  {gain.days !== null && <p class="payback" title="From what you earned over the last seven days, if you can stock and serve for all of them">Pays for itself in about <b class={tint(gain.days, 7, 30)}>{forDays(gain.days)}</b></p>}</>

function Cry({ s }: { s: GameState }) {
  return <label class="cry">He shouts about <select aria-label="What the town crier shouts about" value={s.world!.cry ?? ''} onChange={e => send({ type: 'setCry', category: (e.currentTarget.value || null) as never })}><option value="">nothing special</option>{CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
}

function Card({ s, u, best, lately }: { s: GameState; u: ShopUpgrade; best: boolean; lately: ReturnType<typeof week> }) {
  const mine = s.upgrades.includes(u.id), shut = !mine && blocked(s, u), rich = s.gold >= u.cost
  return <article class={`upgrade ${mine ? 'mine' : shut ? 'shut' : rich ? 'ready' : ''} ${best ? 'best' : ''}`} aria-label={u.name}>
    <header><b>{u.name}</b>{best && <span class="tag">Best next</span>}</header>
    <p>{u.text}</p>
    {mine ? <>{u.id === 'crier' && <Cry s={s} />}<p class="pos">Owned</p></> : <>
      <Numbers gain={gainOf(s, u.id, u.cost, lately)} />
      {shut ? <p class="faint">{gold(u.cost)}, {early(s, u) ? `at debt milestone ${u.milestone}` : `after ${byName(u.after!).name}`}</p>
        : <button class={best ? 'primary' : ''} aria-label={`Buy ${u.name}`} disabled={!rich} title={rich ? undefined : `${gold(u.cost - s.gold)} gold short`} onClick={() => send({ type: 'upgrade', id: u.id })}>Buy for {gold(u.cost)}</button>}</>}
  </article>
}
function Tree({ s, id, best, lately }: { s: GameState; id: string; best?: string; lately: ReturnType<typeof week> }) {
  const next = after(id)
  return <li><Card s={s} u={byName(id)} best={best === id} lately={lately} />{next.length > 0 && <ul>{next.map(u => <Tree key={u.id} s={s} id={u.id} best={best} lately={lately} />)}</ul>}</li>
}

function Pick({ s, c, state }: { s: GameState; c: Choice; state: 'open' | 'later' | 'picked' | 'lost' }) {
  const [sure, setSure] = useState(false)
  return <article class={`upgrade ${{ open: 'ready', later: 'shut', picked: 'mine', lost: 'lost' }[state]}`} aria-label={c.name}>
    <header><b>{c.name}</b></header><p>{c.text}</p>
    {state === 'picked' ? <p class="pos">Yours</p> : state === 'lost' ? <p class="faint">Given up</p> : <><Numbers gain={gainOf(s, c.id)} />
      {state === 'open' && (sure ? <div class="row"><button class="primary" aria-label={`Keep ${c.name}`} onClick={() => send({ type: 'choose', id: c.id })}>Yes, for good</button><button onClick={() => setSure(false)}>Not yet</button></div>
        : <button aria-label={`Choose ${c.name}`} onClick={() => setSure(true)}>Choose</button>)}</>}
  </article>
}
function Choices({ s }: { s: GameState }) {
  return <><p class="hint">Every debt milestone lets you choose one of two, free of charge. You keep it for the rest of the game, and give up the other.</p>
    <div class="picks">{madeChoices(s).map(c => <section key={c.title} class="card" aria-label={c.title}><h3>{c.title} <small>{c.picked ? 'chosen' : c.open ? 'choose one' : `at debt milestone ${c.milestone}`}</small></h3>
      <div class="pair">{c.pair.map(p => <Pick key={p.id} s={s} c={p} state={c.picked ? (c.picked === p ? 'picked' : 'lost') : c.open ? 'open' : 'later'} />)}</div></section>)}</div></>
}

function Debt({ s }: { s: GameState }) {
  const [amount, setAmount] = useState(''), [sum, setSum] = useState('100')
  const due = nextPayment(s)
  const pay = () => send({ type: 'payDebt', amount: (amount || due) as never })
  return <div class="cards">
    <section class="card"><h3>Inherited debt</h3>{s.campaign.debtLeft ? <><p>Milestone {s.campaign.milestone + 1} of {goalsOf(s).length}: <b class={s.gold >= due ? 'pos' : 'neg'}>{gold(due)}</b> to go. Each one lets you make a choice for good, opens new upgrades and brings a trade contact, which lowers supplier prices. With Caravan suppliers it also opens rarer goods.</p>
      <div class="row"><Draft label="Amount to pay" value={amount} placeholder={String(due)} set={setAmount} enter={pay} /><button class="primary" onClick={pay}>Pay</button></div><p class="hint">{gold(s.campaign.debtLeft)} left in total. There is no deadline.</p></> : <p class="pos">Paid in full.</p>}</section>
    <section class="card"><h3>Loan</h3><p>You owe <b class={s.loan ? 'neg' : 'pos'}>{gold(s.loan)}</b> of up to {gold(loanLimit(s))}. Interest is 2% a day{s.loan ? `, ${gold(interest(s))} today` : ''}.</p>
      <div class="row"><Draft label="Loan amount" value={sum} set={setSum} /><button onClick={() => send({ type: 'takeLoan', amount: sum as never })}>Borrow</button><button disabled={!s.loan} onClick={() => send({ type: 'repayLoan', amount: sum as never })}>Repay</button></div></section>
    <section class="card"><h3>Every night</h3><p>Rent and upkeep: <b>{gold(rent(s))}</b>. With wages and interest: <b class={s.gold < dailyBills(s) ? 'neg' : 'pos'}>{gold(dailyBills(s))}</b>. If you are below zero gold for 5 days in a row, the shop closes.</p></section>
  </div>
}

export function Upgrades({ s }: { s: GameState }) {
  const waiting = openChoices(s).length
  const [tab, setTab] = useState<Tab>(waiting ? 'Choices' : 'Shop')
  const best = advice(s), lately = week(s), debt = best?.id === 'debt', goal = best && !debt ? branchOf(best.id) : null
  const tabs: [Tab, string][] = [
    ...(Object.keys(BRANCHES) as Branch[]).map((b): [Tab, string] => { const all = members(b); return [b, `${all.filter(id => s.upgrades.includes(id)).length} of ${all.length}`] }),
    ['Choices', waiting ? `${waiting} to make` : `${madeChoices(s).filter(c => c.picked).length} of 5`], ['Debt and loan', s.campaign.debtLeft ? gold(s.campaign.debtLeft) : 'paid']]
  return <div class="upgrades">
    <nav class="row" aria-label="Kinds of upgrades">{tabs.map(([t, note]) => <button key={t} class={tab === t ? 'on' : ''} aria-pressed={tab === t} onClick={() => setTab(t)}>{t} <small class={t === 'Choices' && waiting && tab !== t ? 'gold' : ''}>{note}</small></button>)}
      {best && <p class="bestnext">Best next: <button class="small" onClick={() => setTab(debt ? 'Debt and loan' : goal!)}>{debt ? 'Debt payment' : best.name}, {gold(best.cost)}</button></p>}</nav>
    {tab === 'Choices' ? <Choices s={s} /> : tab === 'Debt and loan' ? <Debt s={s} /> : <ul class="tree" aria-label={`${title(tab)} upgrades`}>{BRANCHES[tab].map(id => <Tree key={id} s={s} id={id} best={best?.id} lately={lately} />)}</ul>}
  </div>
}
