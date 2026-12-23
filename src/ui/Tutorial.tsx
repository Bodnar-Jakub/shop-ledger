import { changed, setSpeed, show, type Screen, ui, useUi } from './store'

const STEPS: { title: string; text: string; screen?: Screen }[] = [
  { title: 'You inherited a shop, and its debt', text: 'Clerks restock, set prices and serve customers by themselves. The shop makes a small profit even if you do nothing. Your job is to do better.' },
  { title: 'Opportunities are on the left', text: 'There is always something worth doing. Click one to open it. The estimate shows the likely profit and the timer shows how long you have.' },
  { title: 'Set the rules', text: 'Here you choose how many of each item to keep and the most your clerks may pay. The Prices screen sets your markup.', screen: 'Stock' },
  { title: 'Send your champion', text: 'Give them gear from your stock, then pick a mission. Better gear means better odds, but gear on a mission is gear you cannot sell.', screen: 'Champion' },
  { title: 'Pay off the debt', text: 'Each of the five milestones opens new upgrades and a trade contact. If you are below zero gold for 5 days in a row, the shop closes.', screen: 'Shop' },
  { title: 'Time is yours', text: 'Press Space to pause or resume. Everything still works while paused, so take as long as you like.', screen: 'Stock' },
]
const go = (n: number) => { ui.guide = n < STEPS.length ? n : -1; const at = STEPS[ui.guide]?.screen; if (at) show(at); else changed() }

export function Tutorial() {
  const { guide } = useUi()
  const step = STEPS[guide]
  if (!step) return null
  const last = guide === STEPS.length - 1
  return <div class="guide" role="dialog" aria-label="Guide"><small>{guide + 1} of {STEPS.length}</small><h3>{step.title}</h3><p>{step.text}</p>
    <div class="row"><button class="primary" onClick={() => { go(guide + 1); if (last) setSpeed(1) }}>{last ? 'Open the shop' : 'Next'}</button>{!last && <button onClick={() => go(STEPS.length)}>Skip guide</button>}</div></div>
}
