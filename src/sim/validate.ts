/** Accepts a whole number, or text holding one, within range. Anything else is null. */
export function wholeNumber(value: unknown, min: number, max: number): number | null {
  if (typeof value === 'string') {
    if (!/^\s*-?\d+\s*$/.test(value)) return null
    value = Number(value)
  }
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) return null
  return value
}
