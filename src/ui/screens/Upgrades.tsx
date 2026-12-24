import { useState } from 'preact/hooks'
import { goalsOf, nextPayment } from '../../sim/campaign'
import { dailyBills, interest, loanLimit, rent } from '../../sim/costs'
import { ALL_UPGRADES, HELP_UPGRADES, LATE_UPGRADES, LUCK_UPGRADES, SHOP_UPGRADES, type ShopUpgrade } from '../../sim/shop'
import type { GameState } from '../../sim/types'
import { Draft } from '../fields'
import { gold } from '../format'
import { send, ui } from '../store'

function List({ s, title, all }: { s: GameState; title: string; all: ShopUpgrade[] }) {
  const owned = all.filter(u => s.upgrades.includes(u.id)).length, shown = ui.options.advanced ? all : all.filter(u => !s.upgrades.includes(u.id))
  return <section class="card"><h3>{title} <small>{owned} of {all.length} owned</small></h3>{!shown.length && <p class="pos">You own all of these.</p>}<table aria-label={title}><tbody>{shown.map(u => {
    const owned = s.upgrades.includes(u.id), early = s.campaign.milestone < (u.milestone ?? 0), locked = early || (!!u.after && !s.upgrades.includes(u.after))
    return <tr key={u.id} class={owned || locked ? 'locked' : ''}><td class="text"><b>{u.name}</b><small>{u.text}</small></td><td>{owned ? <span class="pos">Owned</span> : locked ? <small>{gold(u.cost)}, {early ? `at milestone ${u.milestone}` : `after ${ALL_UPGRADES.find(x => x.id === u.after)!.name}`}</small> : <button class="small" aria-label={`Buy ${u.name}`} disabled={u.cost > s.gold} onClick={() => send({ type: 'upgrade', id: u.id })}>{gold(u.cost)}</button>}</td></tr>
  })}</tbody></table></section>
}

export function Upgrades({ s }: { s: GameState }) {
  const [amount, setAmount] = useState(''), [sum, setSum] = useState('100')
  const due = nextPayment(s)
  const pay = () => send({ type: 'payDebt', amount: (amount || due) as never })
  return <div class="cards">
    <List s={s} title="Helpers and workshop" all={HELP_UPGRADES} />
    <List s={s} title="Shop" all={SHOP_UPGRADES} />
    <List s={s} title="Cellar, champion and deals" all={LUCK_UPGRADES} />
    <List s={s} title="Opened by debt milestones" all={LATE_UPGRADES} />
    <div class="stack">
      <section class="card"><h3>Inherited debt</h3>{s.campaign.debtLeft ? <><p>Milestone {s.campaign.milestone + 1} of {goalsOf(s).length}: <b class={s.gold >= due ? 'pos' : 'neg'}>{gold(due)}</b> to go. Each one opens new upgrades and brings a trade contact, which lowers supplier prices. With Caravan suppliers it also opens rarer goods.</p>
        <div class="row"><Draft label="Amount to pay" value={amount} placeholder={String(due)} set={setAmount} enter={pay} /><button class="primary" onClick={pay}>Pay</button></div><p class="hint">{gold(s.campaign.debtLeft)} left in total. There is no deadline.</p></> : <p class="pos">Paid in full.</p>}</section>
      <section class="card"><h3>Loan</h3><p>You owe <b class={s.loan ? 'neg' : 'pos'}>{gold(s.loan)}</b> of up to {gold(loanLimit(s))}. Interest is 2% a day{s.loan ? `, ${gold(interest(s))} today` : ''}.</p>
        <div class="row"><Draft label="Loan amount" value={sum} set={setSum} /><button onClick={() => send({ type: 'takeLoan', amount: sum as never })}>Borrow</button><button disabled={!s.loan} onClick={() => send({ type: 'repayLoan', amount: sum as never })}>Repay</button></div></section>
      <section class="card"><h3>Every night</h3><p>Rent and upkeep: <b>{gold(rent(s))}</b>. With wages and interest: <b class={s.gold < dailyBills(s) ? 'neg' : 'pos'}>{gold(dailyBills(s))}</b>. If you are below zero gold for 5 days in a row, the shop closes.</p></section>
    </div>
  </div>
}
