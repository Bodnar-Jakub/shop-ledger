import { useState } from 'preact/hooks'
import { MILESTONES, nextPayment } from '../../sim/campaign'
import { interest, loanLimit, rent } from '../../sim/costs'
import { SHOP_UPGRADES } from '../../sim/shop'
import type { GameState } from '../../sim/types'
import { Draft } from '../fields'
import { gold } from '../format'
import { send } from '../store'

export function Upgrades({ s }: { s: GameState }) {
  const [amount, setAmount] = useState(''), [sum, setSum] = useState('100')
  const due = nextPayment(s)
  const pay = () => send({ type: 'payDebt', amount: (amount || due) as never })
  return <div class="cards">
    <section class="card"><h3>Upgrades</h3><table aria-label="Upgrades"><tbody>{SHOP_UPGRADES.map(u => {
      const owned = s.upgrades.includes(u.id), locked = !!u.after && !s.upgrades.includes(u.after)
      return <tr key={u.id} class={owned || locked ? 'locked' : ''}><td class="text"><b>{u.name}</b><small>{u.text}</small></td><td>{owned ? 'Owned' : locked ? `After ${SHOP_UPGRADES.find(x => x.id === u.after)!.name}` : <button class="small" aria-label={`Buy ${u.name}`} disabled={u.cost > s.gold} onClick={() => send({ type: 'upgrade', id: u.id })}>{gold(u.cost)}</button>}</td></tr>
    })}</tbody></table></section>
    <div class="stack">
      <section class="card"><h3>Inherited debt</h3>{s.campaign.debtLeft ? <><p>Milestone {s.campaign.milestone + 1} of {MILESTONES.length}: <b>{gold(due)}</b> to go. Each one brings a trade contact, which lowers supplier prices. With Caravan suppliers it also opens rarer goods.</p>
        <div class="row"><Draft label="Amount to pay" value={amount} placeholder={String(due)} set={setAmount} enter={pay} /><button class="primary" onClick={pay}>Pay</button></div><p class="hint">{gold(s.campaign.debtLeft)} left in total. There is no deadline.</p></> : <p>Paid in full.</p>}</section>
      <section class="card"><h3>Loan</h3><p>You owe <b>{gold(s.loan)}</b> of up to {gold(loanLimit(s))}. Interest is 2% a day{s.loan ? `, ${gold(interest(s))} today` : ''}.</p>
        <div class="row"><Draft label="Loan amount" value={sum} set={setSum} /><button onClick={() => send({ type: 'takeLoan', amount: sum as never })}>Borrow</button><button disabled={!s.loan} onClick={() => send({ type: 'repayLoan', amount: sum as never })}>Repay</button></div></section>
      <section class="card"><h3>Every night</h3><p>Rent and upkeep: <b>{gold(rent(s))}</b>. If you are below zero gold for 5 days in a row, the shop closes.</p></section>
    </div>
  </div>
}
