/** mulberry32. The position lives in the state so saves resume exactly. */
export function rand(s: { rng: number }): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0
  let t = s.rng
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const randInt = (s: { rng: number }, min: number, max: number) => min + Math.floor(rand(s) * (max - min + 1))
export const between = (s: { rng: number }, min: number, max: number) => min + rand(s) * (max - min)
export const pick = <T>(s: { rng: number }, xs: readonly T[]): T => xs[Math.floor(rand(s) * xs.length)]
