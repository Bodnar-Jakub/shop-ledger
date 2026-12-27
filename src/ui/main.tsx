import { render } from 'preact'
import 'uplot/dist/uPlot.min.css'
import './style.css'
import './tavern.css'
import { fontsReady } from '../three/lettering'
import { loadGfx } from '../three/gfx'

const low = /"quality":"low"/.test(localStorage.getItem('options') ?? ''), root = document.getElementById('app')!, wait = document.createElement('p')
wait.className = 'loading'
wait.textContent = 'Opening the shop…'
root.append(wait)
// Models are made as their files are first read, so the game itself is only fetched once everything is there.
void Promise.all([fontsReady(), loadGfx(low ? 256 : 1024, part => { wait.style.setProperty('--part', String(part)) })]).then(async () => {
  const [{ App }, { startClock }] = await Promise.all([import('./App'), import('./store')])
  wait.remove()
  render(<App />, root)
  startClock()
}, e => { wait.textContent = `The shop could not be opened: ${e instanceof Error ? e.message : e}` })
