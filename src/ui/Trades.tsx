import { CATEGORIES } from '../sim/catalog'
import { CLASSES, madeFor, onlyFor, TRADES } from '../sim/classes'
import { FOLK } from '../sim/folk'
import { name, percent, title } from './format'

/** Says who can use an item, where not everyone can. */
export const Only = ({ item }: { item: string }) => { const t = onlyFor(item); return t ? <small class="only"> {t}</small> : null }

const list = (ids: string[]) => ids.map((id, i) => (i ? name(id).toLowerCase() : name(id))).join(', ')
export function Trades() {
  return <section class="trades" aria-label="Customer classes"><h3>Who shops here</h3><p class="hint">Goods made for a class sell to nobody else over the counter, but those customers accept about 8% more for them. Orders and other deals are open to all goods.</p>
    <div class="townpage">{CLASSES.map(c => { const t = TRADES[c], only = madeFor(c)
      const top = CATEGORIES.map(k => [k, t.wants[k]] as const).sort((a, b) => b[1] - a[1]).slice(0, 3)
      return <article key={c} class="card"><h3>{t.many} <small>{t.people} of {FOLK.length} people</small></h3><p>{t.text}</p>
        <p>{top.map(([k, n]) => `${title(k)} ${percent(n)}`).join(', ')}</p>
        <p class="hint">Favourites: {list(t.likes)}</p>
        {only.length > 0 && <p class="tip">Made for them: {list(only)}</p>}</article> })}</div>
  </section>
}
