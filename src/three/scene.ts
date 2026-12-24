import { AdditiveBlending, BoxGeometry, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute, FogExp2, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, Points, PointsMaterial, Scene, Sprite, SpriteMaterial, type Texture } from 'three'
import { COUNTER, FENCES, FLOOR, RACK, HATCH, type Rect, STOREROOM, WALLS, WORKSHOP, YARD, FORGE, ANVIL, BENCH, REST_SPOTS } from '../sim/layout'
import { anvil, barrel, bed, bench, boarded, brew, coals, counter, forge, flame, lantern, rack } from './models'
import { glow, ground, plaster, planks, stones } from './textures'

export const HEIGHT = 3.4
export const solid = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })
interface Lamp { light: PointLight; fire?: Mesh; halo: Sprite; power: number; phase: number }

export interface Stage { scene: Scene; lamps: Lamp[]; flicker(t: number): void; /** Shows what upgrades have opened. */ opened(workshop: boolean, beds: number): void; shadows(count: number, size: number): void }

/** Everything that never moves: building, yard, street and lights. */
export function buildStage(): Stage {
  const scene = new Scene()
  scene.background = new Color('#0b0e16')
  scene.fog = new FogExp2('#0d1018', 0.035)
  const shared = { wood: planks(), beam: planks(24, 32, 17, 4), stone: stones(), wall: plaster(), dirt: ground(), cobble: stones(215, 7, 26, 9) }
  const surface = (map: Texture, w: number, h: number, scale: number, rough = 0.9) => {
    const t = map.clone()
    t.repeat.set(w / scale, h / scale)
    return new MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.4, roughness: rough })
  }
  const add = (m: Mesh, cast = true) => { m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m }
  const slab = (r: Rect, map: Texture, scale: number, y = 0, down = false) => {
    const w = r.x1 - r.x0, d = r.z1 - r.z0
    const m = new Mesh(new PlaneGeometry(w, d), surface(map, w, d, scale))
    m.rotation.x = down ? Math.PI / 2 : -Math.PI / 2
    m.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2)
    return add(m, false)
  }
  slab(FLOOR, shared.wood, 2.6)
  // The floor and the ground below it leave a hole for the cellar.
  const around = (r: Rect, h: Rect): Rect[] => [{ ...r, z1: h.z0 }, { ...r, z0: h.z1 }, { x0: r.x0, x1: h.x0, z0: h.z0, z1: h.z1 }, { x0: h.x1, x1: r.x1, z0: h.z0, z1: h.z1 }]
  for (const r of around(STOREROOM, HATCH)) slab(r, shared.stone, 2.4)
  slab(WORKSHOP, shared.stone, 2.4, 0.004)
  slab(YARD, shared.dirt, 3)
  slab({ x0: -30, x1: 30, z0: 5, z1: 25 }, shared.cobble, 2.2, -0.01)
  for (const r of around({ x0: -30, x1: 30, z0: -30, z1: 5 }, HATCH)) slab(r, shared.dirt, 4, -0.02)
  slab(FLOOR, shared.beam, 2.2, HEIGHT, true)
  slab(STOREROOM, shared.beam, 2.2, HEIGHT, true)
  slab(WORKSHOP, shared.beam, 2.2, HEIGHT, true)

  const block = (r: Rect, h: number, map: Texture, scale: number, y = 0) => {
    const w = r.x1 - r.x0, d = r.z1 - r.z0
    const m = new Mesh(new BoxGeometry(w, h, d), surface(map, Math.max(w, d), h, scale))
    m.position.set((r.x0 + r.x1) / 2, y + h / 2, (r.z0 + r.z1) / 2)
    return add(m)
  }
  for (const r of WALLS) {
    const cellar = r.z1 < -4.2 || r.z0 < -8 || r.x0 < -6.05
    block(r, HEIGHT, cellar ? shared.stone : shared.wall, 2.6)
    if (!cellar) block({ x0: r.x0 - 0.02, x1: r.x1 + 0.02, z0: r.z0 - 0.02, z1: r.z1 + 0.02 }, 0.85, shared.beam, 1.6)
  }
  // Above the doorways, and beams across the ceiling.
  for (const [x0, x1, z] of [[-2.8, -1.2, 5], [-1, 0.4, -4], [3.6, 5, -4]]) block({ x0, x1, z0: z - 0.17, z1: z + 0.17 }, HEIGHT - 2.3, shared.beam, 1.5, 2.3)
  block({ x0: 0.83, x1: 1.17, z0: -7.2, z1: -5.8 }, HEIGHT - 2.3, shared.beam, 1.5, 2.3)
  block({ x0: -6.17, x1: -5.83, z0: -7.1, z1: -5.7 }, HEIGHT - 2.3, shared.beam, 1.5, 2.3)
  for (const x of [-4.2, -1.4, 1.4, 4.2]) block({ x0: x - 0.11, x1: x + 0.11, z0: -4, z1: 5 }, 0.24, shared.beam, 1, HEIGHT - 0.24)
  for (const z of [-7.5, -5.5]) block({ x0: -12, x1: 1, z0: z - 0.11, z1: z + 0.11 }, 0.24, shared.beam, 1, HEIGHT - 0.24)
  for (const [x, z] of [[-5.8, -3.8], [5.8, -3.8], [-5.8, 4.8], [5.8, 4.8], [-2.95, 4.95], [-1.05, 4.95]]) block({ x0: x - 0.13, x1: x + 0.13, z0: z - 0.13, z1: z + 0.13 }, HEIGHT, shared.beam, 1)
  // Roof, seen from outside.
  const roof = (x: number, z: number, w: number, d: number) => { for (const i of [-1, 1]) { const m = new Mesh(new BoxGeometry(w + 0.8, 0.14, d / 2 + 1), surface(shared.beam, w, d / 2, 1.4)); m.position.set(x, HEIGHT + 1.1, z + (i * d) / 4); m.rotation.x = i * 0.5; add(m) } }
  roof(0, 0.5, 12.3, 9.3)
  roof(-5.5, -6.6, 13.3, 5)
  for (const r of FENCES) block(r, r.z0 > 8 ? 0.5 : 1.5, r.z0 > 8 ? shared.stone : shared.beam, 1.1)
  // Windows glow with moonlight.
  const pane = new MeshBasicMaterial({ color: '#1d3050' })
  for (const x of [1.2, 3.8]) { const m = new Mesh(new BoxGeometry(1.3, 1.1, 0.34), pane); m.position.set(x, 1.95, 5); scene.add(m); for (const [w, h] of [[0.07, 1.2], [1.4, 0.07]]) { const f = new Mesh(new BoxGeometry(w, h, 0.4), solidDark); f.position.copy(m.position); scene.add(f) } }
  // Houses across the street.
  for (let i = 0; i < 7; i++) { const h = 3.5 + ((i * 37) % 5) * 0.6, x = -18 + i * 6; block({ x0: x, x1: x + 5.4, z0: 12, z1: 16 }, h, shared.wall, 3); if (i % 2) { const m = new Mesh(new BoxGeometry(0.8, 0.8, 0.1), new MeshBasicMaterial({ color: '#c98a3a' })); m.position.set(x + 2.6, 2, 11.96); scene.add(m) } }

  const put = (g: BufferGeometry, x: number, z: number, turn = 0) => { const m = add(new Mesh(g, solid)); m.position.set(x, 0, z); m.rotation.y = turn; return m }
  put(counter(), (COUNTER.x0 + COUNTER.x1) / 2, (COUNTER.z0 + COUNTER.z1) / 2)
  put(rack(), (RACK.x0 + RACK.x1) / 2, (RACK.z0 + RACK.z1) / 2)
  const keg = barrel()
  for (const [x, z] of [[8.4, -9.4], [7.7, -9.5], [8.45, -8.6], [5.5, -3.4], [5.45, 4.45], [-7, 5.6]]) put(keg, x, z, x)
  const boards = put(boarded(), -5.83, -6.4, Math.PI / 2), mid = (r: Rect): [number, number] => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]
  put(forge(), ...mid(FORGE))
  put(anvil(), ...mid(ANVIL), 0.4)
  put(bench(), ...mid(BENCH), Math.PI)
  for (const [shape, r, turn] of [[coals(), FORGE, 0], [brew(), BENCH, Math.PI]] as const) { const m = new Mesh(shape, new MeshBasicMaterial({ vertexColors: true })); m.position.set(mid(r)[0], 0, mid(r)[1]); m.rotation.y = turn; scene.add(m) }
  for (const [x, z] of [[-11.5, -4.6], [-6.6, -4.5]]) put(barrel(), x, z)
  const straw = REST_SPOTS.map(([x]) => { const m = put(bed(), x, -4.5, Math.PI / 2); m.visible = false; return m })

  scene.add(new HemisphereLight('#6f80a6', '#3a2a1c', 1.05))
  const moon = new DirectionalLight('#8fa8e0', 1.1)
  moon.position.set(9, 14, -6)
  scene.add(moon)

  const halo = glow(), body = lantern(), fire = flame()
  const lamps: Lamp[] = ([[-2.6, 2.5, 0.6, 26], [2.9, 2.35, 0.9, 22], [-2.4, 2.5, -6.4, 20], [4.6, 2.5, -4.35, 24], [-0.75, 2.5, 5.4, 20], [4.2, 2.6, -2.4, 9], [-8.4, 2.5, -5.9, 18]] as const).map(([x, y, z, power], i) => {
    const light = new PointLight('#ffb873', power * 0.9, 15, 1.7)
    light.position.set(x, y - 0.02, z)
    const f = new Mesh(fire, new MeshBasicMaterial({ color: '#ffd08a' }))
    f.position.set(x, y, z)
    const l = new Mesh(body, solid)
    l.position.set(x, y, z)
    const cord = new Mesh(new BoxGeometry(0.015, HEIGHT - y, 0.015), solidDark)
    cord.position.set(x, (HEIGHT + y) / 2 + 0.1, z)
    const h = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }))
    h.position.set(x, y, z)
    h.scale.setScalar(1.3)
    scene.add(light, f, l, cord, h)
    return { light, fire: f, halo: h, power, phase: i * 1.9 }
  })

  {
    // The forge glows without a lantern.
    const light = new PointLight('#ff7a30', 20, 11, 1.8), h = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35 }))
    light.position.set(-10.7, 1.5, -7.7)
    h.position.set(-10.8, 1.05, -8.2)
    scene.add(light, h)
    lamps.push({ light, halo: h, power: 20, phase: 4.4 })
  }
  const at: number[] = []
  for (let i = 0; i < 260; i++) at.push(((i * 0.618) % 1) * 11.6 - 5.8, 0.2 + ((i * 0.377) % 1) * 3, ((i * 0.755) % 1) * 13.6 - 8.8)
  const dust = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)), new PointsMaterial({ color: '#ffcf96', size: 0.016, transparent: true, opacity: 0.45, depthWrite: false }))
  scene.add(dust)

  return {
    scene, lamps,
    opened(workshop, beds) { boards.visible = !workshop; for (const l of lamps) if (l.light.position.x < -6) l.light.visible = workshop; straw.forEach((m, i) => { m.visible = i < beds }) },
    flicker(t) {
      for (const l of lamps) {
        const k = 1 + 0.05 * Math.sin(t * 7.3 + l.phase) + 0.035 * Math.sin(t * 13.7 + l.phase * 2)
        l.light.intensity = l.power * 0.9 * k
        l.fire?.scale.setScalar(0.9 + (k - 1) * 3)
        l.halo.scale.setScalar(1.3 * k)
      }
      dust.position.set(Math.sin(t * 0.11) * 0.3, Math.sin(t * 0.17) * 0.15, Math.cos(t * 0.09) * 0.3)
    },
    shadows(count, size) {
      lamps.forEach(({ light }, i) => {
        light.castShadow = i < count
        light.shadow.mapSize.set(size, size)
        light.shadow.bias = -0.004
        light.shadow.normalBias = 0.03
        light.shadow.radius = 4
        light.shadow.camera.near = 0.25
        light.shadow.map?.dispose()
        light.shadow.map = null
      })
    },
  }
}
const solidDark = new MeshStandardMaterial({ color: '#241a12', roughness: 0.9 })
