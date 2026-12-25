import { Pic } from './Pic'
import { useEffect, useRef, useState } from 'preact/hooks'
import { byId, type Category, type Item } from '../sim/catalog'
import { atForge, missing, PARTS_COST, quality, qualityName, RECIPES } from '../sim/craft'
import { marketPrice, WHOLESALE } from '../sim/market'
import { sellsToYou } from '../sim/shop'
import { avgCost } from '../sim/stock'
import type { GameState } from '../sim/types'
import { inStore } from '../sim/world'
import { gold, name, sign, signed } from './format'
import { Kinds } from './Kinds'
import { Only } from './Trades'
import { isStrong } from '../sim/goblins'
import { bodyOf, LIGHT } from '../sim/helpers'
import { beginStrikes, close, endStrikes, hear, send, setSpeed, ui, useUi } from './store'

const STRIKES = 3
/** How well a strike landed: 1 at the heart of the zone, 0 outside it. */
export const strikeScore = (at: number, target: number) => Math.max(0, Math.min(1, 1.15 - Math.abs(at - target) / 0.13))

/** Three timed strikes. Time in the shop keeps running, so this cannot be done while it is stopped. */
function Timing({ verb, done }: { verb: string; done(skill: number): void }) {
  const mark = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(0)
  const [target, setTarget] = useState(() => 0.25 + Math.random() * 0.5)
  const [last, setLast] = useState('')
  const now = useRef({ t: 0, at: 0, scores: [] as number[], target })
  now.current.target = target
  useEffect(() => {
    let frame = 0, before = performance.now()
    const loop = (t: number) => {
      const s = now.current
      if (ui.speed) s.t += Math.min(100, t - before) / 1000
      before = t
      // Each strike swings a little faster than the one before.
      s.at = 0.5 - 0.5 * Math.cos(s.t * (2.3 + s.scores.length * 0.45))
      if (mark.current) mark.current.style.left = `${s.at * 100}%`
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    beginStrikes(() => {
      const s = now.current
      if (!ui.speed) return setSpeed(ui.resume)
      if (s.scores.length >= STRIKES) return
      const score = strikeScore(s.at, s.target)
      s.scores.push(score)
      hear(score > 0 ? (verb === 'Stir' ? 'stir' : 'strike') : 'miss')
      setLast(score > 0.9 ? 'Perfect' : score > 0.5 ? 'Good' : score > 0 ? 'Just about' : 'Missed')
      if (s.scores.length === STRIKES) done(s.scores.reduce((a, b) => a + b, 0) / STRIKES)
      else { setStep(s.scores.length); setTarget(0.2 + Math.random() * 0.6) }
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  const band = (half: number) => ({ left: `${(target - half) * 100}%`, width: `${half * 200}%` })
  return <div class="timing"><p>{verb} {step + 1} of {STRIKES}. Press <kbd>E</kbd> when the line crosses the bright gold. {last && <b>{last}.</b>}</p>
    <div class="track" data-testid="track" data-target={target}><div class="zone" style={band(0.13)} /><div class="heart" style={band(0.022)} /><div class="mark" ref={mark} /></div>
    <button class="primary" onClick={() => ui.strike?.()}>{verb}</button></div>
}

type Row = { i: Item; parts: [string, number][]; sells: number; cost: number; why: string; times: number; later: boolean }
export function Workbench({ s, forge }: { s: GameState; forge: boolean }) {
  useUi()
  const [making, setMaking] = useState<string | null>(null)
  const [only, setOnly] = useState<Category | null>(null)
  const title = forge ? 'Forge' : 'Potion bench'
  if (making) return <div class="menu" role="dialog" aria-label={title}><h3><Pic item={making} size={44} />{name(making)}</h3>
    <Timing verb={forge ? 'Strike' : 'Stir'} done={skill => { send({ type: 'craft', item: making, skill }); endStrikes(); setMaking(null) }} />
    <button onClick={() => { endStrikes(); setMaking(null) }}>Give up</button><p class="hint">Your materials are set aside, and only used when you finish.</p></div>
  const all = RECIPES.filter(i => atForge(i.id) === forge).map(i => {
    const parts = Object.entries(i.recipe!), sells = marketPrice(s, i.id), cost = parts.reduce((a, [m, n]) => a + n * (avgCost(s, m) || byId(m).basePrice * WHOLESALE), 0)
    return { i, parts, sells, cost, why: missing(s, i.id), times: Math.min(...parts.map(([m, n]) => Math.floor(inStore(s, m) / n))), later: parts.some(([m, n]) => inStore(s, m) < n && !sellsToYou(s, m)) }
  })
  const list = all.filter(r => !only || r.i.category === only), cheap = (a: Row, b: Row) => a.i.basePrice - b.i.basePrice
  const groups: [string, Row[]][] = [
    ['Ready to make', list.filter(r => !r.why).sort((a, b) => b.sells - b.cost - (a.sells - a.cost))],
    ['Short of materials', list.filter(r => r.why && !r.later).sort(cheap)],
    ['Needs materials nobody sells you yet', list.filter(r => r.why && r.later).sort(cheap)],
  ]
  return <div class="menu crafting" role="dialog" aria-label={title}><h3>{title}</h3>
    <p class="hint">Good timing makes finer goods that sell for up to {Math.round(quality(1) * 100)}% more. Bad timing never spoils anything.</p>
    <Kinds items={all.map(r => r.i)} only={only} set={setOnly} />
    <div class="recipes">{groups.map(([label, rows]) => rows.length > 0 && <section key={label} aria-label={label}><h4>{label} <small>{rows.length}</small></h4>
      <ul>{rows.map(({ i, parts, sells, cost, why, times }) => {
        const fine = s.world!.fine[i.id] ?? []
        return <li key={i.id} class={why ? 'lacking' : ''}><Pic item={i.id} size={36} /><div><b>{i.name}</b><Only item={i.id} />
          <small>{parts.map(([m, n], k) => <span key={m}>{k > 0 && ', '}{inStore(s, m) < n ? <span class="neg">{name(m)} {inStore(s, m)} of {n}</span> : `${n} ${name(m)}`}</span>)}{times > 1 && `. Enough for ${times}`}</small>
          <small>Sells for about {gold(sells)}, materials {gold(cost)}{fine.length > 0 && `. In stock: ${fine.map(qualityName).join(', ')}`}</small></div>
          <b class={`gain ${sign(sells - cost)}`} title="What it sells for, less the materials">{signed(sells - cost)}</b>
          <button class="small" aria-label={`Make ${i.name}`} disabled={!!why} title={why} onClick={() => { if (send({ type: 'beginCraft', item: i.id })) setMaking(i.id) }}>Make</button></li>
      })}</ul></section>)}</div>
    <p class="hint">Only materials in the storeroom count. Carry them there first.</p>
    <button onClick={close}>Close</button></div>
}

export function Mend({ s, id }: { s: GameState; id: string }) {
  const [on, setOn] = useState(false)
  const g = s.world!.helpers.find(h => h.id === id)
  useEffect(() => { if (!g) close() }, [!g])
  if (!g) return null
  return <div class="menu" role="dialog" aria-label="Mend"><h3>Mend {g.name}</h3>
    {on ? <Timing verb="Tap" done={skill => { if (send({ type: 'mend', helper: id, skill })) close(); else { endStrikes(); setOn(false) } }} />
      : <><p>{Math.round(g.wear)}% worn. {bodyOf(g) === 'guardian' ? 'It stops at 100%.' : s.upgrades.includes('embers') ? 'It is strong every day.' : isStrong(s, g) ? 'It is strong today.' : 'Mend it and it walks and works 40% faster until the day turns.'} Parts cost {PARTS_COST} gold, and good timing mends more. Once {LIGHT}% worn it also mends itself at night.</p><button class="primary" disabled={s.gold < PARTS_COST} onClick={() => setOn(true)}>Start</button></>}
    <button onClick={close}>Close</button></div>
}
