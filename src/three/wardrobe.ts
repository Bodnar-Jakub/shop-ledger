import { BufferAttribute, BufferGeometry, type Material, MeshStandardMaterial, Sphere, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { cloth, flesh, gaze, mane } from './flesh'
import { layerOf, matOf, type Piece, pieces } from './gfx'
import fit from './people-fit.json'
import { BONES } from './rig'

// Finished shapes for people, made once by tools/gfx/people.py and people_wear.py and shared by everyone who wears them.

export interface Worn { geometry: BufferGeometry; material: Material }
const made = new Map<string, Worn | null>(), nodes = new Map<string, Map<string, Piece[]>>()
const ROOM = new Sphere(new Vector3(0, 1, 0), 1.7)
const list = (file: string): Map<string, Piece[]> => {
  let all = nodes.get(file)
  if (!all) { nodes.set(file, (all = new Map())); for (const p of pieces(file)) { const l = all.get(p.node); if (l) l.push(p); else all.set(p.node, [p]) } }
  return all
}
const fill = (n: number, wide: number, by: number[]): BufferAttribute => { const a = new Float32Array(n * wide); for (let i = 0; i < a.length; i++) a[i] = by[i % wide]; return new BufferAttribute(a, wide) }

/** A shape of people.glb or people-wear.glb with its material, or null if there is none of that name. Low graphics get the lighter one where there is one. */
export function shape(file: 'people' | 'people-wear', node: string, low = false): Worn | null {
  const key = `${file} ${node} ${low}`, had = made.get(key)
  if (had !== undefined) return had
  const from = (low && list(file).get(node + '@low')) || list(file).get(node)
  let out: Worn | null = null
  if (from) {
    let material: Material = cloth
    const parts = from.map(p => {
      const [name, ...rest] = p.material.split(' '), opt = Object.fromEntries(rest.map(x => x.split('='))) as Record<string, string>, g = p.geometry, n = g.getAttribute('position').count, color = g.getAttribute('color'), a = new Float32Array(n * 3), dye = Number(opt.dye ?? 0)
      material = name === 'skin' ? flesh : name === 'hair' ? mane : name === 'eye' ? gaze : cloth
      // Colours are stored halved. A dye is what the cloth looks like on average, so the surface's own average is taken out.
      const mean = material === cloth && dye ? matOf(name).mean : [1, 1, 1]
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) a[i * 3 + k] = (color.getComponent(i, k) * 2) / mean[k]
      g.setAttribute('color', new BufferAttribute(a, 3))
      const bones = g.getAttribute('skinIndex'), own = p.joints!.map(j => BONES.indexOf(j as (typeof BONES)[number]))
      for (let i = 0; i < bones.array.length; i++) bones.array[i] = own[bones.array[i]]
      if (material === mane) g.setAttribute('layer', fill(n, 1, [fit.locks.indexOf(rest[0])]))
      if (material === cloth) { g.setAttribute('layer', fill(n, 1, [layerOf(name)])); g.setAttribute('surf', fill(n, 2, [opt.wet ? -Number(opt.wet) : Number(opt.polish ?? 0), Number(opt.glow ?? 0)])); g.setAttribute('dye', fill(n, 1, [dye])) }
      return g
    })
    const geometry = parts.length > 1 ? mergeGeometries(parts) : parts[0]
    geometry.boundingSphere = ROOM
    out = { geometry, material }
  }
  made.set(key, out)
  return out
}
/** Several shapes of the same stuff as one, so that a whole outfit is one thing to draw. Those that do not exist are left out. */
export function outfit(file: 'people' | 'people-wear', names: string[], low = false): Worn | null {
  const key = `${file} ${names.join(' ')} ${low}`, had = made.get(key)
  if (had !== undefined) return had
  const all = names.map(n => shape(file, n, low)).filter(x => x !== null), out = all.length < 2 ? (all[0] ?? null) : { geometry: mergeGeometries(all.map(x => x.geometry)), material: all[0].material }
  if (out) out.geometry.boundingSphere = ROOM
  made.set(key, out)
  return out
}
/** Casts a shadow and is not seen itself. */
const unseen = new MeshStandardMaterial({ colorWrite: false, depthWrite: false })
const shades = new Map<string, BufferGeometry>()
/** One light shape that draws the shadow of all these, without hair and eyes: every lamp draws its shadows anew. */
export function shadow(worn: Worn[]): Worn {
  const solid = worn.filter(x => x.material !== mane && x.material !== gaze), key = solid.map(x => x.geometry.uuid).join()
  let g = shades.get(key)
  if (!g) {
    g = mergeGeometries(solid.map(x => { const b = new BufferGeometry(); for (const n of ['position', 'skinIndex', 'skinWeight']) b.setAttribute(n, x.geometry.getAttribute(n)); return b.setIndex(x.geometry.index) }))
    g.boundingSphere = ROOM
    shades.set(key, g)
  }
  return { geometry: g, material: unseen }
}
