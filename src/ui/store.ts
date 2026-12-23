import { useEffect, useState } from 'preact/hooks'
import { apply, newGame, tick } from '../sim/engine'
import { deserialize, serialize } from '../sim/save'
import { dayOf } from '../sim/state'
import type { Command, GameState } from '../sim/types'
import { type Speed, ticksDue } from './clock'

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

export const SCREENS = ['Stock', 'Prices', 'Shop', 'Market', 'Champion', 'Reports', 'Settings'] as const
export type Screen = (typeof SCREENS)[number]
export type PauseOn = { warning: boolean; champion: boolean; opportunity: boolean; day: boolean }
const PAUSE_DEFAULT: PauseOn = { warning: true, champion: true, opportunity: false, day: false }

function stored<T extends object>(key: string, fallback: T): T {
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(key) ?? '{}') } } catch { return fallback }
}

export const ui = {
  game: null as GameState | null,
  speed: 0 as Speed,
  resume: 1 as Speed,
  screen: 'Stock' as Screen,
  selected: null as string | null,
  notice: null as { text: string; tone: 'bad' | 'good' | 'info' } | null,
  pauseOn: stored('pauseOn', PAUSE_DEFAULT),
  guide: -1,
  wonSeen: false,
}

const listeners = new Set<() => void>()
export function changed(): void { for (const f of [...listeners]) f() }
export function useUi(): typeof ui {
  const [, redraw] = useState(0)
  useEffect(() => { const f = () => redraw(n => n + 1); listeners.add(f); return () => { listeners.delete(f) } }, [])
  return ui
}

let noticeTimer = 0
export function notify(text: string, tone: 'bad' | 'good' | 'info' = 'info'): void {
  ui.notice = { text, tone }
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => { ui.notice = null; changed() }, 4500)
  changed()
}

/** Sends a command to the simulation. A refusal is shown and nothing changes. */
export function send(c: Command): boolean {
  if (!ui.game) return false
  const r = apply(ui.game, c)
  if (!r.ok) notify(r.error, 'bad')
  else ui.notice = null
  changed()
  return r.ok
}

export function setSpeed(speed: Speed): void {
  if (ui.game?.campaign.mode === 'bankrupt') speed = 0
  if (speed) ui.resume = speed
  ui.speed = speed
  changed()
}
export const togglePause = () => setSpeed(ui.speed ? 0 : ui.resume)
export function show(screen: Screen): void { ui.screen = screen; changed() }
export function select(id: string | null): void { ui.selected = id; changed() }
export function setPauseOn(key: keyof PauseOn, on: boolean): void {
  ui.pauseOn = { ...ui.pauseOn, [key]: on }
  localStorage.setItem('pauseOn', JSON.stringify(ui.pauseOn))
  changed()
}

function begin(s: GameState): void {
  ui.game = s
  ui.speed = 0
  ui.resume = 1
  ui.selected = null
  ui.notice = null
  ui.wonSeen = s.campaign.mode === 'endless'
  ui.screen = 'Stock'
}
export function start(seed: number): void {
  backUp()
  begin(newGame(seed))
  ui.guide = 0
  changed()
}
export function leave(): void { save('auto', true); ui.game = null; ui.speed = 0; changed() }

export function listSaves(): SaveInfo[] { try { return saves.list() } catch { return [] } }
export function save(slot: string, quiet = false): void {
  // A bankrupt shop has no future, so it must not replace a save that does.
  if (!ui.game || ui.game.campaign.mode === 'bankrupt') return
  try {
    saves.write(slot, serialize(ui.game))
    if (!quiet) notify(`Saved to slot ${slot}.`, 'good')
  } catch { notify('The game could not be saved. Check that the disk is not full.', 'bad') }
}
/** Keeps the autosave from being lost when something is about to replace it. Barely started games are not worth keeping. */
function backUp(): void {
  try {
    const text = saves.read('auto')
    const r = text === null ? null : deserialize(text)
    if (text !== null && r?.ok && dayOf(r.state.tick) > 2) saves.write('backup', text)
  } catch { /* the game itself is unaffected */ }
}
export function load(slot: string): void {
  let text: string | null = null
  try { text = saves.read(slot) } catch { /* reported below */ }
  const r = text === null ? { ok: false as const, error: 'That save could not be found.' } : deserialize(text)
  if (!r.ok) { notify(r.error, 'bad'); return }
  if (ui.game) { save('auto', true); backUp() }
  begin(r.state)
  ui.guide = -1
  changed()
}

/** Runs one tick and reports whether something happened that the player wants to pause for. */
function step(s: GameState): string | null {
  const { warningDays } = s.campaign
  const report = s.missionReports.at(-1)?.id
  const known = new Set(s.opportunities.map(o => o.id))
  const day = dayOf(s.tick)
  tick(s)
  if (dayOf(s.tick) !== day) {
    // The last autosave from before the trouble started is the way back.
    if (s.campaign.warningDays === 1 && warningDays === 0) backUp()
    save('auto', true)
    if (ui.pauseOn.day) return `Day ${dayOf(s.tick)} begins.`
  }
  if (s.campaign.mode === 'bankrupt') return 'The shop has gone bankrupt.'
  if (ui.pauseOn.warning && s.campaign.warningDays > warningDays) return 'The shop is in the red.'
  const last = s.missionReports.at(-1)
  if (ui.pauseOn.champion && last && last.id !== report) return `${last.champion} is back: ${last.mission}, ${last.success ? 'success' : 'failed'}.`
  if (ui.pauseOn.opportunity && s.opportunities.some(o => o.pool > 0 && !known.has(o.id))) return 'New opportunity.'
  return null
}

let last = performance.now(), carry = 0
export function frame(now: number): void {
  const due = ticksDue(now - last, ui.game ? ui.speed : 0, carry)
  last = now
  carry = due.carry
  if (!due.ticks || !ui.game) return
  for (let i = 0; i < due.ticks; i++) {
    const why = step(ui.game)
    if (why) { setSpeed(0); notify(why); break }
  }
  changed()
}

export function startClock(): void {
  setInterval(() => frame(performance.now()), 50)
  window.addEventListener('beforeunload', () => save('auto', true))
}
