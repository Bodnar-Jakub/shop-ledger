import type { Quality } from '../../three/view'
import type { GameState } from '../../sim/types'
import { gold, title } from '../format'
import { close, hear, leave, listSaves, load, type Options, save, setOption, setSpeed, ui, useUi } from '../store'

const PAUSES: [keyof Options, string][] = [['pauseLedger', 'The ledger or a shelf is open'], ['pauseTalk', 'You are haggling'], ['pauseWarning', 'The shop is in the red'], ['pauseDay', 'A new day begins'], ['pauseNews', 'The town crier has news']]
export const KEYS: [string, string][] = [['W A S D', 'Walk'], ['Mouse', 'Turn the camera'], ['Shift', 'Run'], ['E or click', 'Use what is marked'], ['X', 'Switch between two crates, once you have good boots'], ['Q', 'Put down what you carry'], ['Tab', 'Open or close the ledger'], ['1 to 9, 0, -', 'Switch ledger pages'], ['Space', 'Stop or start time'], ['1, 2, 3', 'Time at 1x, 2x or 4x while walking'], ['F11', 'Full screen'], ['Esc', 'Free the mouse, or close a window']]

export function Slots({ playing }: { playing: boolean }) {
  useUi()
  const known = listSaves()
  return <table aria-label="Saves"><tbody>{['auto', 'backup', '1', '2', '3'].map(slot => {
    const x = known.find(k => k.slot === slot)
    return <tr key={slot}><td class="text"><b>{slot === 'auto' ? 'Autosave' : slot === 'backup' ? 'Backup' : `Slot ${slot}`}</b></td>
      <td class="text">{!x ? 'Empty' : x.damaged ? <span class="neg">Damaged, cannot be loaded</span> : `Day ${x.day}, ${gold(x.gold!)} gold, milestone ${x.milestone} of 5`}</td>
      <td>{playing && /^\d$/.test(slot) && <button class="small" aria-label={`Save to slot ${slot}`} onClick={() => save(slot)}>Save</button>} <button class="small" aria-label={slot === 'auto' ? 'Load autosave' : slot === 'backup' ? 'Load backup' : `Load slot ${slot}`} disabled={!x || x.damaged} onClick={() => load(slot)}>Load</button></td></tr>
  })}</tbody></table>
}

export function Settings({ s }: { s: GameState }) {
  const { options } = useUi()
  return <div class="cards">
    <section class="card"><h3>Saves</h3><Slots playing /><p class="hint">The game also saves itself at the end of each day and when you close it. The backup is the last autosave from before you started or loaded another game, or went into the red.</p><button onClick={leave}>Save and return to title</button></section>
    <section class="card"><h3>Graphics, mouse and sound</h3>
      <div class="row" role="group" aria-label="Graphics quality">{(['low', 'medium', 'high'] as Quality[]).map(q => <button key={q} class={options.quality === q ? 'on' : ''} onClick={() => setOption('quality', q)}>{title(q)}</button>)}</div>
      <p class="hint">Low is plain and fast. Medium adds shadows and surface detail. High adds contact shadows, glow and film colour.</p>
      <label class="check">Mouse speed <input type="range" min="1" max="12" value={options.mouse} onInput={e => setOption('mouse', Number(e.currentTarget.value))} /> {options.mouse}</label>
      <label class="check">Volume <input type="range" min="0" max="10" value={options.volume} onInput={e => setOption('volume', Number(e.currentTarget.value))} onChange={() => hear('coins')} /> {options.volume || 'Off'}</label>
      <label class="check"><input type="checkbox" checked={options.fps} onChange={e => setOption('fps', e.currentTarget.checked)} /> Show frames per second</label>
      <label class="check"><input type="checkbox" checked={options.chatter} onChange={e => setOption('chatter', e.currentTarget.checked)} /> Show what people say around the shop</label>
      <label class="check"><input type="checkbox" checked={options.outdoors} onChange={e => setOption('outdoors', e.currentTarget.checked)} /> Play music and animals in the street</label>
      <h3>Stop time when</h3>{PAUSES.map(([k, text]) => <label class="check" key={k}><input type="checkbox" checked={options[k] as boolean} onChange={e => setOption(k, e.currentTarget.checked as never)} /> {text}</label>)}</section>
    <section class="card"><h3>Controls</h3><dl class="facts">{KEYS.map(([k, t]) => <><dt>{k}</dt><dd>{t}</dd></>)}</dl>
      <button onClick={() => { close(); document.exitPointerLock?.(); ui.guide = 0; setSpeed(0) }}>Show the guide again</button><p class="hint">Game seed: {s.seed}</p></section>
  </div>
}
