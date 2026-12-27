import { AdditiveBlending, BufferGeometry, Color, Group, Float32BufferAttribute, FogExp2, Mesh, MeshBasicMaterial, Points, PointsMaterial, Scene } from 'three'
import { BARRELS, COUNTER, type Rect, FORGE, ANVIL, BENCH } from '../sim/layout'
import { anvil, barrel, bench, boarded, brew, chest, coals, counter, drying, forge } from './models'
import { type Tint } from './season'
import { glow } from './textures'
import { HEIGHT, mason, solid } from './mason'
import { buildShell, CHIMNEYS } from './shell'
import { buildTown } from './town'
import { buildLights, type Lamp } from './lights'

export interface Stage { scene: Scene; /** Tops of the chimneys that smoke. */ chimneys: [number, number, number][]; /** The still parts of the market. */ market: Group; /** Moves light and moon shadows along with you to the market and back. */ stroll(out: boolean, dt: number, x: number): void; lamps: Lamp[]; flicker(t: number): void; /** Shows what upgrades have opened. */ opened(workshop: boolean, street: boolean): void; shadows(count: number, size: number): void; /** Relief and shine on walls and floors, for faster graphics cards. */ rich(on: boolean): void; /** Colours the ground and the roofs for the time of year. */ tint(t: Tint): void }

/** Everything that never moves: building, yard, street and lights. */
export function buildStage(): Stage {
  const scene = new Scene()
  scene.background = new Color('#0a0d16')
  scene.fog = new FogExp2('#0c1019', 0.03)
  const lay = mason(scene), { shared, put } = lay, shell = buildShell(scene, solid)
  put(counter(), (COUNTER.x0 + COUNTER.x1) / 2, (COUNTER.z0 + COUNTER.z1) / 2)
  // What stands about for its own sake. None of it is in anyone's way.
  for (const [x, z, turn] of [[-1.4, 2.4, Math.PI / 2], [7, -1.6, Math.PI / 2], [-4.6, -5.5, 0], [-9, -5.5, 0]]) put(drying(), x, z, turn).position.y = HEIGHT - 0.25
  put(chest(), 11, 4.2, 0.5)
  const keg = barrel()
  for (const [x, z] of BARRELS) put(keg, x, z, x)
  const boards = put(boarded(), -5.83, -6.4, Math.PI / 2), mid = (r: Rect): [number, number] => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]
  put(forge(), ...mid(FORGE))
  put(anvil(), ...mid(ANVIL), 0.4)
  put(bench(), ...mid(BENCH), Math.PI)
  for (const [shape, r, turn] of [[coals(), FORGE, 0], [brew(), BENCH, Math.PI]] as const) { const m = new Mesh(shape, new MeshBasicMaterial({ vertexColors: true })); m.position.set(mid(r)[0], 0, mid(r)[1]); m.rotation.y = turn; scene.add(m) }

  const town = buildTown(lay), { market } = town, chimneys = [...town.chimneys, ...CHIMNEYS], lights = buildLights(scene, town.dome), { lamps } = lights, halo = glow()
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
      shell.rich(on)
      for (const { material, from } of Object.values(shared)) { material.normalMap = on ? from.normalMap : null; material.roughnessMap = on ? from.roughnessMap : null; material.roughness = on ? 1 : 0.85; material.needsUpdate = true }
    },
    tint(t) {
      const { ground, stones, roofs } = t
      shell.tint(t)
      shared.dirt.material.color.setRGB(...ground); shared.cobble.material.color.setRGB(...stones); shared.roof.material.color.setRGB(...roofs)
    },
  }
}
