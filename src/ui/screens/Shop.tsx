import { useState } from 'preact/hooks'
import { nextPayment, UPGRADES } from '../../sim/campaign'
import { byId, ITEMS } from '../../sim/catalog'
import type { Clerk } from '../../sim/clerks'
import { dailyBills, interest, loanLimit, rent } from '../../sim/costs'
import { marketPrice } from '../../sim/market'
import { profitBy } from '../../sim/reports'
import { available, avgCost } from '../../sim/stock'
import type { GameState } from '../../sim/types'
import { craftTime } from '../../sim/workshop'
import { Draft } from '../fields'
import { gold, left, name, percent } from '../format'
import { send } from '../store'

function Staff({ s }: { s: GameState }) {
  const week = new Map(profitBy(s, 'clerk', 7).map(r => [r.key, r.profit]))
  const line = (k: Clerk, action: 'hire' | 'fire') => (
    <tr key={k.id}><td class="text">{k.name}</td><td>{percent(k.skill)}</td><td>{k.wage}</td><td>{action === 'fire' ? gold(week.get(k.id) ?? 0) : ''}</td>
      <td>{action === 'fire'
        ? <button class="small" aria-label={`Dismiss ${k.name}`} onClick={() => send({ type: 'fireClerk', clerkId: k.id })}>Dismiss</button>
        : <button class="small" aria-label={`Hire ${k.name}`} onClick={() => send({ type: 'hireClerk', candidateId: k.id })}>Hire</button>}</td></tr>
  )
  return <section class="card"><h3>Clerks <small>{s.clerks.length} of {s.shop.clerkSlots} places</small></h3>
    <table aria-label="Clerks"><thead><tr><th class="text">Name</th><th>Skill</th><th>Wage</th><th>Profit 7d</th><th /></tr></thead>
      <tbody>{s.clerks.map(k => line(k, 'fire'))}<tr class="split"><td class="text" colSpan={5}>Looking for work</td></tr>{s.candidates.map(k => line(k, 'hire'))}</tbody></table>
    <p class="hint">Skilled clerks serve faster and hold out for better prices. New people apply every 3 days.</p>
  </section>
}

function Money({ s }: { s: GameState }) {
  const [debt, setDebt] = useState(''), [loan, setLoan] = useState('')
  const due = nextPayment(s)
  return <section class="card"><h3>Debt and bills</h3>
    <dl class="facts"><dt>Inherited debt</dt><dd>{gold(s.campaign.debtLeft)}</dd><dt>Next milestone</dt><dd>{due ? gold(due) : 'All paid'}</dd>
      <dt>Rent</dt><dd>{rent(s)} a day</dd><dt>Wages</dt><dd>{dailyBills(s) - rent(s) - interest(s)} a day</dd><dt>Loan</dt><dd>{gold(s.loan)} of {gold(loanLimit(s))}, interest {interest(s)} a day</dd></dl>
    {due > 0 && <div class="row"><button class="primary" disabled={due > s.gold} onClick={() => send({ type: 'payDebt', amount: due })}>Pay {gold(due)}</button><Draft label="Debt payment" placeholder="amount" value={debt} set={setDebt} /><button onClick={() => { if (send({ type: 'payDebt', amount: debt as never })) setDebt('') }}>Pay part</button></div>}
    <div class="row"><Draft label="Loan amount" placeholder="amount" value={loan} set={setLoan} /><button onClick={() => { if (send({ type: 'takeLoan', amount: loan as never })) setLoan('') }}>Borrow</button><button onClick={() => { if (send({ type: 'repayLoan', amount: loan as never })) setLoan('') }}>Repay</button></div>
    <p class="hint">Each milestone opens upgrades and brings a new trade contact.</p>
  </section>
}

function Upgrades({ s }: { s: GameState }) {
  const rows = UPGRADES.filter(u => !s.upgrades.includes(u.id))
  return <section class="card"><h3>Upgrades <small>{s.upgrades.length} of {UPGRADES.length} built</small></h3>
    <table aria-label="Upgrades"><tbody>{rows.map(u => {
      const lock = s.campaign.milestone < u.milestone ? `Milestone ${u.milestone}` : u.after && !s.upgrades.includes(u.after) ? `After ${UPGRADES.find(x => x.id === u.after)!.name}` : null
      return <tr key={u.id} class={lock ? 'locked' : ''}><td class="text"><b>{u.name}</b><small>{u.text}</small></td><td>{gold(u.cost)}</td><td>{lock ? <small>{lock}</small> : <button class="small" aria-label={`Buy ${u.name}`} disabled={u.cost > s.gold} onClick={() => send({ type: 'buyUpgrade', id: u.id })}>Buy</button>}</td></tr>
    })}{!rows.length && <tr><td class="text">Everything is built.</td></tr>}</tbody></table>
  </section>
}

function Workshop({ s }: { s: GameState }) {
  const [qty, setQty] = useState('1')
  if (!s.shop.workshop) return <section class="card"><h3>Workshop</h3><p class="hint">Build a workshop to craft goods from materials.</p></section>
  return <section class="card full"><h3>Workshop</h3>
    {s.crafting.length > 0 && <p class="summary">{s.crafting.map((j, i) => <span key={i}>{j.left} x {name(j.item)}{i === 0 && ` (next in ${left(j.doneAt - s.tick)})`}</span>)}</p>}
    <div class="tools"><label>Quantity <Draft label="Craft quantity" width={48} value={qty} set={setQty} /></label></div>
    <table aria-label="Recipes"><thead><tr><th class="text">Item</th><th class="text">Needs</th><th>Materials</th><th>Market</th><th>Time</th><th /></tr></thead><tbody>
      {ITEMS.filter(i => i.recipe).map(i => {
        const parts = Object.entries(i.recipe!)
        const cost = parts.reduce((a, [id, n]) => a + n * (avgCost(s, id) || byId(id).basePrice * 0.62), 0)
        return <tr key={i.id}><td class="text">{i.name}</td><td class="text">{parts.map(([id, n]) => <span key={id} class={available(s, id) < n ? 'part neg' : 'part'}>{n} {name(id)}</span>)}</td><td>{gold(cost)}</td><td>{gold(marketPrice(s, i.id))}</td><td>{left(craftTime(i.id))}</td><td><button class="small" aria-label={`Craft ${i.name}`} onClick={() => send({ type: 'queueCraft', item: i.id, qty: qty as never })}>Craft</button></td></tr>
      })}</tbody></table>
  </section>
}

export const Shop = ({ s }: { s: GameState }) => <div class="cards"><Money s={s} /><Staff s={s} /><Upgrades s={s} /><Workshop s={s} /></div>
