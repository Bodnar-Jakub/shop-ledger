import { MILESTONES, nextPayment } from '../sim/campaign'
import { dailyBills } from '../sim/costs'
import { netByDay } from '../sim/reports'
import { clockOf, dayOf } from '../sim/state'
import type { GameState } from '../sim/types'
import { gold, signed } from './format'
import { setSpeed, show, togglePause, useUi } from './store'

export function TopBar({ s }: { s: GameState }) {
  const { speed } = useUi()
  const today = netByDay(s).at(-1)!.net
  const due = nextPayment(s)
  const goal = MILESTONES[s.campaign.milestone] ?? 0
  return (
    <header class="top">
      <div class="when"><b>Day {dayOf(s.tick)}</b> <span data-testid="clock">{clockOf(s.tick)}</span></div>
      <div class="speeds" role="group" aria-label="Speed">
        <button class={speed === 0 ? 'on' : ''} title="Space" onClick={togglePause}>{speed === 0 ? 'Paused' : 'Pause'}</button>
        {([1, 2, 4] as const).map(x => <button key={x} class={speed === x ? 'on' : ''} onClick={() => setSpeed(x)}>{x}x</button>)}
      </div>
      <div class="stat"><span>Gold</span><b data-testid="gold" class={s.gold < 0 ? 'neg' : 'gold'}>{gold(s.gold)}</b></div>
      <div class="stat"><span>Profit today</span><b class={today < 0 ? 'neg' : 'pos'}>{signed(today)}</b></div>
      <div class="stat"><span>Bills tonight</span><b>{gold(dailyBills(s))}</b></div>
      <div class="stat"><span>Reputation</span><b>{Math.round(s.reputation)}</b></div>
      <button class="goal" title="Open the Shop screen" onClick={() => show('Shop')}>
        {s.campaign.mode === 'endless' ? <span>Debt paid. Endless mode.</span> : <>
          <span>Milestone {s.campaign.milestone + 1} of 5: <b>{gold(due)}</b> to pay</span>
          <i class="bar"><i style={{ width: `${goal ? 100 * (1 - due / goal) : 100}%` }} /></i>
        </>}
      </button>
    </header>
  )
}
