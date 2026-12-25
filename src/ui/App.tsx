import { useState } from 'preact/hooks'
import { netByDay } from '../sim/reports'
import { owned } from '../sim/shop'
import { earnedIn, FEATS, waiting } from '../sim/feats'
import { dayOf } from '../sim/state'
import type { GameState } from '../sim/types'
import { Draft } from './fields'
import { gold } from './format'
import { Guide } from './Guide'
import { Hud, TopBar } from './Hud'
import { Log } from './Log'
import { Menu } from './Menus'
import { Crier } from './News'
import { Shelves } from './screens/Shelves'
import { Achievements } from './screens/Achievements'
import { Cellar } from './screens/Cellar'
import { Champion } from './screens/Champion'
import { Deals } from './screens/Deals'
import { Goods } from './screens/Goods'
import { Helpers } from './screens/Helpers'
import { Market } from './screens/Market'
import { Prices } from './screens/Prices'
import { Relics } from './screens/Relics'
import { Reports } from './screens/Reports'
import { Settings, Slots } from './screens/Settings'
import { Upgrades } from './screens/Upgrades'
import { capture, changed, close, leave, listSaves, load, notify, PAGE_KEYS, SCREENS, setOption, show, start, ui, useUi, view } from './store'
import { World } from './World'

const VIEWS = { Goods, Prices, Helpers, Upgrades, Market, Reports, Deals, Champion, Cellar, Settings, Achievements, Shelves, Relics }

let slow: boolean | null = null
function slowGraphics(): boolean {
  if (slow === null && view.current) slow = view.current.software()
  return !!slow
}

function Title() {
  const [seed, setSeed] = useState(() => String(Math.floor(Math.random() * 1_000_000)))
  const { noGraphics } = useUi()
  const auto = listSaves().find(x => x.slot === 'auto')
  const begin = () => (/^\d{1,9}$/.test(seed.trim()) ? start(Number(seed)) : notify('The seed must be a whole number of up to 9 digits.', 'bad'))
  if (noGraphics) return <main class="title"><h1>Shop Ledger</h1><section class="card"><h3>3D graphics could not start</h3><p>Update your graphics driver, restart the computer, and try again. If your PC has two graphics chips, choose the faster one for this game in Windows graphics settings.</p></section></main>
  return <main class="title"><h1>Shop Ledger</h1><p>A dark little shop, a pile of debt, and nobody to help you. Yet.</p>
    {auto && !auto.damaged && <button class="primary big" onClick={() => load('auto')}>Continue, day {auto.day}</button>}
    <div class="row"><button class={auto && !auto.damaged ? 'big' : 'primary big'} onClick={begin}>New game</button><label>Seed <Draft label="Seed" width={96} value={seed} set={setSeed} enter={begin} /></label></div>
    {slowGraphics() && <p class="hint">This game is being drawn without a graphics card, so it will be slow. Update your graphics driver, or choose the faster chip for this game in Windows graphics settings.</p>}
    <section class="card"><h3>Saved games</h3><Slots playing={false} /></section></main>
}

function Ending({ s }: { s: GameState }) {
  const { wonSeen } = useUi()
  if (s.campaign.mode === 'bankrupt') return <div class="veil"><div class="card" role="dialog" aria-label="Bankrupt"><h2>The shop has closed</h2><p>You lasted {dayOf(s.tick)} days and still owed {gold(s.campaign.debtLeft)}. Load an earlier save, or start again.</p><Slots playing={false} /><button class="primary" onClick={leave}>Return to title</button></div></div>
  if (s.campaign.mode === 'endless' && !wonSeen) {
    const net = netByDay(s), best = net.reduce((a, d) => (d.net > a.net ? d : a)), w = s.world!
    const facts: [string, string][] = [['Profit in all', gold(net.reduce((a, d) => a + d.net, 0))], ['Best day', `Day ${best.day}, ${gold(best.net)}`], ['Upgrades bought', String(owned(s))], ['Helpers', String(w.helpers.length)], ['Goods crafted', String(s.crafted)], ['Achievements', `${earnedIn(s)} of ${FEATS.length}`], ['Fed to the cellar', String(Object.values(w.cellar.record).reduce((a, r) => a + r!.fed, 0))]]
    return <div class="veil"><div class="card" role="dialog" aria-label="Debt paid"><h2>The debt is gone</h2><p>It took you {dayOf(s.campaign.finishedAt ?? s.tick)} days. The shop is truly yours, and you can keep playing for as long as you like.</p><dl class="facts">{facts.map(([k, v]) => <><dt>{k}</dt><dd>{v}</dd></>)}</dl><button class="primary" onClick={() => { ui.wonSeen = true; capture(); changed() }}>Keep playing</button></div></div>
  }
  return null
}

function Ledger({ s }: { s: GameState }) {
  const { screen, options } = useUi(), plain = screen === 'Settings' || screen === 'Achievements' || screen === 'Relics'
  const View = VIEWS[screen]
  return <div class="book" role="dialog" aria-label="Ledger">
    <nav class="tabs" aria-label="Pages">{SCREENS.map((x, i) => <button key={x} class={x === screen ? 'on' : ''} aria-current={x === screen ? 'page' : undefined} onClick={() => show(x)}><kbd>{PAGE_KEYS[i]}</kbd> {x}{x === 'Relics' && s.world!.relics.fresh.length > 0 && <i class="tabcount" aria-hidden="true">{s.world!.relics.fresh.length}</i>}{x === 'Achievements' && waiting(s).length > 0 && <em class="tabcount" aria-hidden="true">{waiting(s).length}</em>}</button>)}{!plain && <label class="switch" title="Every figure on these pages, and the shop log"><input type="checkbox" role="switch" checked={options.advanced} onChange={e => setOption('advanced', e.currentTarget.checked)} /><i aria-hidden="true" /> Advanced stats</label>}<button class="shut" onClick={close}><kbd>Tab</kbd> Close</button></nav>
    <div class="pages"><div class="view" key={screen}><View s={s} /></div>{!plain && options.advanced && <Log s={s} />}</div>
  </div>
}

export function App() {
  const { game: s, panel, notice, noGraphics, options, fps } = useUi()
  return <>
    {options.fps && <div class="fps" data-testid="fps">{fps} fps</div>}
    <World />
    {s && !noGraphics ? <div class="game">
      <TopBar s={s} />
      {panel?.kind === 'ledger' ? <Ledger s={s} /> : <Hud s={s} />}
      {panel && panel.kind !== 'ledger' && <Menu s={s} panel={panel} />}
      <Crier s={s} /><Guide /><Ending s={s} />
    </div> : <Title />}
    {notice && <div class={`notice ${notice.tone}`} role="status">{notice.text}</div>}
  </>
}
