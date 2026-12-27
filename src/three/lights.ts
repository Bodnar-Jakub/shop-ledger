import { AdditiveBlending, Box3, BoxGeometry, BufferGeometry, CanvasTexture, Color, CustomBlending, Data3DTexture, DataUtils, DirectionalLight, DstColorFactor, Float32BufferAttribute, HalfFloatType, HemisphereLight, LinearFilter, Mesh, MeshBasicMaterial, Object3D, OneFactor, PointLight, RGBAFormat, Scene, Sprite, SpriteMaterial, Vector3, type WebGLRenderer, ZeroFactor } from 'three'
import { EAST, FLOOR, FRONT, STOREROOM, WORKSHOP } from '../sim/layout'
import { bounced } from './gfx'
import { FORGE_LAMP, GRID, LAMPS, MOON_FROM, MOON_WAY, REACH, type Room, SOURCES, STREET_LAMPS } from './lamps'
import { HEIGHT, solid, solidDark } from './mason'
import { flame, lantern } from './models'
import './shade'
import { Shadows } from './shadows'
import { glow } from './textures'

/** Lamps, moon and the light of the sky, indoors and out. */
export interface Lamp { fire?: Mesh; halo: Sprite; phase: number; /** Not lit yet. */ out?: boolean }

/** Which lamps hang in the market, and where. */
export const LENT: Record<number, [number, number, number]> = Object.fromEntries(LAMPS.flatMap((l, i) => (l.room === 'market' ? [[i, l.at]] : [])))
/** Real lights. The lamps that matter most where you are take turns with them: the rest lie behind walls and only show in the bounced light. */
const REAL = 6
/** Strength of the light that is no lamp: see SOURCES. */
const AMBIENT: Record<(typeof SOURCES)[number], [color: string, power: number]> = { sky: ['#7088ba', 0.17], moon: ['#9bafdc', 1.5], cold: ['#5f86d8', 1.1], warm: ['#ffb060', 1.1], fire: ['#ff9a50', 7] }
/** How far apart two rooms count, besides the way between them. What cannot be seen from here comes last. */
const APART: Record<Room, Partial<Record<Room, number>>> = {
  shop: { shop: 0, street: 4, store: 3, yard: 4 }, store: { store: 0, shop: 2, work: 1, yard: 2 }, work: { work: 0, store: 1, shop: 6 },
  yard: { yard: 0, store: 1, shop: 2, market: 9 }, street: { street: 0, market: 0, shop: 2 }, market: { market: 0, street: 0, shop: 9 },
}
export const roomAt = (x: number, z: number): Room => { const on = (r: typeof FLOOR) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1; return on(FLOOR) ? 'shop' : on(STOREROOM) ? 'store' : on(WORKSHOP) ? 'work' : x > EAST ? 'market' : z > 0 ? 'street' : 'yard' }

/** Bounced light on a grid: every source was worked out apart, so any of them can be added or left out. */
class Bounce extends Object3D {
  readonly isLight = true
  readonly isLightProbeGrid = true
  readonly priority = 0
  /** A little more than was worked out: the grid cannot know of the many small things that throw light on. */
  intensity = 1.3
  texture: Data3DTexture | null = null
  readonly resolution = new Vector3(...GRID.count)
  readonly boundingBox = new Box3(new Vector3(GRID.x - GRID.step[0] / 2, GRID.y - GRID.step[1] / 2, GRID.z - GRID.step[2] / 2), new Vector3(GRID.x + GRID.step[0] * (GRID.count[0] - 0.5), GRID.y + GRID.step[1] * (GRID.count[1] - 0.5), GRID.z + GRID.step[2] * (GRID.count[2] - 0.5)))
  private readonly parts: { from: number[]; size: number[]; top: number; data: Uint8Array }[] = []
  private readonly root = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 4)

  constructor() {
    super()
    if (!bounced) return
    const long = new DataView(bounced).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(bounced, 4, long))) as { from: number[]; size: number[]; top: number }[]
    let at = 4 + long
    for (const p of list) { const n = p.size[0] * p.size[1] * p.size[2] * 12; this.parts.push({ ...p, data: new Uint8Array(bounced, at, n) }); at += n }
  }
  get ready(): boolean { return this.parts.length > 0 }
  /** Adds up all sources, each in its colour. */
  mix(colors: (Color | null)[]): void {
    if (!this.ready) return
    const [nx, ny, nz] = GRID.count, all = new Float32Array(nx * ny * nz * 12), { root } = this
    this.parts.forEach(({ from, size, top, data }, i) => {
      const c = colors[i]
      if (!c) return
      const tint = [c.r * top, c.g * top, c.b * top]
      for (let z = 0, p = 0; z < size[2]; z++) for (let y = 0; y < size[1]; y++) for (let x = 0; x < size[0]; x++, p += 12) {
        const to = (x + from[0] + nx * (y + from[1] + ny * (z + from[2]))) * 12
        for (let k = 0; k < 3; k++) { const level = root[data[p + k]] * tint[k]; all[to + k] += level; for (let d = 3; d < 12; d += 3) all[to + d + k] += level * ((data[p + d + k] - 128) / 127) * 2 }
      }
    })
    // Three blocks behind one another, each with its first and last layer doubled so that they do not run into one another.
    const deep = nz + 2, half = new Uint16Array(nx * ny * deep * 3 * 4), slice = nx * ny * 4
    for (let b = 0; b < 3; b++) for (let z = 0; z < deep; z++) { const from = Math.min(nz - 1, Math.max(0, z - 1)) * nx * ny; for (let i = 0; i < nx * ny; i++) for (let k = 0; k < 4; k++) half[(b * deep + z) * slice + i * 4 + k] = DataUtils.toHalfFloat(all[(from + i) * 12 + b * 4 + k]) }
    if (!this.texture) {
      const t = (this.texture = new Data3DTexture(half, nx, ny, deep * 3))
      t.format = RGBAFormat; t.type = HalfFloatType
      t.minFilter = t.magFilter = LinearFilter
      t.unpackAlignment = 1
    } else (this.texture.image as { data: Uint16Array }).data = half
    this.texture.needsUpdate = true
  }
}

/** Moonlight through leaded panes, lying on the floor where the moon would throw it. */
function moonbeams(): Mesh<BufferGeometry, MeshBasicMaterial> {
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = c.height = 128
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128)
  g.filter = 'blur(3px)'
  g.fillStyle = '#fff'; g.fillRect(14, 14, 100, 100)
  g.strokeStyle = '#000'; g.lineWidth = 5
  for (let i = -3; i < 9; i++) { g.beginPath(); g.moveTo(i * 22, 0); g.lineTo(i * 22 + 90, 128); g.moveTo(i * 22 + 90, 0); g.lineTo(i * 22, 128); g.stroke() }
  g.lineWidth = 9; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.stroke()
  const at: number[] = [], uv: number[] = [], [mx, my, mz] = MOON_WAY
  const pane = (a: [number, number], b: [number, number]) => {
    const corner = ([x, z]: [number, number], y: number) => [x - (mx * y) / my, 0.016, z - (mz * y) / my], q = [corner(a, 1.4), corner(b, 1.4), corner(b, 2.5), corner(a, 2.5)], w = [[0, 0], [1, 0], [1, 1], [0, 1]]
    for (const i of [0, 1, 2, 0, 2, 3]) { at.push(...q[i]); uv.push(...w[i]) }
  }
  for (const x of [1.2, 4, 6.8]) pane([x - 0.65, FRONT - 0.15], [x + 0.65, FRONT - 0.15])
  for (const z of [0.9, 4.4]) pane([EAST - 0.15, z + 0.65], [EAST - 0.15, z - 0.65])
  const shape = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)).setAttribute('uv', new Float32BufferAttribute(uv, 2))
  // It brightens the boards it falls on instead of covering them.
  const m = new Mesh(shape, new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, fog: false, side: 2, blending: CustomBlending, blendSrc: DstColorFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
  m.renderOrder = 1
  return m
}

/** What the passes after the scene need to know of a real light. */
export interface Glow { at: Vector3; color: Color }
export type Lights = ReturnType<typeof buildLights>

export function buildLights(scene: Scene, dome: Mesh) {
  const sky = new HemisphereLight('#62749e', '#4a382a', 0.62), bounce = new Bounce(), shadows = new Shadows()
  const moon = new DirectionalLight('#9bafdc', 1.4)
  moon.position.set(...MOON_FROM)
  Object.assign(moon.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 1, far: 44 })
  moon.shadow.camera.updateProjectionMatrix()
  moon.shadow.bias = -0.0004
  moon.shadow.normalBias = 0.02
  moon.shadow.radius = 2
  const beams = moonbeams()
  scene.add(sky, bounce, moon, moon.target, beams)

  const halo = glow(), body = lantern(), fire = flame()
  const lamps: Lamp[] = LAMPS.map(({ at: [x, y, z], room }, i) => {
    const h = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, color: '#ffd9ae', opacity: 0.3 }))
    h.position.set(x, y, z)
    // Those in the market are hung by town.ts.
    if (room === 'market') return { halo: h, phase: i * 1.9 }
    scene.add(h)
    if (i === FORGE_LAMP) { h.position.set(-10.8, 1.05, -8.2); h.material.color.set('#ff9a52'); return { halo: h, phase: 4.4 } }
    const f = new Mesh(fire, new MeshBasicMaterial({ color: new Color('#ffcf8e').multiplyScalar(3.5) })), l = new Mesh(body, solid), cord = new Mesh(new BoxGeometry(0.015, HEIGHT - y, 0.015), solidDark)
    f.position.set(x, y + 0.02, z)
    l.position.set(x, y + 0.02, z)
    cord.position.set(x, (HEIGHT + y) / 2 + 0.1, z)
    // The street lamps hang from their posts.
    cord.visible = z < FRONT + 4
    scene.add(f, l, cord)
    return { fire: f, halo: h, phase: i * 1.9 }
  })
  const real = Array.from({ length: REAL }, () => {
    const light = new PointLight('#ffffff', 0, REACH, 2)
    light.shadow.normalBias = 0.012
    light.shadow.bias = -0.00002
    scene.add(light)
    return { light, lamp: -1, level: 0 }
  })
  const glows: Glow[] = real.map(() => ({ at: new Vector3(), color: new Color() })), tints = LAMPS.map(l => new Color(l.color))

  let away = false, state = '', casting = 0, lent = false
  const open = { work: true, street: false }
  const burning = (i: number) => (LAMPS[i].room !== 'work' || open.work) && (open.street || !STREET_LAMPS.includes(i))
  /** Adds up the bounced light of all that burns now. */
  const remix = () => {
    const now = LAMPS.map((_, i) => (burning(i) ? 1 : 0)).join('')
    if (now === state || !bounce.visible) return
    state = now
    bounce.mix([...LAMPS.map((l, i) => (burning(i) ? tints[i].clone().multiplyScalar(l.power) : null)), ...SOURCES.map(s => new Color(AMBIENT[s][0]).multiplyScalar(AMBIENT[s][1]))])
  }
  /** Gives the real lights to the lamps that matter most at a spot. */
  const choose = (x: number, z: number, dt: number) => {
    const room = roomAt(x, z), order = LAMPS.map((l, i) => ({ i, far: burning(i) ? Math.hypot(l.at[0] - x, l.at[2] - z) * 0.5 + (APART[room][l.room] ?? 30) - (real.some(r => r.lamp === i) ? 0.6 : 0) : 99 })).sort((a, b) => a.far - b.far).slice(0, REAL).filter(o => o.far < 90).map(o => o.i)
    const waiting = order.filter(i => !real.some(r => r.lamp === i))
    for (const r of real) {
      const stays = order.includes(r.lamp)
      r.level = Math.min(1, Math.max(0, r.level + (stays ? dt : -dt) * 4))
      if (stays || r.level > 0 && r.lamp >= 0) continue
      const next = waiting.shift()
      if (next === undefined) { r.lamp = -1; shadows.place(r.light, false); continue }
      r.lamp = next
      r.light.position.set(...LAMPS[next].at)
      r.light.color.copy(tints[next])
      shadows.place(r.light, true, REACH)
    }
  }
  return {
    lamps, glows,
    /** Brings lamps and moon to where you are. */
    stroll(out: boolean, dt: number, x: number, z = 0): void {
      // The sky is far away from everywhere.
      dome.position.x = x
      if (out !== away || !lent) { away = out; lent = true; moon.position.x = MOON_FROM[0] + (out ? 18 : 0); moon.target.position.x = out ? 18 : 0; moon.target.updateMatrixWorld(); moon.updateMatrixWorld(); shadows.place(moon, true, 44) }
      choose(x, z, dt)
      remix()
    },
    opened(workshop: boolean, street: boolean): void {
      open.work = workshop; open.street = street
      for (const i of STREET_LAMPS) { const l = lamps[i]; l.out = !street; l.fire!.visible = l.halo.visible = street }
      LAMPS.forEach((l, i) => { if (l.room === 'work') { lamps[i].halo.visible = workshop } })
    },
    flicker(t: number): void {
      const beat = (i: number) => 1 + 0.03 * Math.sin(t * 7.3 + lamps[i].phase) + 0.022 * Math.sin(t * 13.7 + lamps[i].phase * 2)
      real.forEach((r, i) => {
        r.light.intensity = r.lamp < 0 ? 0 : LAMPS[r.lamp].power * beat(r.lamp) * r.level
        glows[i].at.copy(r.light.position)
        glows[i].color.copy(r.light.color).multiplyScalar(r.light.intensity)
      })
      lamps.forEach((l, i) => { const k = beat(i); l.fire?.scale.setScalar(0.9 + (k - 1) * 3); l.halo.scale.setScalar((i === FORGE_LAMP ? 1.5 : 0.9) * k) })
    },
    /** How many lamps cast shadows, how fine they are and how soft their edges can get; whether bounced light is looked up; and whether finishing passes follow. */
    shadows(count: number, size: number, soft = 1, moonlit = 2048, rich = count > 0, fine = false): void {
      casting = Math.min(count, REAL)
      shadows.drop()
      bounce.visible = rich && bounce.ready
      sky.visible = !bounce.visible
      sky.intensity = rich ? 2 : 0.85
      scene.environmentIntensity = bounce.visible ? 1 : 0.4
      state = ''
      beams.visible = rich
      // Without the finishing passes nothing can be brighter than white, and only the blue may show.
      beams.material.color.set(fine ? '#7ea2ff' : '#4a70e0').multiplyScalar(fine ? 2.6 : 0.8)
      moon.castShadow = casting > 0
      // Without shadows the moon would shine straight through the roof.
      moon.intensity = casting ? 1.4 : 0.3
      if (casting) shadows.give(moon, moonlit, false)
      lent = false
      real.forEach(({ light }, i) => { light.castShadow = i < casting; light.shadow.radius = soft; if (i < casting) shadows.give(light, size) })
      for (const r of real) { r.lamp = -1; r.level = 0 }
      for (const l of lamps) l.halo.material.opacity = rich ? 0.22 : 0.45
    },
    /** Just before the picture is drawn. */
    cast(renderer: WebGLRenderer, dt: number): void { if (casting) shadows.update(renderer, scene, dt) },
    moving: () => shadows.moving(),
  }
}
