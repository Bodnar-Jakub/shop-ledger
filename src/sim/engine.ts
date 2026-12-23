import { rollUp } from './ledger'
import { initMarket, tickMarket } from './market'
import { DAY } from './state'
import { type Command, fail, type GameState, type Result } from './types'

export function newGame(seed: number): GameState {
  const s = {
    version: 1, seed, rng: seed | 0, tick: 0, nextId: 1, gold: 600, startGold: 600, ledger: [], totals: [], contacts: 0,
  } as unknown as GameState
  initMarket(s)
  return s
}

export function tick(s: GameState): void {
  s.tick++
  tickMarket(s)
  if (s.tick % DAY === 0) rollUp(s)
}

export function run(s: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) tick(s)
}

export function apply(_s: GameState, c: Command): Result {
  return fail(`Unknown command: ${c.type}`)
}
