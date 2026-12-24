import { ITEMS } from '../sim/catalog'

/** Pictures in a row of items.png, which lists the catalogue in order. `npx tsx tools/photos.ts any sheet` takes it anew. */
export const ACROSS = 10
const place = new Map(ITEMS.map((i, n) => [i.id, n])), ROWS = Math.ceil(ITEMS.length / ACROSS)
/** A small picture of an item. The name always stands beside it, so it is skipped when read aloud. */
export function Pic({ item, size = 26 }: { item: string; size?: number }) {
  const n = place.get(item) ?? 0
  return <i class="pic" aria-hidden="true" style={{ width: `${size}px`, height: `${size}px`, backgroundSize: `${ACROSS * 100}% ${ROWS * 100}%`, backgroundPosition: `${((n % ACROSS) / (ACROSS - 1)) * 100}% ${(Math.floor(n / ACROSS) / (ROWS - 1)) * 100}%` }} />
}
