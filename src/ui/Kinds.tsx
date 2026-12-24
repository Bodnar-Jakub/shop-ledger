import { CATEGORIES, type Category, type Item } from '../sim/catalog'
import { title } from './format'

/** Buttons that narrow a list of recipes to one kind of goods. */
export function Kinds({ items, only, set }: { items: Item[]; only: Category | null; set(c: Category | null): void }) {
  return <div class="row narrow" role="group" aria-label="Which recipes to show">
    <button class={`small ${only ? '' : 'on'}`} aria-pressed={!only} onClick={() => set(null)}>All <small>{items.length}</small></button>
    {CATEGORIES.map(c => { const n = items.filter(i => i.category === c).length; return n > 0 && <button key={c} class={`small ${only === c ? 'on' : ''}`} aria-pressed={only === c} onClick={() => set(only === c ? null : c)}>{title(c)} <small>{n}</small></button> })}
  </div>
}
