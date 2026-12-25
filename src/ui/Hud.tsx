import { GRUMPY, moodName, openTalents } from '../sim/goblins'
import { Pic } from './Pic'
import { openChoices } from '../sim/choices'
import { advice } from '../sim/advice'
import { nextPayment } from '../sim/campaign'
import { appetite, cellarOpen, EFFECTS } from '../sim/cellar'
import { dailyBills } from '../sim/costs'
import { netByDay } from '../sim/reports'
import { clockOf, dayOf } from '../sim/state'
import type { GameState } from '../sim/types'
import { gold, left, name, sign, signed, tint } from './format'
import { awake, luckOf, marksNeeded } from '../sim/relics'
import { rivalOpen } from '../sim/rival'
import { seasonOf, SEASONS } from '../sim/seasons'
import { TownCorner } from './News'
import { open, setSpeed, togglePause, useUi } from './store'

export function TopBar({ s }: { s: GameState }) {
  const { speed } = useUi()
  const today = netByDay(s).at(-1)!.net
  return <header class="top">
    <div class="when"><b>Day {dayOf(s.tick)}</b> <small data-testid="season">{SEASONS[seasonOf(s)].name}</small> <span data-testid="clock">{clockOf(s.tick)}</span></div>
    <div class="speeds" role="group" aria-label="Speed">
      <button class={speed === 0 ? 'on' : ''} title="Space" onClick={togglePause}>{speed === 0 ? 'Stopped' : 'Stop'}</button>
      {([1, 2, 4] as const).map(x => <button key={x} class={speed === x ? 'on' : ''} onClick={() => setSpeed(x)}>{x}x</button>)}
    </div>
    <div class="stat"><span>Gold</span><b data-testid="gold" class={s.gold < 0 ? 'neg' : 'gold'}>{gold(s.gold)}</b></div>
    <div class="stat"><span>Profit today</span><b class={sign(today)}>{signed(today)}</b></div>
    <div class="stat"><span>Bills tonight</span><b class={s.gold < dailyBills(s) ? 'neg' : 'pos'} title="Green while you can pay them">{gold(dailyBills(s))}</b></div>
    <div class="stat"><span>Reputation</span><b class={tint(s.reputation, 60, 40)}>{Math.round(s.reputation)}</b></div>
    {s.campaign.debtLeft > 0 && <div class="stat"><span>Next debt payment</span><b class={s.gold >= nextPayment(s) ? 'pos' : ''}>{gold(nextPayment(s))}</b></div>}
    <button class="ledger" onClick={() => open({ kind: 'ledger' })}><kbd>Tab</kbd> Ledger</button>
  </header>
}

/** What you see while walking: hands, what E does, what just happened. */
export function Hud({ s }: { s: GameState }) {
  const { prompt, speed, held, guide, panel, captured } = useUi()
  const w = s.world!
  const waiting = w.customers.filter(c => c.state === 'queue').length
  const empty = w.shelves.flat().filter(x => !x).length
  const next = advice(s), bargains = w.rival.stalls.filter(b => b.left).length
  return <div class="hud">
    <TownCorner s={s} />
    <ol class="feed" aria-label="Shop log">{s.log.slice(-5).map((l, i) => <li key={`${s.log.length}-${i}`} class={l.tone}>{l.text}{l.amount !== undefined && <b class={l.amount < 0 ? 'neg' : 'pos'}> {signed(l.amount)}</b>}</li>)}</ol>
    <div class="centre">
      {speed === 0 && held === 0 && guide < 0 && <p class="stopped">Time is stopped. Click or press <kbd>Space</kbd> to go on.</p>}
      {speed > 0 && !captured && !panel && guide < 0 && <p class="stopped">Click to look around with the mouse.</p>}
      {prompt && !panel && <p class="prompt" data-testid="prompt"><kbd>E</kbd> {prompt}</p>}
      {w.hands && <p class="hands" data-testid="hands"><Pic item={w.hands.item} size={30} />Carrying {name(w.hands.item)} x{w.hands.qty} <small><kbd>Q</kbd> put down</small>{w.second && <span class="under">under it {name(w.second.item)} x{w.second.qty} <small><kbd>X</kbd> switch</small></span>}</p>}
    </div>
    <ul class="needs" aria-label="To do">
      {next && <li class={s.gold >= next.cost ? 'gold' : ''}>{next.id === 'debt' ? `${s.gold >= next.cost ? 'You can make' : 'Save for'} ${next.name}` : `${s.gold >= next.cost ? 'You can buy' : 'Save for'} ${next.name}`}: {gold(next.cost)}</li>}
      {openChoices(s).slice(0, 1).map(c => <li key={c.title} class="gold">Upgrades: choose {c.pair[0].name} or {c.pair[1].name}</li>)}
      {awake(w) && <li class="gold" data-testid="tally">Tally {w.relics.marks} / {marksNeeded(w)}{w.relics.embers > 0 && `, ${w.relics.embers} embers`}{luckOf(w) > 0 && `, luck ${luckOf(w)}`}</li>}
      {w.relics.places.some(p => !p.id) && Object.keys(w.relics.owned).length > w.relics.places.filter(p => p.id).length && <li>A free place in your display case</li>}
      {waiting > 0 && <li class="gold">{waiting} at the counter</li>}
      {w.crates.length > 0 && <li>{w.crates.length} {w.crates.length === 1 ? 'crate' : 'crates'} to carry in</li>}
      {w.deliveries.length > 0 && <li>{w.deliveries.length} {w.deliveries.length === 1 ? 'order' : 'orders'} on the way</li>}
      {w.helpers.filter(h => h.soul.ask).map(h => <li key={`${h.id}a`} class="gold">{h.name} wants a word</li>)}
      {w.helpers.filter(h => openTalents(h).length).slice(0, 2).map(h => <li key={`${h.id}t`} class="gold">{h.name} can learn a talent</li>)}
      {w.helpers.filter(h => h.kind === 'goblin' && h.soul.mood < GRUMPY).map(h => <li key={`${h.id}m`} class="neg">{h.name} is {moodName(h.soul.mood).toLowerCase()}</li>)}
      {w.helpers.filter(h => h.stopped).map(h => <li key={h.id} class="neg">{h.name} {h.stopped === 'coal' ? 'is out of coal' : 'is worn out'}</li>)}
      {w.effects.map(e => <li key={e.id} class={EFFECTS[e.id].good ? 'pos' : 'neg'}>{EFFECTS[e.id].name}: {EFFECTS[e.id].text.toLowerCase()}, {left(e.until - s.tick)}</li>)}
      {s.champions.filter(c => c.status === 'ready').map(c => <li key={c.id}>{c.name} is ready for a mission</li>)}
      {s.opportunities.length > 0 && <li>{s.opportunities.length} on the notice board</li>}
      {cellarOpen(s) && w.cellar.eaten < appetite(s) && (!w.cellar.history.length || w.hands) && <li>Something in the cellar is hungry</li>}
      {rivalOpen(s) && !w.rival.seen && <li>Read the prices down the street</li>}
      {bargains > 0 && <li>{bargains} {bargains === 1 ? 'bargain' : 'bargains'} at the market</li>}
      {empty > 0 && <li>{empty} empty shelf {empty === 1 ? 'space' : 'spaces'}</li>}
    </ul>
  </div>
}
