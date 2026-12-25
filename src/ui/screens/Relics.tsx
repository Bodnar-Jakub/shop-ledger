import { useEffect, useState } from 'preact/hooks'
import { applyShop } from '../../sim/shop'
import { EMBER, LEVELS, luckOf, marksNeeded, MOST_EMBERS, OPENS_AT, PLACES, type Relic, relicOf, RELICS, RING } from '../../sim/relics'
import { DAY, dayOf } from '../../sim/state'
import type { GameState } from '../../sim/types'
import { gold } from '../format'
import { hear, send, ui } from '../store'

const SHARED: Record<string, string> = { marks: 'The tally', embers: 'Embers', luck: 'Luck' }
const Medal = ({ x }: { x: Relic }) => <span class="medal" aria-hidden="true" style={{ '--hue': (RELICS.indexOf(x) * 137) % 360 }}>{x.name.split(' ').at(-1)![0].toUpperCase()}</span>
const Level = ({ n }: { n: number }) => <span class="pips" role="img" aria-label={`Level ${n} of ${LEVELS}`}>{Array.from({ length: LEVELS }, (_, i) => <i key={i} class={i < n ? 'on' : ''} />)}</span>

export function Relics({ s }: { s: GameState }) {
  const r = s.world!.relics, [picked, setPicked] = useState<string | null>(null), today = dayOf(s.tick)
  // What was new stays marked while you look, and is old news after.
  useEffect(() => () => { if (ui.game?.world?.relics.fresh.length) applyShop(ui.game, { type: 'seenRelics' }) }, [])
  if (!r.open) return <div class="cards"><section class="card full"><h3>Relics</h3><p>Something is hidden behind the old ledgers. You will find it once you have made debt payment {OPENS_AT}.</p></section></div>
  const shown = new Set(r.places.map(p => p.id)), mine = RELICS.filter(x => r.owned[x.id]), cost = PLACES[r.places.length], any = r.places.some(p => p.id), luck = luckOf(s.world)
  const put = (place: number, id: string | null) => { if (send({ type: 'showRelic', place, id })) { hear('milestone'); setPicked(null) } }
  const earned = Object.entries(r.earned).filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1])
  return <div class="relics">
    <section class="card full"><h3>Your display case <small>{r.places.filter(p => p.id).length} of {r.places.length} places used</small></h3>
      <ol class="case">{r.places.map((p, i) => {
        const x = p.id ? relicOf(p.id)! : null, fixed = !!x && p.day === today
        return <li key={i} class={x ? 'full' : ''} aria-label={`Place ${i + 1}`}>{x ? <><Medal x={x} /><b>{x.name}</b><Level n={r.owned[x.id]} /><small>{x.text(x.by[r.owned[x.id] - 1])}</small>
          {fixed ? <small class="hint">Can be changed tomorrow</small> : <button class="small" aria-label={`Take out ${x.name}`} onClick={() => put(i, null)}>Take out</button>}</>
          : picked ? <button class="primary" onClick={() => put(i, picked)}>Put it here</button> : <small>Free place {i + 1}</small>}</li>
      })}
        {cost !== undefined && <li class="more"><small>Another place</small><button class="small" disabled={s.gold < cost} aria-label="Buy another place" onClick={() => { if (send({ type: 'buyPlace' })) hear('milestone') }}>{gold(cost)} gold</button></li>}</ol>
      <p class="hint">Their order can matter. A free place can be filled at any time, and what you put in stays until morning.</p>
      <dl class="meters"><div><dt>Tally <b data-testid="marks">{r.marks} / {marksNeeded(s.world)}</b></dt><dd>Each sale adds a mark. The sale that fills it rings it, and pays {RING * 100}% more.</dd></div>
        <div><dt>Embers <b data-testid="embers">{r.embers} / {MOST_EMBERS}</b></dt><dd>Each sale you make yourself burns one, if you have any, and pays {EMBER * 100}% more.</dd></div>
        <div><dt>Luck <b data-testid="luck">{luck}</b></dt><dd>The chance in 100 that a sale is lucky and pays double.</dd></div></dl>
      {!any && <p class="hint">None of these work while the case is empty.</p>}</section>
    {r.offers.length > 0 && <section class="card full rewards" aria-label="The relic dealer"><h3>The relic dealer <small>in town for {Math.ceil((DAY - (s.tick % DAY)) / 60)} more hours</small></h3>
      <ul>{r.offers.map(o => { const x = relicOf(o.id)!, level = (r.owned[o.id] ?? 0) + 1; return <li key={o.id}><span><b>{x.name}</b> <small>{level > 1 ? `You have it. This makes it level ${level}: ` : ''}{x.text(x.by[Math.min(LEVELS, level) - 1])}</small></span><span /><button class="primary" disabled={s.gold < o.price} aria-label={`Buy ${x.name}`} onClick={() => { if (send({ type: 'buyRelic', id: o.id })) hear('milestone') }}>{gold(o.price)} gold</button></li> })}</ul></section>}
    <section class="card full"><h3>Found <small data-testid="found">{mine.length} of {RELICS.length}</small></h3>
      <ul class="collection">{mine.map(x => { const n = r.owned[x.id]; return <li key={x.id} class={picked === x.id ? 'picked' : ''}><Medal x={x} /><span><b>{x.name}</b> <Level n={n} />{r.fresh.includes(x.id) && <em class="tabcount">New</em>}<small>{x.text(x.by[n - 1])}</small>{n < LEVELS && <small class="hint">Next level: {x.text(x.by[n])}</small>}</span>
        {shown.has(x.id) ? <small class="pos">On show</small> : <button class="small" aria-label={`Pick ${x.name}`} aria-pressed={picked === x.id} onClick={() => setPicked(picked === x.id ? null : x.id)}>{picked === x.id ? 'Picked' : 'Put on show'}</button>}</li> })}</ul>
      {picked && !r.places.some(p => !p.id) && <p class="hint">Take something out of the case first.</p>}
      <p class="hint">Relics turn up on missions, in the cellar, at the night market, at the counter and at the workbench. Each is as likely as any other. A second one of the same makes it stronger.</p></section>
    {earned.length > 0 && <section class="card full"><h3>What they have earned</h3><ul class="earnings">{earned.map(([id, n]) => <li key={id}><span>{SHARED[id] ?? relicOf(id)?.name}</span><b class="pos">{gold(Math.round(n))}</b></li>)}</ul></section>}
  </div>
}
