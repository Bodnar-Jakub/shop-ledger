import type { GameState } from './types'

export interface LogLine { tick: number; tone: 'sale' | 'good' | 'bad' | 'info'; text: string; amount?: number }

export function log(s: GameState, tone: LogLine['tone'], text: string, amount?: number): void {
  s.log.push(amount === undefined ? { tick: s.tick, tone, text } : { tick: s.tick, tone, text, amount })
  if (s.log.length > 150) s.log.splice(0, s.log.length - 150)
}
