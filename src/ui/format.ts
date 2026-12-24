import { byId } from '../sim/catalog'

export const gold = (n: number) => Math.round(n).toLocaleString('en-US')
export const signed = (n: number) => `${Math.round(n) > 0 ? '+' : ''}${gold(n)}`
/** Real time left at normal speed. */
export const left = (ticks: number) => { const s = Math.max(0, Math.ceil(ticks / 1.5)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
/** Green for a good number and red for a bad one. When `good` is the smaller of the two, less is better. */
export const tint = (x: number, good: number, bad: number): string => good > bad ? (x >= good ? 'pos' : x <= bad ? 'neg' : '') : (x <= good ? 'pos' : x >= bad ? 'neg' : '')
export const sign = (x: number): string => (Math.round(x) > 0 ? 'pos' : Math.round(x) < 0 ? 'neg' : '')
export const forDays = (n: number) => (n === 1 ? '1 day' : n === 0.5 ? 'half a day' : `${n} days`)
export const name = (id: string) => byId(id).name
export const title = (s: string) => s[0].toUpperCase() + s.slice(1)
export const percent = (x: number) => `${Math.round(x * 100)}%`
