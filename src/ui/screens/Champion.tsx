import { Pic } from '../Pic'
import { useState } from 'preact/hooks'
import { byId, ITEMS } from '../../sim/catalog'
import { forecast, gearPower, type Mission, power, SLOTS } from '../../sim/champion'
import { marketPrice } from '../../sim/market'
import { CHAINS } from '../../sim/missions'
import { dayOf } from '../../sim/state'
import { available } from '../../sim/stock'
import type { GameState } from '../../sim/types'
import { forDays, gold, left, name, percent, sign, signed, tint, title } from '../format'
import { send, show, ui, useUi } from '../store'

export function Champion({ s }: { s: GameState }) {
  useUi()
  const [, redraw] = useState(0)
  const hero = s.champions.find(c => c.id === ui.hero) ?? s.champions[0]
  if (!hero) return <section class="card"><h3>Nobody to send</h3><p>A champion takes gear from your stock, goes on missions for you and brings the loot back to the yard. The first one joins from the Upgrades page.</p><div class="row"><button onClick={() => show('Upgrades')}>Go to Upgrades</button></div></section>
  const gear = ITEMS.filter(i => SLOTS[i.category] && available(s, i.id) > 0), least = s.world!.autoSend
  return <div class="champ">
    <section class="card">
      <div class="tabs small">{s.champions.map(c => <button key={c.id} class={c.id === hero.id ? 'on' : ''} onClick={() => { ui.hero = c.id; redraw(n => n + 1) }}>{c.name}</button>)}</div>
      <dl class="facts"><dt>Level</dt><dd>{hero.level}</dd><dt>Power</dt><dd>{power(hero)}</dd><dt>Status</dt>
        <dd>{hero.status === 'ready' ? <span class="pos">Ready</span> : hero.status === 'away' ? `On a mission, back in ${left(hero.until - s.tick)}` : <span class="neg">Hurt, ready in {left(hero.until - s.tick)}</span>}</dd></dl>
      {Object.entries(SLOTS).map(([category, slots]) => {
        const worn = hero.gear.filter(g => byId(g).category === category)
        const options = gear.filter(i => i.category === category).sort((a, b) => gearPower(b.id) - gearPower(a.id))
        return <div class="slot" key={category}><h4>{title(category)}</h4>
          {worn.map((g, i) => <p key={i}><Pic item={g} />{name(g)} <small>+{gearPower(g)}</small> <button class="small" aria-label={`Take back ${name(g)}`} disabled={hero.status === 'away'} onClick={() => send({ type: 'unequip', champion: hero.id, item: g })}>Take back</button></p>)}
          {worn.length < slots && <select aria-label={`Add ${category}`} disabled={hero.status === 'away' || !options.length} value="" onChange={e => { const item = e.currentTarget.value; e.currentTarget.value = ''; if (item) send({ type: 'equip', champion: hero.id, item }) }}>
            <option value="">{options.length ? 'Give from stock...' : 'None in stock'}</option>{options.map(i => <option key={i.id} value={i.id}>{i.name} +{gearPower(i.id)}, sells for {gold(marketPrice(s, i.id))}</option>)}</select>}
        </div>
      })}
      <p class="hint">Potions are used up on each mission. Other gear can be lost if a mission fails.</p>
      {s.upgrades.includes('standing') && <label>Sets out without asking when the chance is at least <select aria-label="Standing orders" value={least} onChange={e => send({ type: 'setAutoSend', chance: Number(e.currentTarget.value) })}>{[0, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map(x => <option key={x} value={x}>{x ? percent(x) : 'Never'}</option>)}</select></label>}
    </section>
    <section class="missions">
      {s.missions.map(m => <MissionCard key={m.id} s={s} m={m} hero={hero.id} ready={hero.status === 'ready'} />)}
      <div class="card"><h3>Past missions <small>{s.chain.finished.length} of {CHAINS.length} stories finished</small></h3>
        {s.missionReports.length ? <ul class="past">{s.missionReports.slice(ui.options.advanced ? -8 : -3).reverse().map(r => <li key={r.id}><b class={r.success ? 'pos' : 'neg'}>{r.success ? '✓' : '✗'} {r.mission}</b> <small>Day {dayOf(r.tick)}, {r.champion}, {percent(r.chance)} chance{r.success ? `, worth ${gold(r.value)}` : ''}</small><br />{r.text}</li>)}</ul> : <p class="hint">Nobody has been sent anywhere yet.</p>}</div>
    </section>
  </div>
}

function MissionCard({ s, m, hero, ready }: { s: GameState; m: Mission; hero: string; ready: boolean }) {
  const f = forecast(s, hero, m.id)!
  const undecided = m.options && m.chosen === undefined
  return <article class={m.chain ? 'card story' : 'card'}>
    <h3>{m.name} {m.chain ? <small>Story: {CHAINS.find(c => c.id === m.chain)!.name}</small> : <small>{m.contact ? 'May bring a trade contact. ' : ''}Leaves the board in {left(m.endsAt - s.tick)}</small>}</h3>
    <p>{m.text}</p>
    {m.options && <div class="choices">{m.options.map((o, i) => <button key={i} class={m.chosen === i ? 'on' : ''} aria-pressed={m.chosen === i} onClick={() => send({ type: 'chooseMission', mission: m.id, option: i })}>{o.label}<small><span class={sign(-o.risk)}>{o.risk > 0 ? `riskier (+${o.risk})` : o.risk < 0 ? `safer (${o.risk})` : 'same risk'}</span>, reward x{o.reward}{o.items ? ' and something rare' : ''}{o.contact ? ' and a contact' : ''}</small></button>)}</div>}
    <dl class="facts wide"><dt>Success</dt><dd><b class={tint(f.chance, 0.65, 0.4)}>{percent(f.chance)}</b></dd><dt>Expected value</dt><dd><b class={sign(f.expectedValue)}>{signed(f.expectedValue)}</b></dd><dt>Supplies</dt><dd>{gold(f.cost)}</dd><dt>Away for</dt><dd>{forDays(f.days)}</dd></dl>
    <p class="hint">{f.risks.join('. ')}.</p>
    <button class="primary" aria-label={`Send on ${m.name}`} disabled={!ready || undecided} onClick={() => send({ type: 'sendMission', champion: hero, mission: m.id })}>{undecided ? 'Choose an approach first' : ready ? 'Send' : 'Not available'}</button>
  </article>
}
