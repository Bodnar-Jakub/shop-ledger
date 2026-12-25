import { GoblinMenu } from './Goblin'
import { Pic } from './Pic'
import { ITEMS } from '../sim/catalog'
import { listPrice } from '../sim/rules'
import type { GameState } from '../sim/types'
import { holds, STANDS } from '../sim/stands'
import { inStore } from '../sim/world'
import { gold, name } from './format'
import { HagglePanel } from './HagglePanel'
import { Only } from './Trades'
import { RivalMenu, StallMenu } from './Rival'
import { NightMenu, NightOver } from './Night'
import { Mend, Workbench } from './Workbench'
import { act, close, open, type Panel, ui } from './store'

const take = (a: Parameters<typeof act>[0]) => { act(a); if (ui.game?.world!.hands) close() }

export function Menu({ s, panel }: { s: GameState; panel: Panel }) {
  const w = s.world!
  if (panel.kind === 'haggle') {
    const h = s.haggles[0]
    const c = h && w.customers.find(x => x.haggle === h.id)
    return h && c ? <div class="menu middle" role="dialog" aria-label="Haggle"><HagglePanel s={s} h={h} /></div> : null
  }
  if (panel.kind === 'shelf') { const st = w.stands[panel.shelf]; return <div class="menu" role="dialog" aria-label="Shelf"><h3>Shelf {panel.shelf + 1}{st.kind !== 'plain' && <small> {STANDS[st.kind].name}</small>}</h3>
    <ul class="slots">{(w.shelves[panel.shelf] ?? []).map((p, i) => <li key={i}>{p ? <><span><Pic item={p.item} /><b>{name(p.item)}</b><Only item={p.item} /> {p.qty} of {holds(st)}<small>Price tag {gold(listPrice(s, p.item))}</small></span><button class="small" aria-label={`Take ${name(p.item)} off`} onClick={() => take({ type: 'unshelve', shelf: panel.shelf, slot: i })}>Take off</button></> : <span class="faint">{st.plan[i] ? `Empty, kept for ${name(st.plan[i]!.item)}` : 'Empty'}</span>}</li>)}</ul>
    <div class="row"><button class="primary" onClick={() => { ui.screen = 'Shelves'; open({ kind: 'ledger' }) }}>Plan and furniture</button><button onClick={close}>Close</button></div></div> }
  if (panel.kind === 'rack') { const all = ITEMS.filter(i => inStore(s, i.id) > 0); return <div class="menu" role="dialog" aria-label="Storeroom"><h3>Storeroom</h3>
    {all.length ? <ul class="slots">{all.map(i => <li key={i.id}><span><Pic item={i.id} /><b>{i.name}</b> x{inStore(s, i.id)}</span><button class="small" aria-label={`Take ${i.name}`} onClick={() => take({ type: 'takeStore', item: i.id })}>Take {Math.min(w.carry, inStore(s, i.id))}</button></li>)}</ul> : <p class="hint">Nothing here yet. Carry goods in from the yard to keep them for later.</p>}
    <button onClick={close}>Close</button></div> }
  if (panel.kind === 'forge' || panel.kind === 'bench') return <Workbench s={s} forge={panel.kind === 'forge'} />
  if (panel.kind === 'rival') return <RivalMenu s={s} />
  if (panel.kind === 'stall') return <StallMenu s={s} stall={panel.stall} />
  if (panel.kind === 'night') return <NightMenu s={s} />
  if (panel.kind === 'goblin') return <GoblinMenu s={s} id={panel.helper} />
  if (panel.kind === 'nightover') return <NightOver s={s} />
  return panel.kind === 'mend' ? <Mend s={s} id={panel.helper} /> : null
}
