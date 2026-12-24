import { useEffect, useRef } from 'preact/hooks'
import { GameView, type Keys } from '../three/view'
import { act, choseQuality, capture, changed, close, open, putDown, pageFor, redraw, setSpeed, show, steering, togglePause, ui, useTarget, view } from './store'

const MOVES: Record<string, keyof Keys> = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run',
}
const typing = (e: Event) => !!(e.target as HTMLElement).closest?.('input:not([type=checkbox]):not([type=range]), select')

function onDown(e: KeyboardEvent): void {
  if (!ui.game || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'Tab') { e.preventDefault(); if (e.repeat || ui.guide >= 0) return; if (ui.panel?.kind === 'ledger') close(); else open({ kind: 'ledger' }); return }
  if (e.code === 'Escape' && ui.panel) (e.target as HTMLElement).blur?.()
  else if (typing(e)) return
  if (ui.strike && (e.code === 'KeyE' || e.code === 'Space')) { e.preventDefault(); if (!e.repeat) ui.strike(); return }
  if (ui.panel && performance.now() < ui.calm && (e.code === 'KeyE' || e.code === 'Space')) { e.preventDefault(); return }
  const v = view.current
  if (e.code === 'Escape' && ui.panel) close()
  else if (ui.panel?.kind === 'ledger' && pageFor(e.code)) show(pageFor(e.code)!)
  else if (e.code === 'Space') { if (!e.repeat) togglePause() }
  else if (ui.panel) { if (e.code === 'KeyE' && !e.repeat && ui.panel.kind !== 'haggle') close(); else return }
  else if (MOVES[e.code]) { if (v) v.keys[MOVES[e.code]] = true }
  else if (e.code === 'KeyE') { if (!e.repeat) useTarget() }
  else if (e.code === 'KeyQ') { if (!e.repeat) putDown() }
  else if (e.code === 'KeyX') { if (!e.repeat && ui.game?.world!.second) act({ type: 'swapHands' }) }
  else if (/^Digit[123]$/.test(e.code)) setSpeed(([1, 2, 4] as const)[Number(e.code[5]) - 1])
  else return
  e.preventDefault()
}

/** The 3D view, and everything the keyboard and mouse do in it. */
export function World() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current!
    try {
      view.current = new GameView(el, ui.options.quality)
      // Without a graphics card, start with what it can manage. A choice made in the settings stands.
      if (view.current.software() && !choseQuality()) { ui.options = { ...ui.options, quality: 'low' }; view.current.quality('low') }
    } catch (e) { console.warn(String(e)); ui.noGraphics = true; setTimeout(changed); return }
    const v = view.current
    v.reset()
    // The title warns when there is no graphics card to draw with.
    setTimeout(changed)
    const up = (e: KeyboardEvent) => {
      if (MOVES[e.code]) v.keys[MOVES[e.code]] = false
      // Buttons keep focus after a click; without this Space would press them again.
      if (e.key === ' ' && (e.target as HTMLElement).tagName === 'BUTTON') e.preventDefault()
    }
    let dragging = false
    const locked = () => document.pointerLockElement === el
    const move = (e: MouseEvent) => { if (locked() || dragging) { const k = 0.0005 * ui.options.mouse; v.look(e.movementX * k, e.movementY * k) } }
    const down = () => {
      if (ui.strike) return ui.strike()
      if (!steering()) return
      if (!ui.speed) return togglePause()
      if (locked()) return useTarget()
      // Where the mouse cannot be captured, holding a button turns the camera instead.
      dragging = true
      capture()
    }
    const release = () => { dragging = false }
    const freed = () => {
      ui.captured = locked()
      if (locked()) ui.letGo = 0
      if (locked() && !steering()) document.exitPointerLock()
      changed()
      if (locked()) return
      v.still()
      // A window closed again before the mouse was even free: take it back and play on.
      // The browser may report one release twice, so this lasts until the mouse is held again.
      if (performance.now() < ui.letGo) capture()
      else if (ui.game && !ui.panel && ui.speed) setSpeed(0)
    }
    const blur = () => { v.still(); dragging = false; if (ui.game && ui.speed) setSpeed(0) }
    const size = () => { v.resize(); redraw() }
    const lost = (e: Event) => e.preventDefault()
    // A dropdown that kept the focus would swallow every key after it.
    const chosen = (e: Event) => { if ((e.target as HTMLElement).tagName === 'SELECT') (e.target as HTMLElement).blur() }
    const all: [EventTarget, string, (e: never) => void][] = [[window, 'keydown', onDown], [window, 'keyup', up], [window, 'change', chosen], [window, 'mousemove', move], [el, 'mousedown', down], [window, 'mouseup', release], [document, 'pointerlockchange', freed], [window, 'blur', blur], [window, 'resize', size], [el, 'webglcontextlost', lost]]
    for (const [t, n, f] of all) t.addEventListener(n, f as EventListener)
    return () => { for (const [t, n, f] of all) t.removeEventListener(n, f as EventListener) }
  }, [])
  return <canvas ref={canvas} class="world" aria-label="The shop" data-testid="world" />
}
