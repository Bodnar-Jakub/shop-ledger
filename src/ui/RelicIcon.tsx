/** Pictures rendered from the models in tools/relics. After a change there: node tools/relics/render.mjs */
const FILES = import.meta.glob<string>('./relics/*.webp', { eager: true, query: '?url', import: 'default' })
const picture = (name: string) => FILES[`./relics/${name}.webp`]
export const drawn = (id: string) => !!picture(id)

/** A relic in its shrine. The metal goes from old iron to brass to gold with its level, and a ruby at the foot is lit for each. */
export function RelicIcon({ id, level = 1, size = 64 }: { id: string; level?: number; size?: number }) {
  return <span class="shrine" style={{ width: `${size}px`, height: `${size * 1.25}px` }} aria-hidden="true">
    <img src={picture(`shrine-${Math.max(1, Math.min(3, level))}`)} alt="" draggable={false} /><img class="relic" src={picture(id)} alt="" draggable={false} />
  </span>
}
