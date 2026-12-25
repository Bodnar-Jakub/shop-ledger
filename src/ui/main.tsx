import { render } from 'preact'
import 'uplot/dist/uPlot.min.css'
import './style.css'
import './tavern.css'
import { App } from './App'
import { startClock } from './store'
import { fontsReady } from '../three/lettering'

void fontsReady().then(() => {
  render(<App />, document.getElementById('app')!)
  startClock()
})
