import { type Standing, standings } from '../../sim/feats'
import type { GameState } from '../../sim/types'
import { gold } from '../format'

export function Achievements({ s }: { s: GameState }) {
  const all = standings(s), done = all.filter(x => x.day !== null).length
  const groups = new Map<string, Standing[]>()
  for (const x of all) groups.set(x.feat.group, [...(groups.get(x.feat.group) ?? []), x])
  return <>
    <div class="tools"><span>Earned <b class={done ? 'pos' : ''} data-testid="earned">{done} / {all.length}</b></span><Bar now={done} goal={all.length} label="All achievements" /></div>
    <div class="cards">{[...groups].map(([name, list]) => <section class="card" key={name}><h3>{name} <small>{list.filter(x => x.day !== null).length} of {list.length}</small></h3>
      <ul class="feats">{list.map(({ feat, now, day }) => <li key={feat.id} class={day !== null ? 'done' : ''}>
        <span class="mark" aria-hidden="true">{day !== null ? '★' : '☆'}</span>
        <span><b>{feat.name}</b><small>{feat.text}</small></span>
        {day !== null ? <small class="pos">Day {day}</small> : feat.goal > 1 ? <span class="progress"><small>{gold(Math.floor(now))} / {gold(feat.goal)}</small><Bar now={now} goal={feat.goal} label={feat.name} /></span> : <small>Not yet</small>}
      </li>)}</ul></section>)}</div>
  </>
}
const Bar = ({ now, goal, label }: { now: number; goal: number; label: string }) => <span class="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.floor(now)}><i style={{ width: `${(now / goal) * 100}%` }} /></span>
