import { isOff, isStrong, loadOf, openTalents, slipOf } from '../../sim/goblins'
import { GoblinCard, MoodName } from '../Goblin'
import { Pic } from '../Pic'
import { useState } from 'preact/hooks'
import type { Category } from '../../sim/catalog'
import { PARTS_COST, RECIPES } from '../../sim/craft'
import { bedsUsed, BODIES, BODY, bodyOf, golemsOf, type Helper, helperStats, HIRE_FEE, type Job, jobLocked, JOBS, LIGHT, NIGHT_PARTS, paceOf, plinths, QUIRKS, short } from '../../sim/helpers'
import type { GameState } from '../../sim/types'
import { NumberField } from '../fields'
import { wageOf } from '../../sim/costs'
import { Kinds } from '../Kinds'
import { gold, name, sign, signed, tint } from '../format'
import { send } from '../store'
import { type Column, Table } from '../Table'

const TITLES: Record<Helper['job'], string> = { carry: 'Carry and shelve', counter: 'Counter', craft: 'Craft', repair: 'Mend golems', guard: 'Guard the door', any: "Overseer's choice", rest: 'Rest' }
/** Metres per second at normal speed. */
const speed = (s: GameState, h: Helper) => (paceOf(s, h) * 1.5).toFixed(1)

const Speed = ({ s, h }: { s: GameState; h: Helper }) => <span class={tint(paceOf(s, h) * 1.5, 3.2, 2.2)}>{speed(s, h)}</span>
const Load = ({ s, h }: { s: GameState; h: Helper }) => <span class={tint(loadOf(s, h), 8, 3)}>{loadOf(s, h)}</span>
/** Chance of a mistake at the job they are on. */
const mistakes = (h: Helper) => slipOf(h, h.job === 'any' || h.job === 'rest' || h.job === 'guard' ? 'carry' : h.job)
const Mistakes = ({ h }: { h: Helper }) => <span class={tint(mistakes(h), 0.015, 0.06)}>{mistakes(h) ? `${(mistakes(h) * 100).toFixed(1)}%` : 'Never'}</span>

export function Helpers({ s }: { s: GameState }) {
  const [sure, setSure] = useState('')
  const [kind, setKind] = useState<Category | null>(null)
  const w = s.world!, has = (id: string) => s.upgrades.includes(id), full = bedsUsed(s) >= w.slots, stood = golemsOf(s).length, stands = plinths(s), goblins = w.helpers.filter(h => h.kind === 'goblin')
  const stats = new Map(w.helpers.map(h => [h.id, helperStats(s, h)])), st = (h: Helper) => stats.get(h.id)!
  const doing = (h: Helper) => h.stopped === 'coal' ? <span class="neg">Out of coal</span> : h.stopped === 'worn' ? <span class="neg">Worn out</span> : h.kind === 'golem' ? <><span class={tint(h.wear, 20, 50)}>{Math.round(h.wear)}% worn</span>{isStrong(s, h) && <small class="pos" style="display:block">Strong today</small>}</> : isOff(s, h) ? <span>Day off</span> : <MoodName h={h} />
  const columns: Column<Helper>[] = [
    { id: 'name', label: 'Name', text: true, value: h => h.name, show: h => <><b>{h.name}</b><small>{h.kind === 'golem' ? `Golem, ${bodyOf(h)}` : `Goblin, ${QUIRKS[h.quirk].name.toLowerCase()}`}</small></> },
    { id: 'job', label: 'Job', text: true, value: h => h.job, show: h => <select style="max-width:170px" title="Locked jobs open on the Upgrades page" aria-label={`Job for ${h.name}`} value={h.job} onChange={e => { if (!send({ type: 'setJob', helper: h.id, job: e.currentTarget.value as Helper['job'] })) e.currentTarget.value = h.job }}>{(h.kind === 'golem' ? [BODY[bodyOf(h)].job, 'rest' as const] : [...JOBS, 'any', 'rest'] as const).map(j => <option key={j} value={j} disabled={h.kind === 'goblin' && !!jobLocked(s, j)}>{TITLES[j]}{h.kind === 'goblin' && jobLocked(s, j) ? ' (locked)' : ''}</option>)}</select> },
    { id: 'speed', label: 'Speed', extra: true, hint: 'Metres per second at 1x', value: h => paceOf(s, h), show: h => <Speed s={s} h={h} /> },
    { id: 'load', label: 'Carries', extra: true, value: h => loadOf(s, h), show: h => <Load s={s} h={h} /> },
    { id: 'error', label: 'Mistakes', extra: true, hint: 'Chance per job of breaking or miscounting something', value: h => mistakes(h), show: h => <Mistakes h={h} /> },
    { id: 'state', label: 'Condition', value: h => (h.kind === 'golem' ? h.wear : 100 - h.soul.mood), show: doing },
    { id: 'jobs', label: 'Jobs', extra: true, hint: 'Jobs done per day', value: h => st(h).jobs, show: h => gold(st(h).jobs) },
    { id: 'worth', label: 'Worth', extra: true, hint: 'Gold a day, estimated: a share of the profit on goods they shelved, sold or made. For a guardian, the sales and gear it saved and its share of the customers. For a porter, also what it saves on orders', value: h => st(h).worth, show: h => <span class={sign(st(h).worth)}>{gold(st(h).worth)}</span> },
    { id: 'cost', label: 'Cost', extra: true, hint: 'Gold a day: wage, or coal and parts', value: h => st(h).cost, show: h => gold(st(h).cost) },
    { id: 'net', label: 'Net', hint: 'Gold a day: what they bring in, less what they cost', value: h => st(h).worth - st(h).cost, show: h => <b class={st(h).worth < st(h).cost ? 'neg' : 'pos'}>{signed(st(h).worth - st(h).cost)}</b> },
    { id: 'go', label: '', value: () => 0, show: h => sure === h.id ? <button class="small" onClick={() => { send({ type: 'dismiss', helper: h.id }); setSure('') }}>Really let go</button> : <button class="small" aria-label={`Let ${h.name} go`} onClick={() => setSure(h.id)}>Let go</button> },
  ]
  /** Whoever waits for you stands above the table, so nobody has to be looked for. */
  const waits = (h: Helper) => !!h.soul.ask || openTalents(h).length > 0
  const cards = (hs: Helper[]) => hs.length > 0 && <div class="cards goblins">{hs.map(h => <section key={h.id} class="card" aria-label={h.name}><h3>{h.name}</h3><GoblinCard s={s} h={h} /></section>)}</div>
  const shift = (j: Job, by: number) => { const order = [...w.priorities], i = order.indexOf(j), k = i + by; if (k < 0 || k >= order.length) return; [order[i], order[k]] = [order[k], order[i]]; send({ type: 'setPriorities', order }) }
  return <>
    <div class="tools"><span>Beds <b>{goblins.length} / {w.slots}</b></span>{(stands > 0 || stood > 0) && <span>Plinths <b>{stood} / {stands}</b></span>}
      <label class="check"><input type="checkbox" checked={w.leaveHaggles} onChange={e => send({ type: 'setLeaveHaggles', on: e.currentTarget.checked })} /> Leave hagglers for me until they are about to go</label>
      {goblins.length > 0 && <><label>Supper <select aria-label="Supper" value={w.meals} onChange={e => send({ type: 'setMeals', meals: e.currentTarget.value as never })}><option value="none">None</option><option value="plain">Your cheapest food</option><option value="fine">Your best food</option></select></label>
      <label class="check"><input type="checkbox" checked={w.turns} onChange={e => send({ type: 'setTurns', on: e.currentTarget.checked })} /> Goblins take turns having a day off</label></>}</div>
    {cards(goblins.filter(waits))}
    {w.helpers.length > 0 && <div class="crew"><Table label="Helpers" rows={w.helpers} columns={columns} id={h => h.id} /></div>}
    {cards(goblins.filter(h => !waits(h)))}
    <div class="cards">
      <section class="card"><h3>Looking for work</h3>{has('nook') ? <table aria-label="Looking for work"><tbody>{w.candidates.map(h => <tr key={h.id}><td class="text"><b>{h.name}</b>, {QUIRKS[h.quirk].name.toLowerCase()}<small>{QUIRKS[h.quirk].text}. Speed <Speed s={s} h={h} />, carries <Load s={s} h={h} />, <Mistakes h={h} /> mistakes</small></td><td>{wageOf(s, h)} a night</td><td><button class="small" aria-label={`Hire ${h.name}`} disabled={full || s.gold < HIRE_FEE} onClick={() => send({ type: 'hire', id: h.id })}>Hire for {HIRE_FEE}</button></td></tr>)}</tbody></table> : <p>Goblins would work here if they had somewhere to sleep. Buy the Goblin nook on the Upgrades page.</p>}
        {has('nook') && <p class="hint">{full ? 'There is no free bed. More beds are on the Upgrades page.' : 'New goblins come by every other day.'}</p>}</section>
      <section class="card"><h3>Golems</h3>{has('golems') ? <><table aria-label="Golems to build"><tbody>{BODIES.map(b => <tr key={b}><td class="text"><b>{BODY[b].name}</b><small style="white-space:normal">{BODY[b].text}</small></td><td><button class="small" aria-label={`Build a ${b}`} disabled={stood >= stands || s.gold < BODY[b].cost} onClick={() => send({ type: 'buildGolem', body: b })}>Build for {gold(BODY[b].cost)}</button></td></tr>)}</tbody></table>
        <p class="hint">{stood < stands ? `${stands - stood} of ${stands} ${stands === 1 ? 'plinth' : 'plinths'} free.` : 'No free plinth. More are on the Upgrades page.'} Golems need no bed and no wage. {has('embers') ? `At night, once ${LIGHT}% worn, they mend themselves for ${NIGHT_PARTS} gold.` : `They burn coal, about two pieces on a busy day. At night, once ${LIGHT}% worn, they mend themselves for one more and ${NIGHT_PARTS} gold.`}{!has('embers') && ` Mend a porter or smith yourself for ${PARTS_COST} gold, or have a goblin do it, and it is 40% faster until the day turns.`}</p></> : <p>You need Golem plans from the Upgrades page.</p>}</section>
      {has('overseer') && <section class="card"><h3>What matters most</h3><ol class="order">{w.priorities.map((j, i) => <li key={j}><span>{i + 1}. {TITLES[j]}</span><button class="small" aria-label={`${TITLES[j]} up`} disabled={!i} onClick={() => shift(j, -1)}>Up</button><button class="small" aria-label={`${TITLES[j]} down`} disabled={i === w.priorities.length - 1} onClick={() => shift(j, 1)}>Down</button></li>)}</ol><p class="hint">Helpers on Overseer's choice do the first of these that needs doing.</p></section>}
      {(has('tools') || golemsOf(s).some(h => bodyOf(h) === 'smith')) && <section class="card full"><h3>Craft list <small>{Object.keys(w.crafts).length} chosen</small></h3><Kinds items={RECIPES} only={kind} set={setKind} />
        <ul class="craftlist" aria-label="Craft list">{RECIPES.filter(i => !kind || i.category === kind).map(i => { const have = s.stock[i.id]?.qty ?? 0, target = w.crafts[i.id] ?? 0
          return <li key={i.id} class={target ? 'chosen' : ''}><Pic item={i.id} size={34} /><div><b>{i.name}</b><small>{Object.entries(i.recipe!).map(([m, n]) => `${n} ${name(m)}`).join(', ')}</small>{target > have && short(s, i.id) && <small class="neg">Short of materials</small>}</div>
            <span>{have} now</span><NumberField label={`Craft up to ${i.name}`} width={46} value={target} commit={t => send({ type: 'setCraft', item: i.id, target: t as never })} /></li> })}</ul>
        <p class="hint">Helpers on the Craft job make these until you have this many, the emptiest first. Their work is always plain quality. Whatever the goods you choose are made of stays off the shelves, unless it has a place in your shelf plan. Golems keep some coal for themselves.</p></section>}
    </div>
  </>
}
