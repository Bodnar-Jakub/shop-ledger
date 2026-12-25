import { useEffect } from 'preact/hooks'
import { BONUS, CHEERY, GRUMPY, LEVELS, levelOf, moodName, openTalents, talentOf, WISHES, wishText } from '../sim/goblins'
import { type Helper, JOBS, QUIRKS } from '../sim/helpers'
import type { GameState } from '../sim/types'
import { close, send } from './store'

const SKILLS = { carry: 'Carrying', counter: 'Serving', craft: 'Crafting', repair: 'Mending' }
export const MoodName = ({ h }: { h: Helper }) => <span class={h.soul.mood < GRUMPY ? 'neg' : h.soul.mood >= CHEERY ? 'pos' : ''} title="Below 35 they are grumpy: slower, with more mistakes. From 70 they are cheerful and walk faster.">{moodName(h.soul.mood)}, {Math.round(h.soul.mood)}</span>

/** Everything about one goblin that can be read or decided. */
export function GoblinCard({ s, h }: { s: GameState; h: Helper }) {
  const { soul } = h, a = soul.ask, id = h.id, cost = a ? WISHES[a.id].cost?.(a) ?? 0 : 0
  return <>
    {a && <div class="wish"><p>{wishText(h)}</p><div class="row"><button class="primary" disabled={s.gold < cost} onClick={() => send({ type: 'answer', helper: id, yes: true })}>{WISHES[a.id].yes}</button><button onClick={() => send({ type: 'answer', helper: id, yes: false })}>{WISHES[a.id].no}</button></div></div>}
    {openTalents(h).map(t => <div class="wish" key={t.job + t.level}><p>Level {t.level} at {SKILLS[t.job].toLowerCase()}. Choose one talent, for good.</p>{t.pair.map(p => <button key={p.id} aria-label={`Learn ${p.name}`} onClick={() => send({ type: 'talent', helper: id, id: p.id })}><b>{p.name}</b><small>{p.text}</small></button>)}</div>)}
    <ul class="skills">{JOBS.map(j => { const l = levelOf(h, j), from = l > 1 ? LEVELS[l - 2] : 0, to = LEVELS[l - 1]
      return <li key={j} title={to ? `${Math.floor(soul.xp[j])} of ${to} points for level ${l + 1}` : 'As good as they get'}><span>{SKILLS[j]}</span><b>{l}</b><span class="bar"><i style={`width:${to ? ((soul.xp[j] - from) / (to - from)) * 100 : 100}%`} /></span></li> })}</ul>
    {soul.talents.map(t => <p key={t} class="talent"><b>{talentOf(t).name}</b><small>{talentOf(t).text}</small></p>)}
    <div class="row mood"><span>{QUIRKS[h.quirk].name}. Mood: <MoodName h={h} /></span><button class="small" aria-label={`Bonus for ${h.name}`} title="Mood +15, once every 3 days" disabled={s.gold < BONUS} onClick={() => send({ type: 'bonus', helper: id })}>Bonus of {BONUS}</button></div>
  </>
}
export function GoblinMenu({ s, id }: { s: GameState; id: string }) {
  const h = s.world!.helpers.find(x => x.id === id)
  useEffect(() => { if (!h) close() }, [!h])
  return h ? <div class="menu goblin" role="dialog" aria-label={h.name}><h3>{h.name}</h3><GoblinCard s={s} h={h} /><button onClick={close}>Close</button></div> : null
}
