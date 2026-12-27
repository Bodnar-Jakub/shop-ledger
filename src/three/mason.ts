import { BoxGeometry, BufferGeometry, type Object3D, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Scene } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { FRONT, type Rect } from '../sim/layout'
import { mesh, surfaces } from './models'
import { beam, ground, pane, plaster, planks, shingles, stones, type Surface } from './textures'

/** Lays walls, floors and roofs, and joins everything still by material, so a whole building takes only a few draws. */
export const HEIGHT = 3.4
export const solid = surfaces(0.12)
/** For cords and other thin dark things. */
export const solidDark = new MeshStandardMaterial({ color: '#241a12', roughness: 0.9 })
export const around = (r: Rect, h: Rect): Rect[] => [{ ...r, z1: h.z0 }, { ...r, z0: h.z1 }, { x0: r.x0, x1: h.x0, z0: h.z0, z1: h.z1 }, { x0: h.x1, x1: r.x1, z0: h.z0, z1: h.z1 }]
export type Mason = ReturnType<typeof mason>
export function mason(scene: Scene) {
  type Look = { material: MeshStandardMaterial; from: Surface; metres: number; /** Boards run along the longest side. */ grain: boolean }
  const look = (from: Surface, metres: number, grain = false): Look => ({ material: new MeshStandardMaterial({ map: from.map }), from, metres, grain })
  const boards6 = planks(), dark = planks(22, 34, 15, 5), rock = stones()
  const shared = { wood: look(boards6, 2.6), ceiling: look(dark, 2.6), panel: look(dark, 2), beam: look(planks(23, 32, 17, 3, 0.5), 1.3, true), stone: look(rock, 2.8), wall: look(plaster(), 3.2), dirt: look(ground(), 3.4), cobble: look(stones(222, 10, 24, 9, 7), 2.6), roof: look(shingles(), 2.6), town: look(plaster(30, 16, 40), 3.2) }
  // Everything still is joined by material, so the whole building takes only a few draws.
  let still = new Map<Look, BufferGeometry[]>(), home: Object3D = scene
  const keep = (l: Look, g: BufferGeometry) => { still.set(l, [...(still.get(l) ?? []), g]) }
  const add = (m: Mesh, cast = true) => { m.castShadow = cast; m.receiveShadow = true; home.add(m); return m }
  /** Lays the pattern in metres on every face, so nothing is stretched. */
  const lay = (g: BufferGeometry, l: Look, size: number[], [ox, oy, oz]: number[]) => {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv'), long = size.indexOf(Math.max(...size))
    for (let i = 0; i < p.count; i++) {
      const at = [p.getX(i) + ox, p.getY(i) + oy, p.getZ(i) + oz], face = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), f = face.indexOf(Math.max(...face))
      let [u, v] = f === 0 ? [2, 1] : f === 1 ? [0, 2] : [0, 1]
      if (l.grain && u === long) [u, v] = [v, u]
      uv.setXY(i, at[u] / l.metres, at[v] / l.metres)
    }
    return g
  }
  const slab = (r: Rect, l: Look, y = 0, down = false) => {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2
    keep(l, lay(new PlaneGeometry(w, d).rotateX(down ? Math.PI / 2 : -Math.PI / 2), l, [w, 0, d], [x, 0, z]).translate(x, y, z))
  }
  const block = (r: Rect, h: number, l: Look, y = 0) => {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, at = [(r.x0 + r.x1) / 2, y + h / 2, (r.z0 + r.z1) / 2]
    keep(l, lay(new BoxGeometry(w, h, d), l, [w, h, d], at).translate(at[0], at[1], at[2]))
  }
  const grown = (r: Rect, by: number): Rect => ({ x0: r.x0 - by, x1: r.x1 + by, z0: r.z0 - by, z1: r.z1 + by })
  const roof = (x: number, y: number, z: number, w: number, d: number, tilt = 0.5, over = 1) => { for (const i of [-1, 1]) keep(shared.roof, lay(new BoxGeometry(w + 0.8, 0.14, d / 2 + over), shared.roof, [w, 0, d], [0, 0, 0]).rotateX(i * tilt).translate(x, y, z + (i * d) / 4)) }
  const fences = (all: Rect[]) => { for (const r of all) {
    const low = r.z0 > FRONT + 3, wide = r.x1 - r.x0 > r.z1 - r.z0
    block(r, low ? 0.5 : 1.5, low ? shared.stone : shared.panel)
    if (low) block(grown(r, 0.05), 0.08, shared.stone, 0.5)
    else {
      block(grown(r, 0.03), 0.07, shared.beam, 1.5)
      const n = Math.max(1, Math.round((wide ? r.x1 - r.x0 : r.z1 - r.z0) / 1.8))
      for (let i = 0; i <= n; i++) { const x = wide ? r.x0 + ((r.x1 - r.x0) * i) / n : (r.x0 + r.x1) / 2, z = wide ? (r.z0 + r.z1) / 2 : r.z0 + ((r.z1 - r.z0) * i) / n; block({ x0: x - 0.09, x1: x + 0.09, z0: z - 0.09, z1: z + 0.09 }, 1.68, shared.beam) }
    }
  } }
  const cold = new MeshBasicMaterial({ map: pane(false), color: '#9fb4d8' }), warm = new MeshBasicMaterial({ map: pane(true), color: '#d8c0a0' }), light = beam()
  const face = (m: MeshBasicMaterial, w: number, h: number, x: number, y: number, z: number, turn = 0) => { const q = new Mesh(new PlaneGeometry(w, h), m); q.position.set(x, y, z); q.rotation.y = turn; scene.add(q); return q }
  const put = (g: BufferGeometry, x: number, z: number, turn = 0) => { const m = add(mesh(g, solid), !g.userData.shade); m.position.set(x, 0, z); m.rotation.y = turn; return m }
  const settle = () => { for (const [l, all] of still) { const m = add(new Mesh(mergeGeometries(all), l.material)); m.castShadow = l !== shared.wood && l !== shared.dirt && l !== shared.cobble; for (const g of all) g.dispose() } }
  /** What is laid from now on is joined apart and put in `to`. */
  const into = (to: Object3D) => { still = new Map(); home = to }
  return { scene, shared, keep, add, lay, slab, block, grown, roof, fences, face, put, settle, into, cold, warm, light }
}
