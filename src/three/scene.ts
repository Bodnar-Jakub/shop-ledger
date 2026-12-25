import { AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, Color, DoubleSide, Group, type Object3D, DirectionalLight, Float32BufferAttribute, FogExp2, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, Points, PointsMaterial, Scene, Sprite, SpriteMaterial, SphereGeometry, ShaderMaterial, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BARRELS, COUNTER, EAST, FENCES, FRONT, FLOOR, HATCH, type Rect, STOREROOM, WALLS, WORKSHOP, YARD, FORGE, ANVIL, BENCH, MARKET_FENCES, RIVAL_COUNTER, RIVAL_FRONT, RIVAL_SHOP, RIVAL_WALLS, SETBACK } from '../sim/layout'
import { anvil, barrel, bench, boarded, brew, chest, coals, counter, drying, forge, flame, lamppost, lantern, pine, surfaces, timbers } from './models'
import { beam, glow, ground, pane, plaster, planks, rug, shingles, stones, type Surface } from './textures'

export const HEIGHT = 3.4
export const solid = surfaces(0.24)
interface Lamp { light: PointLight; fire?: Mesh; halo: Sprite; power: number; phase: number; /** Where it hangs, and where its light is lent to while you are in the market. */ home?: Vector3; lent?: Vector3; /** Hung close to a wall there, so it burns lower. */ dim?: number; /** Not lit yet. */ out?: boolean }

export interface Stage { scene: Scene; /** Tops of the chimneys across the street. */ chimneys: [number, number, number][]; /** The still parts of the market. */ market: Group; /** Moves light and moon shadows along with you to the market and back. */ stroll(out: boolean, dt: number, x: number): void; lamps: Lamp[]; flicker(t: number): void; /** Shows what upgrades have opened. */ opened(workshop: boolean, street: boolean): void; shadows(count: number, size: number): void; /** Relief and shine on walls and floors, for faster graphics cards. */ rich(on: boolean): void }

/** Everything that never moves: building, yard, street and lights. */
export function buildStage(): Stage {
  const scene = new Scene()
  scene.background = new Color('#0a0d16')
  scene.fog = new FogExp2('#0c1019', 0.03)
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
  slab(FLOOR, shared.wood)
  // The floor and the ground below it leave a hole for the cellar.
  const around = (r: Rect, h: Rect): Rect[] => [{ ...r, z1: h.z0 }, { ...r, z0: h.z1 }, { x0: r.x0, x1: h.x0, z0: h.z0, z1: h.z1 }, { x0: h.x1, x1: r.x1, z0: h.z0, z1: h.z1 }]
  for (const r of around(STOREROOM, HATCH)) slab(r, shared.stone)
  slab(WORKSHOP, shared.stone, 0.004)
  slab(YARD, shared.dirt)
  slab({ x0: -30, x1: 52, z0: FRONT, z1: 27 }, shared.cobble, -0.01)
  for (const r of around({ x0: -30, x1: 52, z0: -30, z1: FRONT }, HATCH)) slab(r, shared.dirt, -0.02)
  slab(FLOOR, shared.ceiling, HEIGHT, true)
  slab(STOREROOM, shared.ceiling, HEIGHT, true)
  slab(WORKSHOP, shared.ceiling, HEIGHT, true)

  const block = (r: Rect, h: number, l: Look, y = 0) => {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, at = [(r.x0 + r.x1) / 2, y + h / 2, (r.z0 + r.z1) / 2]
    keep(l, lay(new BoxGeometry(w, h, d), l, [w, h, d], at).translate(at[0], at[1], at[2]))
  }
  const grown = (r: Rect, by: number): Rect => ({ x0: r.x0 - by, x1: r.x1 + by, z0: r.z0 - by, z1: r.z1 + by })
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
  const roof = (x: number, y: number, z: number, w: number, d: number, tilt = 0.5, over = 1) => { for (const i of [-1, 1]) keep(shared.roof, lay(new BoxGeometry(w + 0.8, 0.14, d / 2 + over), shared.roof, [w, 0, d], [0, 0, 0]).rotateX(i * tilt).translate(x, y, z + (i * d) / 4)) }
  roof((EAST - 6) / 2, HEIGHT + 1.34, (FRONT - 4) / 2, EAST + 6.3, FRONT + 4.3)
  roof(-5.5, HEIGHT + 1.1, -6.6, 13.3, 5)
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
  fences(FENCES)
  // Leaded windows, blue with moonlight from inside and warm from the street.
  const cold = new MeshBasicMaterial({ map: pane(false), color: '#9fb4d8' }), warm = new MeshBasicMaterial({ map: pane(true), color: '#d8c0a0' }), light = beam()
  const face = (m: MeshBasicMaterial, w: number, h: number, x: number, y: number, z: number, turn = 0) => { const q = new Mesh(new PlaneGeometry(w, h), m); q.position.set(x, y, z); q.rotation.y = turn; scene.add(q); return q }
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
  // The town across the street. Lights go on and out behind its windows.
  const chimneys: [number, number, number][] = [], panes: { mesh: Mesh; lit: boolean }[] = []
  for (let i = 0; i < 12; i++) {
    const h = 3.7 + ((i * 37) % 5) * 0.55, w = 4.6 + ((i * 13) % 3) * 0.5, x = -20 + i * 5.9, z = FRONT + 7.4 + (i % 3) * 0.5
    block({ x0: x - w / 2, x1: x + w / 2, z0: z, z1: z + 4.5 }, h, shared.town)
    const t = new Mesh(timbers(w, h), solid); t.position.set(x, 0, z - 0.02); t.rotation.y = Math.PI; scene.add(t)
    roof(x, h + 0.95, z + 2.2, w - 0.2, 4.4, 0.62, 0.9)
    block({ x0: x + w * 0.22, x1: x + w * 0.22 + 0.5, z0: z + 2.6, z1: z + 3.1 }, 1.9, shared.stone, h + 0.9)
    if (i % 2) chimneys.push([x + w * 0.22 + 0.25, h + 2.9, z + 2.85])
    for (const [dx, y] of [[0, h * 0.7], [-w * 0.335, h * 0.72], [0, h * 0.25]]) if ((i * 7 + Math.round(y * 3)) % 4) { panes.push({ mesh: face(i % 4 === 3 ? cold : warm, 0.72, 0.82, x - dx, y, z - 0.06, Math.PI), lit: i % 4 !== 3 }); for (const [q, e, a, b] of [[0, 0.44, 0.9, 0.07], [0, -0.46, 1, 0.08], [0.4, 0, 0.07, 0.9], [-0.4, 0, 0.07, 0.9]]) block({ x0: x - dx + q - a / 2, x1: x - dx + q + a / 2, z0: z - 0.13, z1: z }, b, shared.beam, y + e - b / 2) }
  }
  const dome = sky(scene)

  const put = (g: BufferGeometry, x: number, z: number, turn = 0) => { const m = add(new Mesh(g, solid)); m.position.set(x, 0, z); m.rotation.y = turn; return m }
  put(counter(), (COUNTER.x0 + COUNTER.x1) / 2, (COUNTER.z0 + COUNTER.z1) / 2)
  // What stands about for its own sake. None of it is in anyone's way.
  const mat = new Mesh(new PlaneGeometry(4, 2.7), new MeshStandardMaterial({ map: rug(), roughness: 1 }))
  mat.rotation.x = -Math.PI / 2
  mat.position.set(-0.9, 0.012, 1.6)
  add(mat, false)
  for (const [x, z, turn] of [[-1.4, 2.4, Math.PI / 2], [7, -1.6, Math.PI / 2], [-4.6, -5.5, 0], [-9, -5.5, 0]]) put(drying(), x, z, turn).position.y = HEIGHT - 0.25
  for (const [x, z, h] of [[-13, -13, 5.5], [-8.5, -12.6, 6.8], [-3.6, -13.5, 6], [1.8, -12.5, 7.2], [5.6, -14, 5.8], [9.8, -12, 6.6], [12.4, -8.8, 5.6], [13.5, -3.2, 7], [12.6, 1.6, 6], [17, -1.6, 6.8], [21.4, -0.6, 6], [25.6, 1.8, 7.2], [28.6, 3.6, 5.8], [32, 5.5, 6.6], [32.4, 9.6, 6.2], [-14.5, -7.5, 6.6], [-15, -1.4, 5.4], [-12.6, 1.8, 6.2]]) put(pine(h), x, z, x)
  put(chest(), 11, 4.2, 0.5)
  for (const [x, turn] of [[-6.4, Math.PI / 2], [6.2, Math.PI / 2]]) put(lamppost(), x, FRONT + 4.95, turn)
  const keg = barrel()
  for (const [x, z] of BARRELS) put(keg, x, z, x)
  const boards = put(boarded(), -5.83, -6.4, Math.PI / 2), mid = (r: Rect): [number, number] => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]
  put(forge(), ...mid(FORGE))
  put(anvil(), ...mid(ANVIL), 0.4)
  put(bench(), ...mid(BENCH), Math.PI)
  for (const [shape, r, turn] of [[coals(), FORGE, 0], [brew(), BENCH, Math.PI]] as const) { const m = new Mesh(shape, new MeshBasicMaterial({ vertexColors: true })); m.position.set(mid(r)[0], 0, mid(r)[1]); m.rotation.y = turn; scene.add(m) }

  scene.add(new HemisphereLight('#62749e', '#33241a', 0.62))
  const moon = new DirectionalLight('#8fa8e0', 1.5)
  moon.position.set(9, 15, 11)
  Object.assign(moon.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 1, far: 44 })
  moon.shadow.bias = -0.0006
  moon.shadow.normalBias = 0.04
  scene.add(moon, moon.target)

  const halo = glow(), body = lantern(), fire = flame()
  const lamps: Lamp[] = ([[-2.6, 2.5, 0.6, 27], [5.3, 2.35, 0.9, 23], [-2.4, 2.5, -6.4, 20], [6.9, 2.5, -4.35, 24], [-0.75, 2.5, FRONT + 0.4, 20], [2.2, 2.6, 4.3, 19], [-8.4, 2.5, -5.9, 18], [-6.4, 2.4, FRONT + 4.55, 30], [6.2, 2.4, FRONT + 4.55, 30]] as const).map(([x, y, z, power], i) => {
    const light = new PointLight('#ffc48c', power * 0.9, 15, 1.7)
    light.position.set(x, y - 0.02, z)
    const f = new Mesh(fire, new MeshBasicMaterial({ color: '#ffd08a' }))
    f.position.set(x, y, z)
    const l = new Mesh(body, solid)
    l.position.set(x, y, z)
    const cord = new Mesh(new BoxGeometry(0.015, HEIGHT - y, 0.015), solidDark)
    cord.position.set(x, (HEIGHT + y) / 2 + 0.1, z)
    // The street lamps hang from their posts.
    cord.visible = z < FRONT + 4
    const h = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }))
    h.position.set(x, y, z)
    h.scale.setScalar(1.3)
    scene.add(light, f, l, cord, h)
    const lent = LENT[i]
    return { light, fire: f, halo: h, power, phase: i * 1.9, home: light.position.clone(), lent: lent && new Vector3(...lent), dim: i === 5 ? 0.35 : 1 }
  })

  {
    // The forge glows without a lantern.
    const light = new PointLight('#ff7a30', 20, 11, 1.8), h = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35 }))
    light.position.set(-10.7, 1.5, -7.7)
    h.position.set(-10.8, 1.05, -8.2)
    scene.add(light, h)
    lamps.push({ light, halo: h, power: 20, phase: 4.4 })
  }
  const settle = () => { for (const [l, all] of still) { const m = add(new Mesh(mergeGeometries(all), l.material)); m.castShadow = l !== shared.wood && l !== shared.dirt && l !== shared.cobble; for (const g of all) g.dispose() } }
  settle()

  // The market is joined apart, so that indoors none of it is drawn.
  const market = new Group()
  still = new Map()
  home = market
  fences(MARKET_FENCES)
  slab(RIVAL_SHOP, shared.wood)
  for (const [x0, x1] of [[EAST, RIVAL_SHOP.x0], [RIVAL_SHOP.x1, 29.5]]) slab({ x0, x1, z0: SETBACK, z1: FRONT }, shared.cobble, -0.01)
  slab(RIVAL_SHOP, shared.ceiling, HEIGHT, true)
  for (const r of RIVAL_WALLS) {
    block(r, HEIGHT, shared.town)
    block(grown(r, 0.02), 0.9, shared.panel)
    block(grown(r, 0.045), 0.07, shared.beam, 0.9)
    block(grown(r, 0.03), 0.12, shared.beam, HEIGHT - 0.36)
  }
  const [open0, open1] = RIVAL_FRONT, { x0: left, x1: right } = RIVAL_SHOP
  block({ x0: open0, x1: open1, z0: FRONT - 0.15, z1: FRONT + 0.15 }, HEIGHT - 2.6, shared.panel, 2.6)
  block({ x0: open0, x1: open1, z0: FRONT - 0.18, z1: FRONT + 0.18 }, 0.14, shared.beam, 2.55)
  block(RIVAL_COUNTER, 0.96, shared.panel)
  block(grown(RIVAL_COUNTER, 0.06), 0.07, shared.beam, 0.96)
  for (const x of [left, open0, open1, right]) block({ x0: x - 0.12, x1: x + 0.12, z0: FRONT - 0.2, z1: FRONT + 0.2 }, HEIGHT, shared.beam)
  block({ x0: left - 0.3, x1: right + 0.3, z0: RIVAL_SHOP.z0 - 0.3, z1: FRONT + 0.3 }, 0.18, shared.panel, HEIGHT + 0.01)
  roof((left + right) / 2, HEIGHT + 1, (RIVAL_SHOP.z0 + FRONT) / 2, right - left + 0.3, FRONT - RIVAL_SHOP.z0 + 0.3)
  for (const v of Object.values(LENT)) {
    const f = new Mesh(fire, new MeshBasicMaterial({ color: '#ffd08a' })), l = new Mesh(body, solid), h = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }))
    for (const o of [f, l, h]) o.position.set(...v)
    f.scale.setScalar(0.9)
    h.scale.setScalar(1.3)
    market.add(f, l, h)
    if (v[2] > FRONT + 4) put(lamppost(), v[0] - 0.2, FRONT + 4.95, Math.PI / 2)
    else { const cord = new Mesh(new BoxGeometry(0.015, HEIGHT - v[1], 0.015), solidDark); cord.position.set(v[0], (HEIGHT + v[1]) / 2 + 0.1, v[2]); market.add(cord) }
  }
  settle()
  scene.add(market)
  // Sparks rise from the forge.
  const SPARKS = 26, rising = new Float32Array(SPARKS * 3), sparks = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(rising, 3)), new PointsMaterial({ map: halo, color: '#ff9a3c', size: 0.06, transparent: true, blending: AdditiveBlending, depthWrite: false }))
  sparks.frustumCulled = false
  scene.add(sparks)
  const at: number[] = []
  for (let i = 0; i < 360; i++) at.push(((i * 0.618) % 1) * 14.6 - 5.8, 0.2 + ((i * 0.377) % 1) * 3, ((i * 0.755) % 1) * 15.6 - 8.8)
  const dust = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)), new PointsMaterial({ map: halo, color: '#ffcf96', size: 0.03, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false }))
  scene.add(dust)

  /** The two on posts across the street, bought later. They stay lights without strength: taking lights away would stall the picture. */
  const STREET_LAMPS = [7, 8]
  let away = 0
  return {
    scene, lamps, market, chimneys,
    stroll(out, dt, x) {
      // The sky is far away from everywhere.
      dome.position.x = x
      away = Math.min(1, Math.max(0, away + (out ? dt : -dt) * 3))
      moon.position.x = away > 0.5 ? 27 : 9
      moon.target.position.x = away > 0.5 ? 18 : 0
      for (const l of lamps) if (l.lent) l.light.position.copy(away > 0.5 ? l.lent : l.home!)
    },
    opened(workshop, street) { for (const i of STREET_LAMPS) { const l = lamps[i]; l.out = !street; l.fire!.visible = l.halo.visible = street } boards.visible = !workshop; sparks.visible = workshop; for (const l of lamps) if (l.light.position.z < 0 && l.light.position.x < -6) l.light.visible = workshop },
    flicker(t) {
      // Most stay as they are. Now and then someone goes to bed, or cannot sleep.
      panes.forEach((p, i) => { const h = Math.sin(Math.floor(t / 35 + i * 0.37) * 12.9 + i * 78.2) * 43758.5; p.mesh.material = (h - Math.floor(h) < 0.25 ? !p.lit : p.lit) ? warm : cold })
      for (const l of lamps) {
        const k = 1 + 0.05 * Math.sin(t * 7.3 + l.phase) + 0.035 * Math.sin(t * 13.7 + l.phase * 2)
        // Dark for a blink while it changes places.
        l.light.intensity = l.out ? 0 : l.power * 0.9 * k * (l.lent ? Math.abs(away * 2 - 1) * (away > 0.5 ? l.dim ?? 1 : 1) : 1)
        l.fire?.scale.setScalar(0.9 + (k - 1) * 3)
        l.halo.scale.setScalar(1.3 * k)
      }
      const p = sparks.geometry.getAttribute('position')
      for (let i = 0; i < SPARKS; i++) { const k = (t * (0.22 + (i % 5) * 0.05) + i * 0.381) % 1; p.setXYZ(i, -10.8 + ((i * 0.618) % 1 - 0.5) * 0.9 + Math.sin(t * 2 + i) * 0.06 * k, 0.98 + k * 1.15, -8.12 + ((i * 0.377) % 1 - 0.5) * 0.4 + k * 0.12) }
      p.needsUpdate = true
      dust.position.set(Math.sin(t * 0.11) * 0.3, Math.sin(t * 0.17) * 0.15, Math.cos(t * 0.09) * 0.3)
    },
    rich(on) {
      for (const { material, from } of Object.values(shared)) { material.normalMap = on ? from.normalMap : null; material.roughnessMap = on ? from.roughnessMap : null; material.roughness = on ? 1 : 0.85; material.needsUpdate = true }
    },
    shadows(count, size) {
      moon.castShadow = count > 0
      // Without shadows the moon would shine straight through the roof.
      moon.intensity = count ? 1.5 : 0.3
      moon.shadow.mapSize.set(2048, 2048)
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
/** Which lamps lend their light to the market, and where. They hang in rooms that cannot be seen from there, so it costs nothing extra to draw. */
const LENT: Record<number, [number, number, number]> = { 1: [19.2, 2.75, 5.3], 2: [15.2, 2.4, FRONT + 4.55], 3: [21.3, 2.4, FRONT + 4.55], 5: [22.3, 2.45, FRONT + 0.75] }
const solidDark = new MeshStandardMaterial({ color: '#241a12', roughness: 0.9 })

/** Night: a dark dome that pales towards the rooftops, with stars and a moon. */
function sky(scene: Scene): Mesh {
  const dome = new Mesh(new SphereGeometry(60, 32, 16), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vWay; void main() { vWay = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vWay;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vWay);
  vec3 c = mix(vec3(0.020, 0.030, 0.058), vec3(0.004, 0.006, 0.016), smoothstep(0.0, 0.6, d.y));
  vec3 q = d * 90.0, i = floor(q); float s = hash(i);
  c += vec3(0.8, 0.87, 1.0) * step(0.985, s) * smoothstep(0.42, 0.0, length(fract(q) - 0.5)) * smoothstep(0.05, 0.4, d.y) * (0.3 + 0.9 * fract(s * 91.0));
  vec3 m = normalize(vec3(0.55, 0.62, 0.75)); float a = dot(d, m);
  c += vec3(0.85, 0.9, 1.0) * smoothstep(0.99885, 0.9992, a) * 1.1 + vec3(0.10, 0.14, 0.24) * pow(max(a, 0.0), 60.0) * 0.6;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}` }))
  dome.frustumCulled = false
  scene.add(dome)
  return dome
}
