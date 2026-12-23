import { clockOf } from '../sim/state'
import type { GameState } from '../sim/types'
import { signed } from './format'

export function Log({ s }: { s: GameState }) {
  return (
    <section class="log" aria-label="Shop log">
      <h2>Shop log</h2>
      <ol>{s.log.slice(-60).reverse().map((l, i) => (
        <li key={s.log.length - i} class={l.tone}><time>{clockOf(l.tick)}</time><span>{l.text}</span>{l.amount !== undefined && <b class={l.amount < 0 ? 'neg' : 'pos'}>{signed(l.amount)}</b>}</li>
      ))}</ol>
    </section>
  )
}
