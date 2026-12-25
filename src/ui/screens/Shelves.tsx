import { Pic } from '../Pic'
import { ITEMS } from '../../sim/catalog'
import { sellsToYou } from '../../sim/shop'
import { holds, KINDS, misplaced, planned, REFIT_COST, shownBy, SLOTS, type Stand, STANDS, takes, WIDE, WIDEN_COST } from '../../sim/stands'
import type { GameState } from '../../sim/types'
import { inStore } from '../../sim/world'
import { NumberField } from '../fields'
import { gold, name, percent } from '../format'
import { send, ui } from '../store'
import { Only } from '../Trades'

/** Places as you see them in the shop: top board first, left to right. */
const seen = (n: number) => (n > SLOTS ? [2, 3, 7, 0, 1, 6, 4, 5, 8] : [2, 3, 0, 1, 4, 5])
/** What could stand here: anything you can get, own, or already planned. */
const choices = (s: GameState, st: Stand) => ITEMS.filter(i => takes(st, i.id) && (sellsToYou(s, i.id) || s.stock[i.id]?.qty || planned(s.world!, i.id)))

function Place({ s, shelf, slot }: { s: GameState; shelf: number; slot: number }) {
  const w = s.world!, st = w.stands[shelf], pile = w.shelves[shelf][slot], plan = st.plan[slot], label = `shelf ${shelf + 1}, place ${slot + 1}`
  const set = (item: string | null, keep?: unknown) => send({ type: 'setPlace', shelf, slot, item, keep: keep as never })
  return <li class={plan ? 'planned' : ''}>
    <span>{pile ? <><Pic item={pile.item} /><b>{name(pile.item)}</b> {pile.qty} of {holds(st)}</> : <span class="faint">Empty</span>}</span>
    <select aria-label={`Goods for ${label}`} value={plan?.item ?? ''} onChange={e => set(e.currentTarget.value || null)}>
      <option value="">Anything</option>{choices(s, st).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
    </select>
    {plan && <span class="keep">Keep <NumberField label={`Keep at ${label}`} width={38} value={plan.keep} commit={t => set(plan.item, t)} />{ui.options.advanced ? <small>{inStore(s, plan.item)} in store</small> : !inStore(s, plan.item) && <small>none in store</small>}</span>}
    {plan && <Only item={plan.item} />}
    {misplaced(w, shelf, slot) && <small class="neg">Something else stands here</small>}
  </li>
}

export function Shelves({ s }: { s: GameState }) {
  const w = s.world!
  return <>
    <p class="hint">Choose what belongs in a place. It stays free for those goods, and helpers who carry refill it once half is gone. Furniture made for one kind of goods takes only that kind, holds {holds({ kind: 'case', plan: [] })} in a place instead of {holds({ kind: 'plain', plan: [] })}, and customers accept about {percent(shownBy(w) - 1)} more for what stands there. It costs {gold(REFIT_COST)}, and a plain shelf nothing. Goods that no longer fit go to the storeroom.</p>
    <div class="cards">{w.shelves.map((slots, i) => { const st = w.stands[i]
      return <section key={i} class="card" aria-label={`Shelf ${i + 1}`}><h3>Shelf {i + 1} <small>{STANDS[st.kind].name}</small></h3>
        <ol class={`places ${slots.length > SLOTS ? 'wide' : ''}`}>{seen(slots.length).map(k => <Place key={k} s={s} shelf={i} slot={k} />)}</ol>
        <div class="row"><button class="small" disabled={!slots.some(Boolean)} onClick={() => send({ type: 'planAsIs', shelf: i })}>Plan as it stands</button><button class="small" disabled={!st.plan.some(Boolean)} onClick={() => send({ type: 'clearPlan', shelf: i })}>Clear plan</button>
          {slots.length < WIDE ? <button class="small" disabled={s.gold < WIDEN_COST} title="+3 rent a night" onClick={() => send({ type: 'widen', shelf: i })}>{WIDE - SLOTS} more places for {gold(WIDEN_COST)}</button> : <small>{WIDE} places, the most there is</small>}</div>
        <div class="row kinds" role="group" aria-label={`Furniture for shelf ${i + 1}`}>{KINDS.map(k => <button key={k} class={`small ${k === st.kind ? 'on' : ''}`} aria-pressed={k === st.kind} title={STANDS[k].text} disabled={k !== st.kind && k !== 'plain' && s.gold < REFIT_COST} onClick={() => k !== st.kind && send({ type: 'refit', shelf: i, kind: k })}>{STANDS[k].name}</button>)}</div>
        <p class="hint">{STANDS[st.kind].text}.</p>
      </section> })}</div>
  </>
}
