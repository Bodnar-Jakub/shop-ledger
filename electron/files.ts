import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const SLOTS = ['auto', 'backup', '1', '2', '3'] as const
export interface SaveInfo { slot: string; damaged: boolean; day?: number; gold?: number; milestone?: number }

export class SaveFiles {
  constructor(private readonly dir: string) {}

  private path(slot: string): string {
    if (!SLOTS.includes(slot as never)) throw new Error('Unknown save slot')
    return join(this.dir, `slot-${slot}.json`)
  }

  read(slot: string): string | null {
    const p = this.path(slot)
    return existsSync(p) ? readFileSync(p, 'utf8') : null
  }

  /** Writes beside the old save and swaps them, so a crash cannot destroy both. */
  write(slot: string, text: string): void {
    const p = this.path(slot)
    mkdirSync(this.dir, { recursive: true })
    writeFileSync(`${p}.tmp`, text)
    renameSync(`${p}.tmp`, p)
  }

  list(): SaveInfo[] {
    const out: SaveInfo[] = []
    for (const slot of SLOTS) {
      try {
        const text = this.read(slot)
        if (text === null) continue
        const s = JSON.parse(text)
        if (typeof s.tick !== 'number' || typeof s.gold !== 'number') throw new Error('damaged')
        out.push({ slot, damaged: false, day: Math.floor(s.tick / 720) + 1, gold: s.gold, milestone: s.campaign?.milestone ?? 0 })
      } catch { out.push({ slot, damaged: true }) }
    }
    return out
  }
}
