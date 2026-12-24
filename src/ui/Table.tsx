import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { useUi } from './store'

export interface Column<T> { id: string; label: string; value(row: T): number | string; show?(row: T): ComponentChildren; text?: boolean; hint?: string; /** Shown only with advanced stats on. Never for a control or a warning. */ extra?: boolean }
interface Props<T> { label: string; rows: T[]; columns: Column<T>[]; id(row: T): string; sort?: string; descending?: boolean; pick?(row: T): void; picked?: string | null; empty?: string }

export function Table<T>({ label, rows, columns: all, id, sort, descending = false, pick, picked, empty }: Props<T>) {
  const { options } = useUi(), columns = options.advanced ? all : all.filter(c => !c.extra)
  const [by, setBy] = useState({ id: sort ?? '', down: descending })
  const col = columns.find(c => c.id === by.id)
  const sorted = col ? [...rows].sort((a, b) => {
    const x = col.value(a), y = col.value(b)
    return (typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)) * (by.down ? -1 : 1)
  }) : rows
  return (
    <div class={columns.length < 6 ? 'scroll few' : 'scroll'}>
      <table aria-label={label}>
        <thead><tr>{columns.map(c => (
          <th key={c.id} class={c.text ? 'text' : ''} aria-sort={by.id === c.id ? (by.down ? 'descending' : 'ascending') : 'none'}>
            <button title={c.hint} onClick={() => setBy(b => ({ id: c.id, down: b.id === c.id ? !b.down : !c.text }))}>{c.label}<i>{by.id === c.id ? (by.down ? ' ▾' : ' ▴') : ''}</i></button>
          </th>))}</tr></thead>
        <tbody>
          {sorted.map(r => (
            <tr key={id(r)} class={`${pick ? 'can' : ''}${picked === id(r) ? ' on' : ''}`} onClick={pick && (e => { if (!(e.target as HTMLElement).closest('input,button,select')) pick(r) })}>
              {columns.map(c => <td key={c.id} class={c.text ? 'text' : ''}>{c.show ? c.show(r) : c.value(r)}</td>)}
            </tr>
          ))}
          {!rows.length && <tr><td class="text none" colSpan={columns.length}>{empty ?? 'Nothing here yet.'}</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
