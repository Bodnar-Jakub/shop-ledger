import { AdditiveBlending, BufferGeometry, Color, DoubleSide, Group, Float32BufferAttribute, FogExp2, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial, Scene } from 'three'
import { BARRELS, COUNTER, EAST, FENCES, FRONT, FLOOR, HATCH, type Rect, STOREROOM, WALLS, WORKSHOP, YARD, FORGE, ANVIL, BENCH } from '../sim/layout'
import { anvil, barrel, bench, boarded, brew, chest, coals, counter, drying, forge } from './models'
import { type Tint } from './season'
import { glow, rug } from './textures'
import { HEIGHT, around, mason } from './mason'
import { buildTown } from './town'
import { buildLights, type Lamp } from './lights'

export interface Stage { scene: Scene; /** Tops of the chimneys across the street. */ chimneys: [number, number, number][]; /** The still parts of the market. */ market: Group; /** Moves light and moon shadows along with you to the market and back. */ stroll(out: boolean, dt: number, x: number): void; lamps: Lamp[]; flicker(t: number): void; /** Shows what upgrades have opened. */ opened(workshop: boolean, street: boolean): void; shadows(count: number, size: number): void; /** Relief and shine on walls and floors, for faster graphics cards. */ rich(on: boolean): void; /** Colours the ground and the roofs for the time of year. */ tint(t: Tint): void }

/** Everything that never moves: building, yard, street and lights. */
export function buildStage(): Stage {
  const scene = new Scene()
  scene.background = new Color('#0a0d16')
  scene.fog = new FogExp2('#0c1019', 0.03)
  const lay = mason(scene), { shared, add, slab, block, grown, roof, fences, face, put, settle, cold, warm, light } = lay
  slab(FLOOR, shared.wood)
  for (const r of around(STOREROOM, HATCH)) slab(r, shared.stone)
  slab(WORKSHOP, shared.stone, 0.004)
  slab(YARD, shared.dirt)
  slab(FLOOR, shared.ceiling, HEIGHT, true)
  slab(STOREROOM, shared.ceiling, HEIGHT, true)
  slab(WORKSHOP, shared.ceiling, HEIGHT, true)

  for (const r of WALLS) {
    const cellar = r.z1 < -4.2 || r.z0 < -8 || r.x0 < -6.05
    block(r, HEIGHT, cellar ? shared.stone : shared.wall)
    if (cellar) { block(grown(r, 0.015), 0.16, shared.beam); continue }
    block(grown(r, 0.02), 0.9, shared.panel)
    block(grown(r, 0.045), 0.07, shared.beam, 0.9)
    block(grown(r, 0.04), 0.13, shared.beam)
    block(grown(r, 0.03), 0.12, shared.beam, HEIGHT - 0.36)
  }
  // Above the doorways, and beams across the ceiling.
  for (const [x0, x1, z] of [[-2.8, -1.2, FRONT], [-1, 0.4, -4], [5.9, 7.3, -4]]) {
    block({ x0, x1, z0: z - 0.165, z1: z + 0.165 }, HEIGHT - 2.3, shared.panel, 2.3)
    block({ x0: x0 - 0.16, x1: x1 + 0.16, z0: z - 0.2, z1: z + 0.2 }, 0.17, shared.beam, 2.24)
    for (const x of [x0, x1]) block({ x0: x - 0.07, x1: x + 0.07, z0: z - 0.19, z1: z + 0.19 }, 2.26, shared.beam)
  }
  for (const [x, z0, z1] of [[1, -7.2, -5.8], [-6, -7.1, -5.7]]) {
    block({ x0: x - 0.165, x1: x + 0.165, z0, z1 }, HEIGHT - 2.3, shared.panel, 2.3)
    block({ x0: x - 0.2, x1: x + 0.2, z0: z0 - 0.16, z1: z1 + 0.16 }, 0.17, shared.beam, 2.24)
    for (const z of [z0, z1]) block({ x0: x - 0.19, x1: x + 0.19, z0: z - 0.07, z1: z + 0.07 }, 2.26, shared.beam)
  }
  for (const x of [-4.2, -1.4, 1.4, 4.2, 7]) block({ x0: x - 0.11, x1: x + 0.11, z0: -4, z1: FRONT }, 0.24, shared.beam, HEIGHT - 0.24)
  for (const z of [-1.6, 3.6]) block({ x0: -6, x1: EAST, z0: z - 0.14, z1: z + 0.14 }, 0.2, shared.beam, HEIGHT - 0.42)
  for (const z of [-7.5, -5.5]) block({ x0: -12, x1: 1, z0: z - 0.11, z1: z + 0.11 }, 0.24, shared.beam, HEIGHT - 0.24)
  for (const [x, z] of [[-5.8, -3.8], [EAST - 0.2, -3.8], [-5.8, FRONT - 0.2], [EAST - 0.2, FRONT - 0.2], [-2.95, FRONT - 0.05], [-1.05, FRONT - 0.05]]) block({ x0: x - 0.13, x1: x + 0.13, z0: z - 0.13, z1: z + 0.13 }, HEIGHT, shared.beam)
  // Roofs, seen from outside.
  // Closes the gap under the roof, or moonlight would slip in along the walls.
  block({ x0: -6.3, x1: EAST + 0.3, z0: -4.3, z1: FRONT + 0.3 }, 0.2, shared.panel, HEIGHT + 0.01)
  block({ x0: -12.3, x1: 1.3, z0: -9.3, z1: -3.7 }, 0.18, shared.panel, HEIGHT + 0.01)
  roof((EAST - 6) / 2, HEIGHT + 1.34, (FRONT - 4) / 2, EAST + 6.3, FRONT + 4.3)
  roof(-5.5, HEIGHT + 1.1, -6.6, 13.3, 5)
  fences(FENCES)
  // Leaded windows, blue with moonlight from inside and warm from the street.
  const FRAME = [[-0.7, 0, 0.12, 1.36, 0.23], [0.7, 0, 0.12, 1.36, 0.23], [0, 0.61, 1.5, 0.12, 0.24], [0, -0.62, 1.7, 0.1, 0.34], [0, 0, 0.06, 1.1, 0.19]]
  for (const x of [1.2, 4, 6.8]) {
    face(cold, 1.3, 1.1, x, 1.95, FRONT - 0.165, Math.PI)
    face(warm, 1.3, 1.1, x, 1.95, FRONT + 0.165)
    for (const [dx, dy, w, h, out] of FRAME) block({ x0: x + dx - w / 2, x1: x + dx + w / 2, z0: FRONT - out, z1: FRONT + out }, h, shared.beam, 1.95 + dy - h / 2)
    for (const k of [-0.18, 0.18]) {
      const m = new Mesh(new PlaneGeometry(1.35, 3), new MeshBasicMaterial({ map: light, color: '#6f94d8', transparent: true, opacity: 0.04, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }))
      m.position.set(x + k, 1.32, FRONT - 1.28)
      m.rotation.set(-0.98, k * 0.6, 0)
      scene.add(m)
    }
  }
  // Two more over the yard, behind the counter.
  for (const z of [0.9, 4.4]) {
    face(cold, 1.3, 1.1, EAST - 0.165, 1.95, z, -Math.PI / 2)
    face(warm, 1.3, 1.1, EAST + 0.165, 1.95, z, Math.PI / 2)
    for (const [dz, dy, w, h, out] of FRAME) block({ x0: EAST - out, x1: EAST + out, z0: z + dz - w / 2, z1: z + dz + w / 2 }, h, shared.beam, 1.95 + dy - h / 2)
  }
  put(counter(), (COUNTER.x0 + COUNTER.x1) / 2, (COUNTER.z0 + COUNTER.z1) / 2)
  // What stands about for its own sake. None of it is in anyone's way.
  const mat = new Mesh(new PlaneGeometry(4, 2.7), new MeshStandardMaterial({ map: rug(), roughness: 1 }))
  mat.rotation.x = -Math.PI / 2
  mat.position.set(-0.9, 0.012, 1.6)
  add(mat, false)
  for (const [x, z, turn] of [[-1.4, 2.4, Math.PI / 2], [7, -1.6, Math.PI / 2], [-4.6, -5.5, 0], [-9, -5.5, 0]]) put(drying(), x, z, turn).position.y = HEIGHT - 0.25
  put(chest(), 11, 4.2, 0.5)
  const keg = barrel()
  for (const [x, z] of BARRELS) put(keg, x, z, x)
  const boards = put(boarded(), -5.83, -6.4, Math.PI / 2), mid = (r: Rect): [number, number] => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]
  put(forge(), ...mid(FORGE))
  put(anvil(), ...mid(ANVIL), 0.4)
  put(bench(), ...mid(BENCH), Math.PI)
  for (const [shape, r, turn] of [[coals(), FORGE, 0], [brew(), BENCH, Math.PI]] as const) { const m = new Mesh(shape, new MeshBasicMaterial({ vertexColors: true })); m.position.set(mid(r)[0], 0, mid(r)[1]); m.rotation.y = turn; scene.add(m) }

  settle()
  const town = buildTown(lay), { market, chimneys } = town, lights = buildLights(scene, town.dome), { lamps } = lights, halo = glow()
  // Sparks rise from the forge.
  const SPARKS = 26, rising = new Float32Array(SPARKS * 3), sparks = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(rising, 3)), new PointsMaterial({ map: halo, color: '#ff9a3c', size: 0.06, transparent: true, blending: AdditiveBlending, depthWrite: false }))
  sparks.frustumCulled = false
  scene.add(sparks)
  const at: number[] = []
  for (let i = 0; i < 360; i++) at.push(((i * 0.618) % 1) * 14.6 - 5.8, 0.2 + ((i * 0.377) % 1) * 3, ((i * 0.755) % 1) * 15.6 - 8.8)
  const dust = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)), new PointsMaterial({ map: halo, color: '#ffcf96', size: 0.03, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false }))
  scene.add(dust)

  return {
    scene, lamps, market, chimneys, stroll: lights.stroll, shadows: lights.shadows,
    opened(workshop, street) { lights.opened(workshop, street); boards.visible = !workshop; sparks.visible = workshop },
    flicker(t) {
      town.flicker(t)
      lights.flicker(t)
      const p = sparks.geometry.getAttribute('position')
      for (let i = 0; i < SPARKS; i++) { const k = (t * (0.22 + (i % 5) * 0.05) + i * 0.381) % 1; p.setXYZ(i, -10.8 + ((i * 0.618) % 1 - 0.5) * 0.9 + Math.sin(t * 2 + i) * 0.06 * k, 0.98 + k * 1.15, -8.12 + ((i * 0.377) % 1 - 0.5) * 0.4 + k * 0.12) }
      p.needsUpdate = true
      dust.position.set(Math.sin(t * 0.11) * 0.3, Math.sin(t * 0.17) * 0.15, Math.cos(t * 0.09) * 0.3)
    },
    rich(on) {
      for (const { material, from } of Object.values(shared)) { material.normalMap = on ? from.normalMap : null; material.roughnessMap = on ? from.roughnessMap : null; material.roughness = on ? 1 : 0.85; material.needsUpdate = true }
    },
    tint({ ground, stones, roofs }) { shared.dirt.material.color.setRGB(...ground); shared.cobble.material.color.setRGB(...stones); shared.roof.material.color.setRGB(...roofs) },
  }
}
