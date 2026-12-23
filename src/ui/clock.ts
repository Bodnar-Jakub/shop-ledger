export type Speed = 0 | 1 | 2 | 4
export const TICKS_PER_SECOND = 4

/** At most one second counts at a time, so a sleeping computer does not cost the player a week. */
export function ticksDue(elapsedMs: number, speed: Speed, carry: number, perSecond = TICKS_PER_SECOND): { ticks: number; carry: number } {
  if (!(elapsedMs > 0) || speed === 0) return { ticks: 0, carry }
  const due = carry + (Math.min(elapsedMs, 1000) / 1000) * perSecond * speed
  const ticks = Math.floor(due + 1e-9)
  return { ticks, carry: Math.max(0, due - ticks) }
}
