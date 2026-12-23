import { byId } from '../sim/catalog'

export const gold = (n: number) => Math.round(n).toLocaleString('en-US')
export const signed = (n: number) => `${Math.round(n) > 0 ? '+' : ''}${gold(n)}`
export const name = (id: string) => byId(id).name
export const title = (s: string) => s[0].toUpperCase() + s.slice(1)
export const percent = (x: number) => `${Math.round(x * 100)}%`
