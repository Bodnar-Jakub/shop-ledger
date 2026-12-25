import { useEffect, useState } from 'preact/hooks'
import { deserialize, serialize } from '../sim/save'
import { tell } from '../sim/cellar'
import { applyShop, newShop, type ShopCommand, tickShop } from '../sim/shop'
import { nameOf } from '../sim/feats'
import { relicOf } from '../sim/relics'
import { dayOf } from '../sim/state'
import type { GameState } from '../sim/types'
import type { Act } from '../three/targets'
import type { GameView, Quality } from '../three/view'
import { morning } from '../sim/news'
import { seasonNews } from '../sim/seasons'
import { NIGHT_STALL } from '../sim/layout'
import { nightNews, phase } from '../sim/night'
import { rivalNews } from '../sim/rival'
import { type Speed, ticksDue } from './clock'
import { type Ears, heard, listen, OUTDOORS, type SoundName } from './heard'
import { play, setVolume } from './sound'

export interface SaveInfo { slot: string; damaged: boolean; day?: number; gold?: number; milestone?: number }
interface Saves { list(): SaveInfo[]; read(slot: string): string | null; write(slot: string, text: string): void }

/** Used only when the page runs in a plain browser during development. */
const browserSaves: Saves = {
  list: () => ['auto', 'backup', '1', '2', '3'].flatMap((slot): SaveInfo[] => {
    const text = localStorage.getItem(`save-${slot}`)
    if (!text) return []
    const r = deserialize(text)
    return r.ok ? [{ slot, damaged: false, day: dayOf(r.state.tick), gold: r.state.gold, milestone: r.state.campaign.milestone }] : [{ slot, damaged: true }]
  }),
  read: slot => localStorage.getItem(`save-${slot}`),
  write: (slot, text) => localStorage.setItem(`save-${slot}`, text),
}
const saves: Saves = (window as unknown as { saves?: Saves }).saves ?? browserSaves

/** An eight-minute day at normal speed. */
const TICKS_PER_SECOND = 1.5
export const SCREENS = ['Goods', 'Prices', 'Helpers', 'Upgrades', 'Market', 'Reports', 'Deals', 'Champion', 'Cellar', 'Settings', 'Achievements', 'Shelves', 'Relics'] as const
/** The key that opens each page, as printed and as pressed. */
export const PAGE_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', '[']
const PAGE_CODES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(n => `Digit${n}`).concat('Minus', 'Equal', 'BracketLeft')
export const pageFor = (code: string): Screen | undefined => SCREENS[PAGE_CODES.indexOf(code)]
export type Screen = (typeof SCREENS)[number]
export type Panel = { kind: 'ledger' } | { kind: 'haggle' } | { kind: 'shelf'; shelf: number } | { kind: 'rack' } | { kind: 'forge' } | { kind: 'bench' } | { kind: 'mend' | 'goblin'; helper: string } | { kind: 'rival' } | { kind: 'stall'; stall: number } | { kind: 'night' } | { kind: 'nightover' }
export interface Options { quality: Quality; mouse: number; /** 0 to 10. */ volume: number; /** Shows frames per second. */ fps: boolean; pauseLedger: boolean; pauseTalk: boolean; pauseWarning: boolean; pauseDay: boolean; pauseNews: boolean; /** Speech over customers' heads. */ chatter: boolean; /** Music, hooves and animals outside. */ outdoors: boolean; /** Every figure in the ledger, and the shop log beside it. */ advanced: boolean }
const DEFAULTS: Options = { quality: 'high', mouse: 5, volume: 6, fps: false, pauseLedger: true, pauseTalk: true, pauseWarning: true, pauseDay: false, pauseNews: false, chatter: true, outdoors: true, advanced: false }
export const choseQuality = () => /"quality"/.test(localStorage.getItem('options') ?? '')
function stored(): Options { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('options') ?? '{}') } } catch { return DEFAULTS } }

export const ui = {
  game: null as GameState | null,
  speed: 0 as Speed,
  resume: 1 as Speed,
  /** Speed to return to when a panel that stopped time closes. */
  held: 0 as Speed,
  panel: null as Panel | null,
  screen: 'Goods' as Screen,
  /** The champion whose page is shown. */
  hero: '',
  prompt: '',
  fps: 0,
  notice: null as { text: string; tone: 'bad' | 'good' | 'info' } | null,
  options: stored(),
  guide: -1,
  /** The day whose news is pinned up, or 0. */
  crier: 0,
  wonSeen: false,
  noGraphics: false,
  captured: false,
  /** While timing strikes, E, Space and clicks go here. */
  strike: null as (() => void) | null,
  /** How time stood before the timing began. */
  before: null as { speed: Speed; held: Speed } | null,
  /** The results of a night market have not been shown yet. */
  tally: false,
  /** Until then, a last press meant for the timing does nothing else. */
  calm: 0,
  /** Until then, losing the mouse is the game's own doing and not the player pressing Esc. */
  letGo: 0,
}
export const view = { current: null as GameView | null }

const listeners = new Set<() => void>()
export function changed(): void { for (const f of [...listeners]) f() }
export function useUi(): typeof ui {
  const [, redraw] = useState(0)
  useEffect(() => { const f = () => redraw(n => n + 1); listeners.add(f); return () => { listeners.delete(f) } }, [])
  return ui
}

export const hear = (name: SoundName, near = 1) => play(name, ui.options.volume, near)
/** What was last heard in this game. Nothing is played for a game that was just opened. */
let ears: Ears | null = null
/** Ledger entries already shown as rising numbers. Old ones are folded away overnight, so it may shrink. */
let paidUpTo = 0
/** Achievements already announced. */
let earned = 0
/** Levels of all relics found, to notice a new one. */
let relics = 0
const SALES = new Set(['sale', 'haggle', 'relic'])
function hearGame(s: GameState): void {
  const now = listen(s)
  if (ears) for (const x of heard(ears, now)) hear(x)
  const got = Object.keys(s.world!.feats)
  if (ears && got.length > earned) { notify(`Achievement: ${got.slice(earned).map(nameOf).join(', ')}`, 'good'); hear('milestone') }
  earned = got.length
  const all = Object.values(s.world!.relics.owned).reduce((a, n) => a + n, 0)
  if (ears && all > relics && s.world!.relics.fresh.length) { notify(`Relic found: ${relicOf(s.world!.relics.fresh.at(-1)!)!.name}`, 'good'); hear('milestone') }
  relics = all
  if (ears && paidUpTo <= s.ledger.length) {
    const made = s.ledger.slice(paidUpTo).reduce((a, e) => a + (SALES.has(e.cause.kind) && e.cause.ref !== 'night' ? e.amount : 0), 0)
    if (made) view.current?.earned(made)
    const sold = s.ledger.slice(paidUpTo).reduce((a, e) => a + (e.cause.kind === 'night' || (e.cause.kind === 'relic' && e.cause.ref === 'night') ? e.amount : 0), 0)
    if (sold) view.current?.earned(sold, [NIGHT_STALL[0] - 0.4, NIGHT_STALL[1]])
  }
  paidUpTo = s.ledger.length
  if (ears && s.world!.night.held > nights) ui.tally = true
  nights = s.world!.night.held
  showTally()
  if (ears && now.day > ears.day && news(s)) tellNews(now.day)
  ears = now
}

/** Night markets you have had a stall at. */
let nights = 0
/** The results wait until no other window is open. */
function showTally(): void { if (ui.tally && !ui.panel && !ui.strike) { ui.tally = false; open({ kind: 'nightover' }) } }

const news = (s: GameState) => { const { over, begun, soon } = morning(s); return over.length + begun.length + soon.length > 0 || !!seasonNews(s) || !!rivalNews(s) || !!nightNews(s) }
let crierTimer = 0
/** Long enough to read, then it folds itself away. The corner of the screen keeps the short version. */
function tellNews(day: number): void {
  ui.crier = day
  hear('notice')
  clearTimeout(crierTimer)
  crierTimer = window.setTimeout(() => { ui.crier = 0; changed() }, 14_000)
}

let noticeTimer = 0
export function notify(text: string, tone: 'bad' | 'good' | 'info' = 'info'): void {
  ui.notice = { text, tone }
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => { ui.notice = null; changed() }, 4500)
  changed()
}

/** Sends a command to the simulation. A refusal is shown and nothing changes. */
export function send(c: ShopCommand): boolean {
  if (!ui.game) return false
  const r = applyShop(ui.game, c)
  if (!r.ok) notify(r.error, 'bad')
  else { ui.notice = null; hearGame(ui.game) }
  closeStale()
  changed()
  return r.ok
}

export function setSpeed(speed: Speed): void {
  if (ui.game?.campaign.mode === 'bankrupt') speed = 0
  if (speed) ui.resume = speed
  ui.held = 0
  ui.speed = speed
  changed()
}
export function togglePause(): void { setSpeed(ui.speed ? 0 : ui.resume); if (ui.speed) capture() }
export function show(screen: Screen): void { if (ui.screen !== screen) hear('page'); ui.screen = screen; changed() }
export function setOption<K extends keyof Options>(key: K, value: Options[K]): void {
  ui.options = { ...ui.options, [key]: value }
  localStorage.setItem('options', JSON.stringify(ui.options))
  if (key === 'quality') view.current?.quality(value as Quality)
  if (key === 'volume') setVolume(value as number)
  changed()
}

/** Walking is steered with the mouse. Menus, the guide and endings need a pointer instead. */
export const steering = () => !!ui.game && !ui.panel && ui.guide < 0 && ui.game.campaign.mode !== 'bankrupt' && (ui.game.campaign.mode !== 'endless' || ui.wonSeen)
/** If the browser refuses, a click on the scene tries again. */
export function capture(): void {
  if (steering()) void Promise.resolve(document.querySelector<HTMLCanvasElement>('canvas.world')?.requestPointerLock()).catch(() => {})
}

/** The timing needs time to run, whatever stopped it. */
export function beginStrikes(strike: () => void): void {
  ui.before = { speed: ui.speed, held: ui.held }
  if (!ui.speed) { ui.speed = ui.held || ui.resume; ui.held = 0 }
  ui.strike = strike
  changed()
}
/** Leaves time as it was before, at the speed chosen since, or stopped if the player stopped it. */
export function endStrikes(): void {
  const b = ui.before
  ui.strike = ui.before = null
  if (!b) return
  ui.calm = performance.now() + 700
  if (!b.speed) { if (b.held) ui.held = ui.speed; ui.speed = 0 }
  if (ui.game?.world!.making) applyShop(ui.game, { type: 'giveUp' })
  changed()
}

export function open(panel: Panel): void {
  endStrikes()
  ui.panel = panel
  if (panel.kind === 'ledger') hear('ledger')
  view.current?.still()
  if (document.pointerLockElement) { ui.letGo = performance.now() + 1000; document.exitPointerLock() }
  if (ui.speed && (panel.kind === 'haggle' ? ui.options.pauseTalk : ui.options.pauseLedger)) { ui.held = ui.speed; ui.speed = 0 }
  changed()
}
/** Closing a window always starts time again, whatever had stopped it. */
export function close(): void {
  endStrikes()
  ui.panel = null
  if (!ui.speed && ui.game?.campaign.mode !== 'bankrupt') ui.speed = ui.held || ui.resume
  ui.held = 0
  capture()
  showTally()
  changed()
}
/** The conversation is over once the haggle is. */
function closeStale(): void { if (ui.panel?.kind === 'night' && ui.game && ['none', 'over'].includes(phase(ui.game))) close(); if (ui.panel?.kind === 'haggle' && !ui.game?.haggles.length) close() }

/** Carrying takes time, so it waits while time is stopped. In a window it does not have to: time starts when that closes. */
const HANDS = new Set(['takeCrate', 'takeStore', 'stow', 'shelve', 'unshelve', 'putDown', 'feed', 'sellNight'])
const PAGES: Partial<Record<string, Screen>> = { deals: 'Deals', champion: 'Champion', cellar: 'Cellar' }
const FED = { nothing: 'nothing', coins: 'spit', item: 'spit', rare: 'gift', blessing: 'bless', curse: 'curse', jackpot: 'hoard' } as const
let rushed = 0
export function act(a: Act): void {
  if (HANDS.has(a.type) && !ui.speed && !ui.panel) return notify('Time is stopped. Press Space to go on.')
  if (a.type === 'open') {
    const page = PAGES[a.what]
    if (page) { ui.screen = page; if (a.champion) ui.hero = a.champion; return open({ kind: 'ledger' }) }
    // A press too many while selling fast must not open a window.
    if (a.what === 'night' && performance.now() < rushed) return
    if (a.what === 'rival') send({ type: 'readPrices' })
    return openMenu(a)
  }
  if (!send(a)) return
  if (a.type === 'sellNight') rushed = performance.now() + 1500
  if (a.type === 'serve' && ui.game!.haggles.length) open({ kind: 'haggle' })
  if (a.type === 'feed') {
    const f = ui.game!.world!.cellar.history.at(-1)!
    view.current?.fed(f.outcome)
    hear(FED[f.outcome])
    notify(`${tell(f)}.`, f.outcome === 'nothing' ? 'info' : f.outcome === 'curse' ? 'bad' : 'good')
  }
}
function openMenu(a: Extract<Act, { type: 'open' }>): void {
  open(a.what === 'shelf' ? { kind: 'shelf', shelf: a.shelf! } : a.what === 'stall' ? { kind: 'stall', stall: a.stall! } : a.what === 'mend' || a.what === 'goblin' ? { kind: a.what, helper: a.helper! } : { kind: a.what as 'rack' })
}
export function useTarget(): void { const t = ui.game && view.current?.retarget(ui.game); if (t) act(t.act) }
export function putDown(): void {
  const v = view.current
  if (!ui.game?.world!.hands || !v) return
  const [x, z] = v.dropSpot(ui.game)
  act({ type: 'putDown', x, z })
}

function begin(s: GameState): void {
  if (s.world!.making) applyShop(s, { type: 'giveUp' })
  Object.assign(ui, { game: s, speed: 0, held: 0, resume: 1, panel: null, strike: null, before: null, notice: null, crier: 0, tally: false, wonSeen: s.campaign.mode === 'endless' && s.campaign.finishedAt !== s.tick, screen: 'Goods', hero: '' })
  view.current?.reset()
  earned = Object.keys(s.world!.feats).length
  nights = s.world!.night.held
  ears = listen(s)
  paidUpTo = s.ledger.length
}
export function start(seed: number): void {
  backUp()
  begin(newShop(seed))
  ui.guide = 0
  changed()
}
export function leave(): void { save('auto', true); view.current?.reset(); redraw(); Object.assign(ui, { game: null, speed: 0, held: 0, panel: null, strike: null, before: null }); changed() }

export function listSaves(): SaveInfo[] { try { return saves.list() } catch { return [] } }
export function save(slot: string, quiet = false): void {
  // A bankrupt shop has no future, so it must not replace a save that does.
  if (!ui.game || ui.game.campaign.mode === 'bankrupt') return
  try {
    saves.write(slot, serialize(ui.game))
    if (!quiet) notify(`Saved to slot ${slot}.`, 'good')
  } catch { notify('The game could not be saved. Check that the disk is not full.', 'bad') }
}
/** Keeps the autosave from being lost when something is about to replace it. Barely started games are not worth keeping, and one in the red must not replace a healthy one. */
function backUp(): void {
  try {
    const text = saves.read('auto')
    const r = text === null ? null : deserialize(text)
    if (text !== null && r?.ok && dayOf(r.state.tick) > 2 && !r.state.campaign.warningDays) saves.write('backup', text)
  } catch { /* the game itself is unaffected */ }
}
export function load(slot: string): void {
  let text: string | null = null
  try { text = saves.read(slot) } catch { /* reported below */ }
  const r = text === null ? { ok: false as const, error: 'That save could not be found.' } : deserialize(text)
  if (!r.ok) { notify(r.error, 'bad'); return }
  if (!r.state.world) { notify('This save is from the 2D game and cannot be opened here.', 'bad'); return }
  // A bankrupt shop is not worth keeping, and must not push out the way back.
  if (ui.game && ui.game.campaign.mode !== 'bankrupt') { save('auto', true); backUp() }
  begin(r.state)
  ui.guide = -1
  changed()
}

/** Runs one tick and reports whether something happened that the player wants to pause for. */
function step(s: GameState): string | null {
  const { warningDays } = s.campaign
  const day = dayOf(s.tick)
  tickShop(s)
  if (dayOf(s.tick) !== day) {
    // The last autosave from before the trouble started is the way back.
    if (s.campaign.warningDays === 1 && warningDays === 0) backUp()
    save('auto', true)
    if (ui.options.pauseDay) return `Day ${dayOf(s.tick)} begins.`
    if (ui.options.pauseNews && news(s)) return 'There is news in town.'
  }
  if (s.campaign.mode === 'bankrupt') return 'The shop has gone bankrupt.'
  if (ui.options.pauseWarning && s.campaign.warningDays > warningDays) return 'The shop is in the red.'
  return null
}

let last = performance.now(), carry = 0, frames = 0, counted = last
/** How often the title picture came late; at 4 it stays still. */
let idle = 0, late = 0
/** Draws the title picture afresh, after the window changed or a game closed. */
export const redraw = () => { idle = 99; late = 0 }
function frame(now: number): void {
  requestAnimationFrame(frame)
  const elapsed = Math.min(now - last, 1000), s = ui.game
  last = now
  frames++
  if (now - counted >= 500) { const n = Math.round((frames * 1000) / (now - counted)); frames = 0; counted = now; if (n !== ui.fps) { ui.fps = n; if (ui.options.fps) changed() } }
  // Behind the title, thirty pictures a second are plenty.
  // On a slow machine the backdrop stops moving and stays as a still picture.
  if (!s) {
    if (elapsed > 150) late++
    idle += elapsed
    if (idle > 30 && late < 4 && view.current) { view.current.backdrop(Math.min(idle, 100) / 1000); idle = 0; if (view.current.software()) late = 4 }
    return
  }
  const due = ticksDue(elapsed, ui.speed, carry, TICKS_PER_SECOND)
  carry = due.carry
  for (let i = 0; i < due.ticks; i++) {
    const why = step(s)
    if (why) { setSpeed(0); notify(why); if (s.campaign.mode === 'bankrupt') document.exitPointerLock?.(); break }
  }
  if (due.ticks) { hearGame(s); closeStale() }
  const v = view.current
  if (v) v.chatter = ui.options.chatter
  if (v) v.render(s, s.tick + carry, Math.min(elapsed, 100) / 1000, ui.speed > 0 && !ui.panel, ui.speed, !!ui.strike)
  for (const [name, near] of v?.noises.splice(0) ?? []) if (ui.options.outdoors || !OUTDOORS.has(name)) hear(name, near)
  const prompt = v?.target?.label ?? ''
  if (due.ticks || prompt !== ui.prompt) { ui.prompt = prompt; changed() }
}

export function startClock(): void {
  requestAnimationFrame(frame)
  window.addEventListener('beforeunload', () => save('auto', true))
}
