import { Pic } from '../Pic'
import { CATEGORIES, type Category, ITEMS } from '../../sim/catalog'
import { appetite, cellarOpen, CHUTE, EFFECTS, type FeedRecord, KINDS_ODDS, OUTCOMES, type Outcome, tell } from '../../sim/cellar'
import { clockOf, dayOf } from '../../sim/state'
import type { GameState } from '../../sim/types'
import { inStore } from '../../sim/world'
import { gold, left, name, sign, signed, title } from '../format'
import { send, ui } from '../store'
import { type Column, Table } from '../Table'

const NAMES: Record<Outcome, string> = { nothing: 'Nothing', coins: 'Coins', item: 'Goods', rare: 'Rare goods', blessing: 'Blessing', curse: 'Curse', jackpot: 'Hoard' }
/** Feedings of one kind before the true odds are plain to see. */
export const LEARNED = 12
const tone = (k: Outcome) => (k === 'nothing' || k === 'curse' ? 'neg' : 'pos')
interface Row { kind: Category; r: FeedRecord | undefined }

export function Cellar({ s }: { s: GameState }) {
  const w = s.world!, c = w.cellar
  if (!cellarOpen(s)) return <section class="card"><h3>The cellar</h3><p>{dayOf(s.tick) < 2 ? 'There is a hatch in the storeroom floor. It will not open.' : 'There is a hatch in the storeroom floor. It will not open, but something behind it is awake.'}</p></section>
  const seen = (r: FeedRecord | undefined, k: Outcome) => r?.seen[k] ?? 0
  const odds = (x: Row, k: Outcome) => (x.r && x.r.fed >= LEARNED ? KINDS_ODDS[x.kind][k] : null)
  const columns: Column<Row>[] = [
    { id: 'kind', label: 'Fed', text: true, value: x => x.kind, show: x => <b>{title(x.kind)}</b> },
    { id: 'fed', label: 'Times', value: x => x.r?.fed ?? 0 },
    ...OUTCOMES.map((k): Column<Row> => ({ id: k, label: NAMES[k], extra: true, value: x => odds(x, k) ?? seen(x.r, k) / Math.max(1, x.r?.fed ?? 0), show: x => odds(x, k) !== null ? <><b class={odds(x, k) ? tone(k) : ''}>{(odds(x, k)! * 100).toFixed(odds(x, k)! < 0.02 ? 1 : 0)}%</b> <small>({seen(x.r, k)})</small></> : x.r ? <span class={seen(x.r, k) ? tone(k) : 'faint'}>{seen(x.r, k)}</span> : <span class="faint">?</span> })),
    { id: 'spent', label: 'It ate', extra: true, hint: 'What suppliers would charge for it', value: x => x.r?.spent ?? 0, show: x => gold(x.r?.spent ?? 0) },
    { id: 'back', label: 'Gave back', extra: true, value: x => x.r?.back ?? 0, show: x => gold(x.r?.back ?? 0) },
    { id: 'net', label: 'Net', hint: 'What it gave back, less what suppliers would charge for what it ate', value: x => (x.r?.back ?? 0) - (x.r?.spent ?? 0), show: x => { const n = (x.r?.back ?? 0) - (x.r?.spent ?? 0); return <b class={sign(n)}>{signed(n)}</b> } },
  ]
  const mood = c.sulk >= 5 ? 'It has been stingy for a while, and knows it. The odds are well up.' : c.sulk >= 2 ? 'A run of nothing. The odds are creeping up.' : 'Its mood is ordinary.'
  return <>
    <div class="cards">
      <section class="card"><h3>What lives down there</h3>
        <dl class="facts"><dt>Appetite</dt><dd class={c.eaten >= appetite(s) ? '' : 'pos'}>{c.eaten >= appetite(s) ? 'Full until tomorrow' : `${appetite(s) - c.eaten} of ${appetite(s)} feedings left today`}</dd><dt>Craves today</dt><dd><b>{title(c.craving)}</b></dd><dt>Mood</dt><dd class={c.sulk >= 2 ? 'pos' : ''}>{mood}</dd>
          <dt>In force</dt><dd>{w.effects.length ? w.effects.map(e => <span key={e.id} class={EFFECTS[e.id].good ? 'pos' : 'neg'}>{EFFECTS[e.id].name}: {EFFECTS[e.id].text.toLowerCase()}, {left(e.until - s.tick)} left</span>) : 'No blessing or curse'}</dd></dl>
        <p class="hint">Carry something to the hatch in the storeroom and feed it by hand. It eats one piece at a time, and what it gives depends mostly on luck and on how much the piece was worth.</p></section>
      <section class="card"><h3>Feeding chute</h3>{s.upgrades.includes('chute') ? <><label>Every evening, drop in <select aria-label="Feed every evening" value={c.auto ?? ''} onChange={e => send({ type: 'setFeeding', item: e.currentTarget.value || null })}><option value="">nothing</option>{ITEMS.filter(i => c.auto === i.id || (s.stock[i.id]?.qty ?? 0) > 0).map(i => <option key={i.id} value={i.id}>{i.name} ({inStore(s, i.id)} in the storeroom)</option>)}</select></label><p class="hint">Up to {CHUTE} pieces at 19:00, from the storeroom only.</p></> : <p>With a chute from the Upgrades page it is fed every evening without you.</p>}</section>
    </div>
    <div class="record"><Table label="Feeding record" rows={CATEGORIES.map(kind => ({ kind, r: c.record[kind] }))} columns={columns} id={x => x.kind} /></div>
    <p class="hint">{ui.options.advanced ? `After ${LEARNED} feedings of one kind you know its true odds. Until then you see what you got.` : 'Turn on Advanced stats to see what each kind gives, and the odds once you know them.'} A craving and a run of bad luck improve them.</p>
    <section class="card"><h3>Last feedings</h3>{c.history.length ? <ul class="past">{c.history.slice(ui.options.advanced ? -12 : -5).reverse().map((f, i) => <li key={c.history.length - i}><small>Day {dayOf(f.tick)}, {clockOf(f.tick)}{f.byHand ? '' : ', by chute'}</small> <Pic item={f.fed} size={20} /><b>{name(f.fed)}</b>: <span class={f.outcome === 'curse' ? 'neg' : f.outcome === 'nothing' ? 'faint' : 'pos'}>{tell(f)}</span></li>)}</ul> : <p class="hint">You have not fed it yet.</p>}</section>
  </>
}
