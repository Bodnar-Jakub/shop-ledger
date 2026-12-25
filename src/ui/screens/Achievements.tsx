import { useState } from 'preact/hooks'
import { ITEMS } from '../../sim/catalog'
import { collectedStars, type CoreStanding, coreStandings, FEATS, freeStars, nameOf, perkKept, perkLocked, type Standing, standings, STARS, waiting } from '../../sim/feats'
import { CORES, GROUPS, type Group, type Perk, PERKS, tierId } from '../../sim/stars'
import { dayOf } from '../../sim/state'
import type { GameState } from '../../sim/types'
import { gold } from '../format'
import { hear, send } from '../store'

const FILTERS = ['All', 'To get', 'Earned'] as const
const stars = (n: number) => `${n} ${n === 1 ? 'star' : 'stars'}`
const Stars = ({ n }: { n: number }) => <span class="starcount" role="img" aria-label={stars(n)}>{'★'.repeat(n)}</span>
const take = (c: { type: 'collect'; id: string } | { type: 'collectAll' }) => { if (send(c)) hear('milestone') }

export function Achievements({ s }: { s: GameState }) {
  const [only, setOnly] = useState<(typeof FILTERS)[number]>('All')
  const all = standings(s), cores = coreStandings(s), ready = waiting(s), have = collectedStars(s.world!.stars), done = all.filter(x => x.day !== null).length
  return <>
    <div class="tools starbar"><span><b class="gold" data-testid="stars">{freeStars(s)}</b> stars to spend</span>
      <span><b data-testid="collected">{have} / {STARS}</b> collected</span>
      <span>Earned <b data-testid="earned">{done} / {all.length}</b></span>
      <div class="row" role="group" aria-label="Show achievements">{FILTERS.map(f => <button key={f} class={only === f ? 'on' : ''} aria-pressed={only === f} onClick={() => setOnly(f)}>{f}</button>)}</div></div>
    {ready.length > 0 && <section class="card full rewards" aria-label="Ready to collect"><h3>Ready to collect <small>{ready.length}</small>{ready.length > 3 && <button class="primary" onClick={() => take({ type: 'collectAll' })}>Collect all</button>}</h3>
      <ul>{ready.map(id => <Ready key={id} id={id} />)}</ul></section>}
    <div class="cards starcards">{GROUPS.map(g => <GroupCard key={g} s={s} group={g} core={cores.find(c => c.core.group === g)!} list={all.filter(x => x.feat.group === g)} only={only} />)}</div>
  </>
}

function Ready({ id }: { id: string }) {
  const feat = FEATS.find(f => f.id === id), name = nameOf(id)!
  let reward = ''
  if (feat) reward = feat.text
  else for (const c of CORES) c.by.forEach((x, i) => { if (tierId(c.id, i + 1) === id) reward = c.text(x) })
  return <li><span><b>{name}</b><small>{reward}</small></span>{feat && <Stars n={feat.stars} />}<button class="primary" aria-label={`Collect ${name}`} onClick={() => take({ type: 'collect', id })}>Collect</button></li>
}

function GroupCard({ s, group, core, list, only }: { s: GameState; group: Group; core: CoreStanding; list: Standing[]; only: string }) {
  const shown = list.filter(x => only === 'All' || (x.day !== null) === (only === 'Earned'))
  return <section class="card" aria-label={group}><h3>{group} <small>{list.filter(x => x.day !== null).length} of {list.length}</small></h3>
    <Core x={core} />
    <div class="perks"><h4>Perks</h4><ul>{PERKS.filter(p => p.group === group).map(p => <PerkRow key={p.id} s={s} p={p} />)}</ul></div>
    {shown.length > 0 ? <ul class="feats">{shown.map(x => <Row key={x.feat.id} {...x} />)}</ul> : <p class="hint">{only === 'Earned' ? 'None earned yet.' : 'You have them all.'}</p>}</section>
}

function Core({ x }: { x: CoreStanding }) {
  const { core: c, goals, now, days, tier } = x, reached = days.filter(d => d !== null).length, goal = goals[Math.min(reached, goals.length - 1)]
  return <div class="coreline"><p><b class="gold">{c.name}</b> <span class="pips" role="img" aria-label={`Tier ${reached} of ${goals.length}`}>{goals.map((_, i) => <i key={i} class={i < tier ? 'on' : i < reached ? 'won' : ''} />)}</span>
    <small>{gold(Math.max(0, now))}{reached < goals.length ? ` / ${gold(goal)}` : ''} {c.counts}</small></p>
    <Bar now={Math.min(goal, Math.max(0, now))} goal={goal} label={c.name} />
    {tier > 0 && <p class="pos">{c.text(c.by[tier - 1])}</p>}
    {tier < goals.length && <small>{tier < reached ? 'Collect the next tier: ' : 'Next: '}{c.text(c.by[tier])}</small>}</div>
}

function PerkRow({ s, p }: { s: GameState; p: Perk }) {
  const level = s.world!.stars.perks[p.id] ?? 0, more = level < p.by.length, why = perkLocked(s, p.id), kept = level ? perkKept(s, p.id) : ''
  return <li><span><b>{p.name}</b> <small class="lv">{level} of {p.by.length}</small>
    <small class={level ? 'pos' : ''}>{p.text(p.by[Math.max(0, level - 1)])}</small>
    {level > 0 && more && <small>Next: {p.text(p.by[level])}</small>}
    {more && why && <small>{why}</small>}{kept && <small>{kept}</small>}
    {p.id === 'showcase' && level > 0 && <Showcase s={s} />}</span>
    <span class="perkbuttons">{more && <button class="small" disabled={!!why} aria-label={`Buy ${p.name}`} onClick={() => send({ type: 'buyPerk', id: p.id })}>{stars(p.cost[level])}</button>}
      {level > 0 && <button class="small" disabled={!!kept} aria-label={`Take back ${p.name}`} onClick={() => send({ type: 'dropPerk', id: p.id })}>Take back</button>}</span></li>
}

function Showcase({ s }: { s: GameState }) {
  const x = s.world!.stars.showcase, today = x?.day === dayOf(s.tick)
  return <label class="showpick"><select aria-label="Showcase item" disabled={today} value={x?.item ?? ''} onChange={e => send({ type: 'setShowcase', item: e.currentTarget.value || null })}><option value="">Pick an item</option>{ITEMS.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select>{today && <small>You can change it tomorrow</small>}</label>
}

const Row = ({ feat, now, day, why }: Standing) => <li class={day !== null ? 'done' : ''}>
  <span class="mark" aria-hidden="true">{day !== null ? '★' : '☆'}</span>
  <span><b>{feat.name}</b><small>{feat.text}</small>{day === null && why && <small class="neg">Last try: {why}</small>}</span>
  <span class="worth"><Stars n={feat.stars} />{day !== null ? <small class="pos">Day {day}</small> : feat.goal > 1 ? <span class="progress"><small>{gold(Math.floor(now))} / {gold(feat.goal)}</small><Bar now={now} goal={feat.goal} label={feat.name} /></span> : <small>Not yet</small>}</span>
</li>
const Bar = ({ now, goal, label }: { now: number; goal: number; label: string }) => <span class="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.floor(now)}><i style={{ width: `${(now / goal) * 100}%` }} /></span>
