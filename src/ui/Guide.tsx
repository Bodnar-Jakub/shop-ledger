import { KEYS } from './screens/Settings'
import { capture, changed, setSpeed, ui, useUi } from './store'

const STEPS = [
  { title: 'You inherited a shop, and its debt', text: 'There are no clerks. For now you do everything yourself, with one shelf and a few goods.' },
  { title: 'Fill the shelf', text: 'Your first crates are in the yard, through the back door on the right. Pick one up, carry it to the shelf on the far wall, and put it there. Customers only buy what is on a shelf. Later, the Shelves page of the ledger lets you plan what goes where and turn a shelf into furniture made for one kind of goods.' },
  { title: 'Know your customers', text: 'Fighters, rangers, mages, artisans, nobles, rogues and plain townsfolk each shop for different things, and you can tell them apart by their clothes. Some of the finest goods sell to one or two classes only. The Goods page marks them, and the Market page says who buys what.' },
  { title: 'Serve at the counter', text: 'Stand behind the counter and serve whoever is first. A gold bar over their head means they want to haggle. If they wait too long, they leave and your reputation drops.' },
  { title: 'Keep the ledger', text: 'Press Tab to order goods, set prices, buy upgrades and read the reports. Orders arrive in the yard. Everything in the ledger works while time is stopped. The list on the right of the screen always says what to save for next.' },
]
const end = () => { ui.guide = -1; setSpeed(1); capture() }

export function Guide() {
  const { guide } = useUi()
  const step = STEPS[guide]
  if (!step) return null
  const last = guide === STEPS.length - 1
  return <div class="guide" role="dialog" aria-label="Guide"><small>{guide + 1} of {STEPS.length}</small><h3>{step.title}</h3><p>{step.text}</p>
    {guide === 0 && <dl class="facts">{KEYS.slice(0, 8).map(([k, t]) => <><dt>{k}</dt><dd>{t}</dd></>)}</dl>}
    <div class="row"><button class="primary" onClick={() => { if (last) end(); else { ui.guide++; changed() } }}>{last ? 'Open the shop' : 'Next'}</button>{!last && <button onClick={end}>Skip guide</button>}</div></div>
}
