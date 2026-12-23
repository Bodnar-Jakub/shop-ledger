import type { GameState } from '../../sim/types'
import { leave, listSaves, load, type PauseOn, save, setPauseOn, ui, changed, useUi } from '../store'
import { gold } from '../format'

const PAUSES: [keyof PauseOn, string][] = [['warning', 'The shop is in the red'], ['champion', 'A champion returns'], ['opportunity', 'A new full-size opportunity appears'], ['day', 'A new day begins']]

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
  const { pauseOn } = useUi()
  return <div class="cards">
    <section class="card"><h3>Saves</h3><Slots playing /><p class="hint">The game also saves itself at the end of each day and when you close it. The backup is the last autosave from before you started or loaded another game, or went into the red.</p><button onClick={leave}>Save and return to title</button></section>
    <section class="card"><h3>Pause automatically when</h3>{PAUSES.map(([k, text]) => <label class="check" key={k}><input type="checkbox" checked={pauseOn[k]} onChange={e => setPauseOn(k, e.currentTarget.checked)} /> {text}</label>)}</section>
    <section class="card"><h3>Shortcuts</h3><dl class="facts"><dt>Space</dt><dd>Pause or resume</dd><dt>1 to 7</dt><dd>Switch screens</dd><dt>, and .</dt><dd>Slower and faster</dd><dt>O</dt><dd>Open the next opportunity</dd><dt>Esc</dt><dd>Close the open opportunity</dd></dl>
      <button onClick={() => { ui.guide = 0; changed() }}>Show the guide again</button><p class="hint">Game seed: {s.seed}</p></section>
  </div>
}
