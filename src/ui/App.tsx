import { useEffect, useState } from 'preact/hooks'
import type { GameState } from '../sim/types'
import { dayOf } from '../sim/state'
import { Draft } from './fields'
import { gold } from './format'
import { Log } from './Log'
import { Opportunities } from './Opportunities'
import { Champion } from './screens/Champion'
import { Market } from './screens/Market'
import { Prices } from './screens/Prices'
import { Reports } from './screens/Reports'
import { Settings, Slots } from './screens/Settings'
import { Shop } from './screens/Shop'
import { Stock } from './screens/Stock'
import { changed, leave, listSaves, load, notify, SCREENS, select, setSpeed, show, start, togglePause, ui, useUi } from './store'
import { TopBar } from './TopBar'
import { Tutorial } from './Tutorial'

const VIEWS = { Stock, Prices, Shop, Market, Champion, Reports, Settings }
const SPEEDS = [0, 1, 2, 4] as const

function onKey(e: KeyboardEvent): void {
  if (!ui.game || e.ctrlKey || e.metaKey || e.altKey) return
  if ((e.target as HTMLElement).closest?.('input:not([type=checkbox]), select')) return
  const n = Number(e.key)
  if (e.key === ' ') togglePause()
  else if (n >= 1 && n <= SCREENS.length) show(SCREENS[n - 1])
  else if (e.key === '.') setSpeed(SPEEDS[Math.min(3, SPEEDS.indexOf(ui.speed) + 1)])
  else if (e.key === ',') setSpeed(SPEEDS[Math.max(0, SPEEDS.indexOf(ui.speed) - 1)])
  else if (e.key.toLowerCase() === 'o') { const all = ui.game.opportunities; select(all[(all.findIndex(o => o.id === ui.selected) + 1) % all.length].id) }
  else if (e.key === 'Escape') select(null)
  else return
  e.preventDefault()
}

function Title() {
  const [seed, setSeed] = useState(() => String(Math.floor(Math.random() * 1_000_000)))
  const auto = listSaves().find(x => x.slot === 'auto')
  const begin = () => (/^\d{1,9}$/.test(seed.trim()) ? start(Number(seed)) : notify('The seed must be a whole number of up to 9 digits.', 'bad'))
  return <main class="title"><h1>Shop Ledger</h1><p>A fantasy shop, a pile of debt, and a champion who needs a better sword.</p>
    {auto && !auto.damaged && <button class="primary big" onClick={() => load('auto')}>Continue, day {auto.day}</button>}
    <div class="row"><button class={auto && !auto.damaged ? 'big' : 'primary big'} onClick={begin}>New game</button><label>Seed <Draft label="Seed" width={96} value={seed} set={setSeed} enter={begin} /></label></div>
    <section class="card"><h3>Saved games</h3><Slots playing={false} /></section></main>
}

function Ending({ s }: { s: GameState }) {
  const { wonSeen } = useUi()
  if (s.campaign.mode === 'bankrupt') return <div class="veil"><div class="card" role="dialog" aria-label="Bankrupt"><h2>The shop has closed</h2><p>You lasted {dayOf(s.tick)} days and still owed {gold(s.campaign.debtLeft)}. Load an earlier save, or start again.</p><Slots playing={false} /><button class="primary" onClick={leave}>Return to title</button></div></div>
  if (s.campaign.mode === 'endless' && !wonSeen) return <div class="veil"><div class="card" role="dialog" aria-label="Debt paid"><h2>The debt is gone</h2><p>It took you {dayOf(s.campaign.finishedAt ?? s.tick)} days. The shop is truly yours, and you can keep playing for as long as you like.</p><button class="primary" onClick={() => { ui.wonSeen = true; changed() }}>Keep playing</button></div></div>
  return null
}

export function App() {
  const { game: s, screen, notice } = useUi()
  useEffect(() => { window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey) }, [])
  // Buttons keep focus after a click; without this Space would press them again.
  useEffect(() => { const up = (e: KeyboardEvent) => { if (e.key === ' ' && ui.game && (e.target as HTMLElement).tagName === 'BUTTON') e.preventDefault() }; window.addEventListener('keyup', up); return () => window.removeEventListener('keyup', up) }, [])
  const View = VIEWS[screen]
  return <>
    {s ? <div class="game">
      <TopBar s={s} />
      <div class="side"><Opportunities s={s} /><Log s={s} /></div>
      <main class="main">
        <nav class="tabs" aria-label="Screens">{SCREENS.map((x, i) => <button key={x} class={x === screen ? 'on' : ''} aria-current={x === screen ? 'page' : undefined} onClick={() => show(x)}><kbd>{i + 1}</kbd> {x}</button>)}</nav>
        <div class="view" key={screen}><View s={s} /></div>
      </main>
      <Tutorial /><Ending s={s} />
    </div> : <Title />}
    {notice && <div class={`notice ${notice.tone}`} role="status">{notice.text}</div>}
  </>
}
