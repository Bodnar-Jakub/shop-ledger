import { Pic } from '../Pic'
import { useState } from 'preact/hooks'
import { type Item, ITEMS } from '../../sim/catalog'
import { marketPrice, priceHistory } from '../../sim/market'
import { dayOf } from '../../sim/state'
import type { GameState } from '../../sim/types'
import { Chart } from '../Chart'
import { gold, title } from '../format'
import { Mark, SeasonCard, TownPage } from '../News'
import { NightCard } from '../Night'
import { RivalCard } from '../Rival'
import { ui } from '../store'
import { Only, Trades } from '../Trades'
import { type Column, Table } from '../Table'

export function Market({ s }: { s: GameState }) {
  const [item, setItem] = useState('iron_sword')
  const change = (i: Item) => { const h = priceHistory(s, i.id); const then = h[Math.max(0, h.length - 8)]; return (marketPrice(s, i.id) - then) / then }
  const columns: Column<Item>[] = [
    { id: 'item', label: 'Item', text: true, value: i => i.name, show: i => <><Pic item={i.id} size={30} />{i.name} <Mark s={s} kind={i.category} /><Only item={i.id} /></> },
    { id: 'category', label: 'Type', text: true, extra: true, value: i => title(i.category) },
    { id: 'price', label: 'Price', value: i => marketPrice(s, i.id), show: i => gold(marketPrice(s, i.id)) },
    { id: 'usual', label: 'Usual', extra: true, value: i => i.basePrice },
    { id: 'versus', label: 'Against usual', value: i => marketPrice(s, i.id) / i.basePrice, show: i => <Change x={marketPrice(s, i.id) / i.basePrice - 1} /> },
    { id: 'change', label: '7-day change', extra: true, value: change, show: i => <Change x={change(i)} /> },
  ]
  const h = priceHistory(s, item)
  const today = dayOf(s.tick)
  return <>
    <SeasonCard s={s} />
    <TownPage s={s} />
    <NightCard s={s} />
    <RivalCard s={s} />
    <Chart label={`${ITEMS.find(i => i.id === item)!.name}, daily price`} days={h.map((_, i) => today - h.length + 1 + i)} values={h} />
    {ui.options.advanced && <Trades />}
    <Table label="Market" rows={ITEMS} columns={columns} id={i => i.id} pick={i => setItem(i.id)} picked={item} />
  </>
}
const Change = ({ x }: { x: number }) => <span class={x > 0.005 ? 'pos' : x < -0.005 ? 'neg' : ''}>{x > 0 ? '+' : ''}{Math.round(x * 100)}%</span>
