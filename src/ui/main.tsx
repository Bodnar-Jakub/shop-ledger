import { render } from 'preact'
import 'uplot/dist/uPlot.min.css'
import './style.css'
import './tavern.css'
import { App } from './App'
import { startClock } from './store'

render(<App />, document.getElementById('app')!)
startClock()
