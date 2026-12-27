import { goods, rougher, shadowOf } from './items'
import { type ClassId, classOf, suits } from '../sim/classes'
import { byId } from '../sim/catalog'
import { AmbientLight, BackSide, CanvasTexture, BoxGeometry, BufferGeometry, ConeGeometry, Float32BufferAttribute, Group, HalfFloatType, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, Sprite, SRGBColorSpace, SpriteMaterial, type Texture, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget } from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { effect, appetite, type Outcome } from '../sim/cellar'
import { championAt } from '../sim/champion'
import { dayOf } from '../sim/state'
import { BOARD, COUNTER, EAST, FLOOR, FRONT, MARKET_FENCES, onGround, type Point, SHELVES, START, STOREROOM, WORKSHOP } from '../sim/layout'
import { hasWorkshop, wallsOf } from '../sim/paths'
import { softOf } from '../sim/folk'
import { whereIs } from '../sim/shop'
import type { GameState } from '../sim/types'
import type { SoundName } from '../ui/heard'
import type { Customer, Pile } from '../sim/world'
import { CellarView } from './cellar'
import { MarketView } from './market'
import { NightView } from './night'
import { GRADE, ScenePass } from './finish'
import { board, BOARDS, corners, crate, heap, mesh, plain, spot, spotOf, stand, unheap } from './models'
import { cameraRoom, cameraSide, cameraSpot, colliders, move } from './move'
import { Person, type Pose } from './people'
import { HEIGHT, solid } from './mason'
import { buildStage } from './scene'
import { bubble } from './speech'
import { SeasonView } from './season'
import { seasonOf } from '../sim/seasons'
import { StreetView } from './street'
import { bestTarget, type Target, targets } from './targets'
import { BoughtView, plinthAt } from './bought'
import { bodyOf } from '../sim/helpers'
import { BODY } from './lettering'
import { sharpen } from './gfx'

export type Quality = 'low' | 'medium' | 'high'
export interface Keys { forward: boolean; back: boolean; left: boolean; right: boolean; run: boolean }
const LOOKS: Record<Quality, { scale: number; shadows: number; size: number; bloom: boolean; rich: boolean }> = {
  low: { scale: 0.75, shadows: 0, size: 256, bloom: false, rich: false },
  medium: { scale: 1, shadows: 2, size: 512, bloom: false, rich: true },
  high: { scale: 1, shadows: 3, size: 1024, bloom: true, rich: true },
}
const WALK = 3, RUN = 5.2
const crateShape = crate(), shelfShape = stand('plain', false)

interface Crew { person: Person; load: Group; held: string; flag: Sprite; grab: Grab }
/** A hand going out to take or put down something, for a moment. */
interface Grab { age: number; at: Vector3 }
let framed: CanvasTexture | null = null
/** The wooden frame round a patience bar, with a brass cap at each end. One picture serves everyone. */
function barFrame(): CanvasTexture {
  if (framed) return framed
  const c = document.createElement('canvas'), g = c.getContext('2d')!, w = (c.width = 416), h = (c.height = 76)
  const across = (...stops: string[]) => { const f = g.createLinearGradient(0, 0, 0, h); stops.forEach((s, i) => f.addColorStop(i / (stops.length - 1), s)); return f }
  g.fillStyle = '#1a0e06'; g.beginPath(); g.roundRect(10, 5, w - 20, h - 10, 8); g.fill()
  g.fillStyle = across('#a5713c', '#7a4c25', '#4c2d15'); g.beginPath(); g.roundRect(14, 9, w - 28, h - 18, 6); g.fill()
  g.fillStyle = '#0d0805'; g.fillRect(42, 21, w - 84, h - 42)
  for (const x of [2, w - 36]) {
    g.fillStyle = '#1a0e06'; g.beginPath(); g.roundRect(x, 0, 34, h, 8); g.fill()
    g.fillStyle = across('#ffe39a', '#e2a840', '#96611a'); g.beginPath(); g.roundRect(x + 4, 4, 26, h - 8, 6); g.fill()
  }
  framed = new CanvasTexture(c)
  framed.colorSpace = SRGBColorSpace
  return framed
}
interface Walker { person: Person; bar: Sprite; back: Sprite; held: string; load: Group; /** What they hold up to look at. */ seen: string; bubble: Sprite | null; heard: number; age: number }
/** Seconds a line stays up, and how far away it can be read. */
const UP = new Vector3(0, 1, 0)
const SPOKEN = 5, EARSHOT = 9
/** The nearest thing people look round for: you, this many metres away. */
const NOTICED = 3
const GRAB = 0.42
/** How far along a reach is, a moment after it began. */
const grabbing = (g: Grab) => (g.age < GRAB ? Math.sin((Math.PI * g.age) / GRAB) ** 0.7 : 0)

/** Casts a shadow without being drawn itself. */
const unseen = new MeshBasicMaterial({ colorWrite: false, depthWrite: false })

export class GameView {
  readonly keys: Keys = { forward: false, back: false, left: false, right: false, run: false }
  position: Point = [...START]
  yaw = Math.PI / 2
  pitch = 0.22
  target: Target | null = null
  /** Steps, and scratching from below, since they were last collected. */
  readonly noises: [SoundName, number][] = []
  /** Whether customers' words are shown. */
  chatter = true
  private walked = 0
  private readonly rising: { sprite: Sprite; age: number }[] = []
  private bare = false
  private readonly renderer: WebGLRenderer
  private readonly camera = new PerspectiveCamera(62, 1, 0.08, 70)
  private readonly stage = buildStage()
  private readonly player = new Person(0, 'keeper')
  private readonly grab: Grab = { age: 9, at: new Vector3() }
  private readonly eyes = new Vector3()
  private readonly fixed = new Group()
  private readonly walkers = new Map<string, Walker>()
  private readonly crew = new Map<string, Crew>()
  private readonly heroes = new Map<string, Person>()
  private readonly cellar = new CellarView(solid)
  private readonly market = new MarketView(solid)
  private readonly night = new NightView(solid)
  private readonly bought = new BoughtView(solid)
  private readonly street = new StreetView(solid, this.stage.chimneys)
  private readonly season = new SeasonView(solid, t => this.stage.tint(t))
  private readonly board = new Mesh(board(0), solid)
  private papers = 0
  private readonly marker: Mesh
  private readonly frame: LineSegments
  private composer: EffectComposer | null = null
  private bloom = true
  private readonly around: Texture
  private readonly grade = new ShaderPass(GRADE)
  private readonly shelves: { key: string; root: Group }[] = []
  private readonly crates = new Map<string, { key: string; mesh: Group }>()
  private heldKey = ''
  private distance = 3
  private side = 0.6
  private time = 0

  constructor(private readonly canvas: HTMLCanvasElement, quality: Quality) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.32
    this.renderer.info.autoReset = false
    this.renderer.shadowMap.type = PCFShadowMap
    const gold = new MeshBasicMaterial({ color: '#ffc861', fog: false })
    this.marker = new Mesh(new ConeGeometry(0.07, 0.15, 4).rotateX(Math.PI), gold)
    this.frame = new LineSegments(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners(), 3)), new LineBasicMaterial({ color: '#ffd58a', transparent: true, opacity: 0.85, fog: false }))
    this.stage.scene.add(this.player.root, this.fixed, this.marker, this.frame)
    this.board.position.set((BOARD.x0 + BOARD.x1) / 2, 0, BOARD.z0)
    this.board.rotation.y = Math.PI
    this.stage.scene.add(this.cellar.root, this.board, this.market.root, this.night.root, this.street.root, this.season.root, this.bought.root)
    this.around = around(this.renderer)
    this.quality(quality)
  }

  quality(q: Quality): void {
    const look = LOOKS[q]
    if (look.rich) void sharpen(1024)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * look.scale)
    this.renderer.shadowMap.enabled = look.shadows > 0
    this.stage.shadows(look.shadows, look.size)
    this.fixed.traverse(o => { if (o instanceof Mesh && o.material === unseen) o.visible = look.shadows > 0 })
    this.stage.rich(look.rich)
    this.street.quality(look.rich)
    this.season.quality(look.rich)
    this.night.quality(look.rich)
    this.market.quality(look.rich)
    plain(!look.rich)
    if (rougher(!look.rich)) {
      for (const x of this.shelves) if (x) x.key = ''
      for (const x of this.crates.values()) x.key = ''
      this.heldKey = '-'
      this.market.restock()
      this.night.restock()
      this.bought.restock()
      this.season.restock()
    }
    this.stage.scene.environment = look.rich ? this.around : null
    this.stage.scene.environmentIntensity = 0.5
    this.stage.scene.traverse(o => { if (o instanceof Mesh) for (const m of [o.material].flat()) m.needsUpdate = true })
    this.bloom = look.bloom
    for (const p of this.composer?.passes ?? []) if (p !== this.grade) p.dispose()
    this.composer?.dispose()
    this.composer = null
    this.resize()
  }

  /** True when there is no graphics card and the processor draws. Software drawing goes by a few well-known names. */
  software(): boolean { return /swiftshader|llvmpipe|basic render|software/i.test(this.card()) }

  /** What draws the picture, as the driver names it. */
  card(): string {
    const gl = this.renderer.getContext(), more = gl.getExtension('WEBGL_debug_renderer_info')
    return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  }

  resize(): void {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    if (!this.bloom) return
    if (!this.composer) {
      const size = this.renderer.getDrawingBufferSize(new Vector2())
      this.composer = new EffectComposer(this.renderer, new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType }))
      this.composer.addPass(new ScenePass(this.stage.scene, this.camera))
      this.composer.addPass(new UnrealBloomPass(new Vector2(w, h), 0.34, 0.6, 0.85))
      this.composer.addPass(new OutputPass())
      this.composer.addPass(this.grade)
    }
    this.composer.setPixelRatio(this.renderer.getPixelRatio())
    this.composer.setSize(w, h)
  }

  look(dx: number, dy: number): void {
    this.yaw -= dx
    this.pitch = Math.min(1.1, Math.max(-0.35, this.pitch + dy))
  }
  still(): void { for (const k of Object.keys(this.keys) as (keyof Keys)[]) this.keys[k] = false }

  /** A free spot just ahead of the player, or their feet when there is none. */
  dropSpot(s: GameState): Point {
    const f = this.player.root.rotation.y, all = colliders(s)
    const p = move(this.position, Math.sin(f) * 0.75, Math.cos(f) * 0.75, all)
    return onGround(p) ? p : this.position
  }
  face(): Point { const f = this.player.root.rotation.y; return [Math.sin(f), Math.cos(f)] }

  /** Draws one frame. `at` is the moment in ticks and may lie between two of them. */
  render(s: GameState, at: number, dt: number, moving: boolean, running: number, crafting = false): void {
    this.time += dt
    let speed = 0
    if (moving) {
      const x = Number(this.keys.right) - Number(this.keys.left), z = Number(this.keys.forward) - Number(this.keys.back)
      if (x || z) {
        const n = Math.hypot(x, z), sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
        const dx = (-sin * z + cos * x) / n, dz = (-cos * z - sin * x) / n
        const pace = (this.keys.run ? RUN : WALK) * (s.world!.boots ? 1.25 : 1) * effect(s, 'pace')
        const next = move(this.position, dx * pace * dt, dz * pace * dt, colliders(s))
        speed = Math.hypot(next[0] - this.position[0], next[1] - this.position[1]) / Math.max(dt, 0.001)
        this.position = next
        this.walked += speed * dt
        if (this.walked > (this.keys.run ? 1.5 : 1.05)) { this.walked = 0; this.noises.push([this.ground(), this.keys.run ? 0.8 : 0.5]) }
        this.player.turn(dx, dz, dt)
      }
    }
    this.player.root.position.set(this.position[0], 0, this.position[1])
    const talk = s.world!.customers.find(c => c.haggle && c.place === 0), mine = !!talk && Math.hypot(this.position[0] - 5.9, this.position[1] - 0.4) < 1.6
    this.eyes.set(this.position[0], 1.6, this.position[1])
    this.grab.age += dt
    this.player.animate(dt, speed, {
      carry: s.world!.hands ? 0.24 : undefined, work: crafting ? (this.position[1] < -6.5 ? 'hammer' : 'stir') : '', pose: mine ? 'talk' : '',
      reach: this.grab.at, far: grabbing(this.grab), look: talk && mine ? this.walkers.get(talk.id)?.person.root.position.clone().setY(1.6) : null,
    })
    this.stage.opened(hasWorkshop(s), s.upgrades.includes('lamps'))
    this.bought.show(s.upgrades, s.world!.helpers.filter(h => h.kind === 'goblin').length)
    this.bought.update(s, running ? dt : 0, this.position, this.camera.position)
    this.helpers(s, at, dt, running)
    this.champions(s, at, dt, running)
    this.cellar.update(dt, this.time, dayOf(s.tick), s.world!.cellar.eaten >= appetite(s), this.position)
    if (this.cellar.scratching && running) this.noises.push(['scratch', 1 - Math.hypot(this.position[0] + 0.3, this.position[1] + 8) / 11])
    this.notices(s)
    this.street.root.visible = this.season.root.visible = true
    this.season.show(seasonOf(s))
    this.season.update(running ? dt : 0, this.position, this.camera.position)
    this.stage.stroll((this.position[1] > FRONT + 0.3 && this.position[0] > 3) || this.position[0] > EAST + 0.2, dt, this.position[0])
    this.stage.market.visible = this.position[1] > 5 || this.position[0] > EAST + 0.2
    this.market.update(s, running ? dt : 0, this.position, this.eyes, this.chatter, this.bloom, text => { this.canvas.dataset.said = text })
    this.night.update(s, at, running ? dt : 0, this.position, this.eyes, this.camera.position)
    this.street.update(s, running ? dt : 0, this.position, this.eyes, this.camera.position, this.chatter, this.bloom, text => { this.canvas.dataset.said = text }, (name, near) => { if (near > 0) this.noises.push([name, near]) })
    this.goods(s)
    this.customers(s, at, dt, running)
    this.aim(s)
    this.place(s, dt)
    this.rise(dt)
    this.draw(dt)
    const d = this.canvas.dataset
    d.x = this.position[0].toFixed(2); d.z = this.position[1].toFixed(2); d.target = this.target?.id ?? ''; d.draws = String(this.renderer.info.render.calls)
  }

  private draw(dt: number): void {
    this.stage.flicker(this.time)
    this.renderer.info.reset()
    this.grade.uniforms.time.value = this.time % 10
    if (this.composer && this.bloom) this.composer.render(dt)
    else this.renderer.render(this.stage.scene, this.camera)
  }

  private ground(): SoundName {
    const [x, z] = this.position, on = (r: typeof FLOOR) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1
    return on(FLOOR) || on(STOREROOM) ? 'wood' : on(WORKSHOP) ? 'stone' : 'dirt'
  }

  /** What E would act on this very moment, not when the last frame was drawn. */
  retarget(s: GameState): Target | null { return (this.target = bestTarget(targets(s), this.position, this.face(), wallsOf(s))) }

  private aim(s: GameState): void {
    const t = this.retarget(s)
    this.marker.visible = this.frame.visible = !!t
    if (!t) return
    const { box: b } = t, top = t.id === 'counter' ? 1.08 : t.y - 0.02, h = t.id === 'hatch' ? 0.1 : t.id === 'board' || t.id === 'prices' ? 2.1 : t.id === 'rival' || t.id === 'night' || t.id.startsWith('stall') ? 1.05 : t.id.startsWith('b') ? 0.42 : t.id === 'potions' || t.id === 'forge' ? 1 : top
    this.marker.position.set((b.x0 + b.x1) / 2, t.y + 0.25 + Math.sin(this.time * 4) * 0.05, (b.z0 + b.z1) / 2)
    this.marker.rotation.y = this.time * 1.5
    this.frame.position.set((b.x0 + b.x1) / 2, h / 2, (b.z0 + b.z1) / 2)
    this.frame.scale.set(b.x1 - b.x0 + 0.06, h, b.z1 - b.z0 + 0.06)
  }

  private place(s: GameState, dt: number): void {
    const walls = [...wallsOf(s), ...MARKET_FENCES]
    const [x, z] = this.position, back: Point = [Math.sin(this.yaw), Math.cos(this.yaw)], flat = Math.cos(this.pitch)
    // Snap in when something is in the way, ease back out.
    const ease = (now: number, room: number) => (room < now ? room : now + (room - now) * Math.min(1, dt * 5))
    this.side = ease(this.side, cameraSide(this.position, this.yaw, walls))
    const [ox, oz] = cameraSpot(this.position, this.yaw, this.side, 0)
    const [fx, fz] = cameraSpot(this.position, this.yaw, this.side, 3.4 * flat, walls)
    this.distance = ease(this.distance, Math.hypot(fx - ox, fz - oz) / Math.max(flat, 0.3))
    const d = this.distance, cx = ox + back[0] * d * flat, cz = oz + back[1] * d * flat
    const roofed = [FLOOR, STOREROOM, WORKSHOP].some(r => cx > r.x0 - 0.3 && cx < r.x1 + 0.3 && cz > r.z0 - 0.3 && cz < r.z1 + 0.3)
    const cy = 1.75 + Math.sin(this.pitch) * d
    this.camera.position.set(cx, Math.max(0.25, roofed ? Math.min(cy, HEIGHT - 0.35) : cy), cz)
    this.camera.lookAt(ox - back[0] * 2, 1.6 - Math.sin(this.pitch) * 1.4, oz - back[1] * 2)
    this.player.root.visible = Math.hypot(cx - x, cz - z) > 0.7
  }

  private unit(id: string): Mesh { return mesh(goods(id), solid) }
  private empty(g: Group): void { for (const o of [...g.children]) if (o instanceof Group) unheap(o); g.clear() }
  /** A crate with what is in it. Shapes are shared between all that look alike. */
  private box(p: Pile): Group { return heap([[crateShape, spot(0, 0, 0)], ...Array.from({ length: Math.min(p.qty, 9) }, (_, i): [BufferGeometry, Matrix4] => [goods(p.item), spot((i % 3 - 1) * 0.16, 0.22, (Math.floor(i / 3) - 1) * 0.16, i)])], solid) }

  private goods(s: GameState): void {
    const w = s.world!
    // Only the shelf or crate that changed is built again.
    w.shelves.forEach((slots, i) => {
        const { kind } = w.stands[i], wide = slots.length > 6, across = wide ? 4 : 5, key = `${kind} ${slots.map(p => (p ? `${p.item}${p.qty}` : '')).join()}`
        const old = this.shelves[i]
        if (old?.key === key) return
        if (old) { for (const o of [...old.root.children]) if (o instanceof Group) unheap(o); else if (o instanceof Mesh) o.geometry.dispose(); old.root.removeFromParent() }
        const p = SHELVES[i], g = new Group(), shelf = stand(kind, wide), all: [BufferGeometry, Matrix4][] = [], dark = [shelf.clone()]
        for (const name of ['normal', 'color', 'surf', 'uv', 'layer']) dark[0].deleteAttribute(name)
        this.shelves[i] = { key, root: g }
        g.position.set(p.x, 0, p.z)
        g.rotation.y = Math.atan2(p.dx, p.dz)
        slots.forEach((pile, k) => {
          if (!pile) return
          const at = spotOf(k, wide), deep = pile.qty > across * 2 ? 0.19 : 0.27
          for (let n = 0; n < pile.qty; n++) {
            // Nobody lines things up perfectly.
            const turn = (((n * 7 + k * 5) % 9) - 4) * 0.055, sx = at.x + ((n % across) - (across - 1) / 2) * (wide ? 0.175 : 0.205), sz = (deep < 0.2 ? 0.19 : 0.14) - Math.floor(n / across) * deep
            all.push([goods(pile.item), spot(sx, BOARDS[at.row], sz, turn)])
            dark.push(shadowOf(pile.item).clone().rotateY(turn).translate(sx, BOARDS[at.row], sz))
          }
        })
        const seen = heap(all, solid, false), wood = mesh(shelf, solid, false), cast = new Mesh(mergeGeometries(dark), unseen)
        for (const d of dark) d.dispose()
        cast.castShadow = true
        cast.visible = this.renderer.shadowMap.enabled
        g.add(wood, seen, cast)
        this.fixed.add(g)
    })
    const seen = new Set<string>()
    for (const c of w.crates) {
      seen.add(c.id)
      const key = `${c.item}${c.qty} ${c.x} ${c.z}`, old = this.crates.get(c.id)
      if (old?.key === key) continue
      if (old) unheap(old.mesh)
      const full = this.box(c)
      full.position.set(c.x, 0, c.z)
      full.rotation.y = (c.x * 7 + c.z * 3) % 0.5
      this.fixed.add(full)
      this.crates.set(c.id, { key, mesh: full })
    }
    for (const [id, { mesh }] of this.crates) if (!seen.has(id)) { unheap(mesh); this.crates.delete(id) }
    const held = w.hands ? `${w.hands.item}${w.hands.qty}${w.second ? `/${w.second.item}${w.second.qty}` : ''}` : ''
    if (held !== this.heldKey) {
      this.heldKey = held
      this.empty(this.player.load)
      if (w.hands) { const g = this.box(w.hands); g.scale.setScalar(0.8); this.player.load.add(g); if (w.second) { g.position.y = 0.27; const under = this.box(w.second); under.scale.setScalar(0.8); this.player.load.add(under) } }
      const f = this.player.root.rotation.y
      this.grab.age = 0
      this.grab.at.set(this.position[0] + Math.sin(f) * 0.7, w.hands ? 0.45 : 1, this.position[1] + Math.cos(f) * 0.7)
    }
  }

  private customers(s: GameState, at: number, dt: number, running: number): void {
    const here = new Set<string>()
    for (const c of s.world!.customers) {
      here.add(c.id)
      let v = this.walkers.get(c.id)
      const p = whereIs(c, at)
      if (!v) this.walkers.set(c.id, (v = this.welcome(c, classOf(s, c.name))))
      const { root } = v.person
      // Closing up in the queue is over in a blink by the rules, so here they take their time over it:
      // faster the further they are behind, so that nobody is left behind for good or has to jump.
      const gap = Math.hypot(p.x - root.position.x, p.z - root.position.z), part = c.place >= 0 && gap < 4 && gap > 0.01 ? Math.min(1, (dt * Math.min(4.6, 1.7 + gap * 1.6) * Math.max(1, running)) / gap) : 1
      const speed = running ? (gap * part) / Math.max(dt, 0.001) : 0, walking = p.walking || (part < 1 && gap > 0.05), [dx, dz] = part < 1 ? [(p.x - root.position.x) / gap, (p.z - root.position.z) / gap] : [p.dx, p.dz]
      root.position.set(root.position.x + (p.x - root.position.x) * part, 0, root.position.z + (p.z - root.position.z) * part)
      if (walking) v.person.turn(dx, dz, dt)
      else if (c.state === 'queue') v.person.turn(c.place ? 0 : 1, c.place ? -1 : 0, dt)
      else if (c.state === 'browsing') v.person.turn(-SHELVES[c.shelf].dx, -SHELVES[c.shelf].dz, dt)
      const carries = c.item && (c.place >= 0 || c.mood === 'happy') ? c.item : ''
      const left = (c.until - at) / 130
      const pose: Pose = c.state === 'browsing' ? 'browse' : c.haggle && c.state === 'queue' ? 'talk' : c.state === 'queue' && left < 0.35 ? 'wait' : c.state === 'leaving' && c.mood !== 'none' ? (c.mood === 'cross' ? 'cross' : 'glad') : ''
      // Before making up their mind they take something from the shelf and turn it in their hands.
      const left2 = c.until - at, want = c.state === 'browsing' && left2 < 4.6 ? this.fancy(s, c) : null, holds = want && left2 < 3.3 ? want.item : ''
      if (holds !== v.seen) { v.seen = holds; v.person.palm.clear(); if (holds) v.person.palm.add(this.unit(holds)) }
      const near = Math.hypot(this.position[0] - p.x, this.position[1] - p.z), served = c.state === 'queue' && c.place === 0 && !walking
      v.person.animate(dt, walking ? speed : 0, {
        pose, carry: carries ? (c.qty > 1 ? 0.12 : 0.05) : undefined, put: served ? [0.68, 1.045] : null, inspect: !!holds,
        reach: want?.at, far: want && !holds ? Math.min(1, (4.6 - left2) * 1.6) : 0, speaking: !!v.bubble && v.age < 2.2,
        look: holds ? null : near < NOTICED && c.state !== 'browsing' ? this.eyes : null,
      })
      this.speech(s, c, v, at, running ? dt : 0)
      if (carries !== v.held) { v.held = carries; v.load.clear(); if (carries) for (let i = 0; i < c.qty; i++) { const u = this.unit(carries); u.position.set((i % 2) * 0.13 - (c.qty > 1 ? 0.065 : 0), Math.floor(i / 2) * 0.12, 0); v.load.add(u) } }
      v.bar.visible = v.back.visible = c.state === 'queue'
      v.bar.scale.x = 0.4 * Math.min(1, Math.max(0.02, left))
      v.bar.material.color.set(c.haggles ? '#ffc861' : left < 0.3 ? '#ff6b52' : '#9ad08f')
    }
    for (const [id, v] of this.walkers) if (!here.has(id)) { this.hush(v); v.person.dispose(); this.walkers.delete(id) }
  }

  /** What a customer picks up to look at, and where it stands: something of the kind they came for, made for people like them. */
  private fancy(s: GameState, c: Customer): { item: string; at: Vector3 } | null {
    const slots = s.world!.shelves[c.shelf], who = classOf(s, c.name), k = slots?.findIndex(p => p && byId(p.item).category === c.want && suits(who, p.item)) ?? -1
    if (k < 0) return null
    const p = SHELVES[c.shelf], q = spotOf(k, slots.length > 6), turn = Math.atan2(p.dx, p.dz)
    return { item: slots[k]!.item, at: new Vector3(q.x, BOARDS[q.row] + 0.08, 0.2).applyAxisAngle(UP, turn).add(new Vector3(p.x, 0, p.z)) }
  }

  /** Puts what someone just said over their head, for as long as it takes to read. */
  private speech(s: GameState, c: Customer, v: Walker, at: number, dt: number): void {
    if (c.said && c.saidAt !== undefined && c.saidAt !== v.heard) {
      v.heard = c.saidAt
      this.hush(v)
      if (this.chatter && at - c.saidAt < 8 && Math.hypot(v.person.root.position.x - this.position[0], v.person.root.position.z - this.position[1]) < EARSHOT) {
        // Two people talking side by side could not be read, so the newest is heard.
        for (const o of this.walkers.values()) if (o !== v && o.bubble && o.person.root.position.distanceTo(v.person.root.position) < 1.7) this.hush(o)
        v.bubble = bubble(c.said, this.bloom)
        this.canvas.dataset.said = c.said
        v.age = 0
        v.person.root.add(v.bubble)
      }
    }
    if (!v.bubble) return
    v.age += dt
    v.bubble.material.opacity = Math.min(1, v.age * 6 + 0.1, (SPOKEN - v.age) * 3)
    if (v.age > SPOKEN || !this.chatter) return this.hush(v)
    // Lamps and shelves never cover the words, but walls do.
    const { x, z } = v.person.root.position, dx = x - this.position[0], dz = z - this.position[1], far = Math.hypot(dx, dz)
    v.bubble.visible = far < 0.1 || cameraRoom(this.position, [dx / far, dz / far], far, wallsOf(s)) > far - 0.4
  }
  private hush(v: Walker): void { if (v.bubble) this.gone(v.bubble); v.bubble = null }

  private helpers(s: GameState, at: number, dt: number, running: number): void {
    const here = new Set<string>()
    for (const h of s.world!.helpers) {
      here.add(h.id)
      let v = this.crew.get(h.id)
      const p = whereIs(h, at)
      if (!v) {
        const person = new Person(h.look, h.kind, 'townsfolk', false, bodyOf(h)), load = person.load, flag = new Sprite(new SpriteMaterial({ color: '#ff6b52', depthTest: false, transparent: true, fog: false }))
        flag.position.y = person.height
        flag.scale.set(0.13, 0.13, 1)
        flag.renderOrder = 6
        person.root.add(flag)
        this.stage.scene.add(person.root)
        this.crew.set(h.id, (v = { person, load, held: '', flag, grab: { age: 9, at: new Vector3() } }))
      }
      const { root } = v.person, speed = running ? Math.hypot(p.x - root.position.x, p.z - root.position.z) / Math.max(dt, 0.001) : 0
      root.position.set(p.x, h.kind === 'golem' ? plinthAt(s.upgrades, p.x, p.z) : 0, p.z)
      const busy = !p.walking && running > 0 && at < h.until && (h.task?.do === 'craft' || h.task?.do === 'repair' || h.task?.do === 'serve')
      if (p.walking) v.person.turn(p.dx, p.dz, dt)
      else if (h.task?.do === 'serve' || (h.job === 'counter' && !h.hands && p.x > 3)) v.person.turn(-1, 0, dt)
      else if (h.task?.do === 'craft') v.person.turn(p.z < -6.5 ? 0.6 : 0, p.z < -6.5 ? -0.8 : 1, dt)
      // On their stones they face the room.
      else if (!busy && root.position.y) v.person.turn(1, 0, dt)
      const scale = h.kind === 'golem' ? 1 : 0.6
      v.grab.age += dt
      v.person.animate(dt, p.walking ? speed : 0, {
        carry: h.hands ? 0.3 * scale : undefined, work: busy && h.task?.do !== 'serve' ? (h.task?.do === 'craft' && p.z > -6.5 ? 'stir' : 'hammer') : '', pose: busy && h.task?.do === 'serve' ? 'serve' : '',
        reach: v.grab.at, far: grabbing(v.grab), look: !p.walking && !busy && Math.hypot(this.position[0] - p.x, this.position[1] - p.z) < NOTICED ? this.eyes : null,
      })
      v.flag.visible = !!h.stopped
      const held = h.hands ? `${h.hands.item}${h.hands.qty}` : ''
      if (held !== v.held) { v.held = held; this.empty(v.load); if (h.hands) { const g = this.box(h.hands); g.scale.setScalar(scale); v.load.add(g) } const f = root.rotation.y; v.grab.age = 0; v.grab.at.set(p.x + Math.sin(f) * 0.6, h.hands ? 0.4 : 0.98, p.z + Math.cos(f) * 0.6) }
    }
    for (const [id, v] of this.crew) if (!here.has(id)) { this.empty(v.load); v.person.dispose(); this.crew.delete(id) }
  }

  /** Gold earned or lost, rising over the counter for a moment. */
  earned(gold: number, [x, z]: Point = [(COUNTER.x0 + COUNTER.x1) / 2 - 0.4, 0.4]): void {
    const c = document.createElement('canvas')
    c.width = 256; c.height = 80
    const g = c.getContext('2d')!, text = `${gold < 0 ? '−' : '+'}${Math.abs(gold).toLocaleString('en-US')}`
    g.font = `700 60px ${BODY}`
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 9; g.lineJoin = 'round'
    g.strokeStyle = '#120b06'; g.strokeText(text, 128, 42)
    g.fillStyle = gold < 0 ? '#f0907a' : '#ffd070'; g.fillText(text, 128, 42)
    const map = new CanvasTexture(c)
    map.colorSpace = SRGBColorSpace
    const s = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, toneMapped: false }))
    s.position.set(x, 1.75, z)
    // A new number pushes the older ones up, so that they never overlap.
    let floor = 1.75
    for (const r of [...this.rising].reverse()) { floor += 0.2; if (r.sprite.position.y >= floor) break; r.sprite.position.y = floor }
    s.scale.set(0.72, 0.225, 1)
    s.renderOrder = 8
    this.stage.scene.add(s)
    this.rising.push({ sprite: s, age: 0 })
    if (this.rising.length > 6) this.gone(this.rising.shift()!.sprite)
  }
  private gone(s: Sprite): void { s.removeFromParent(); s.material.map?.dispose(); s.material.dispose() }
  private rise(dt: number): void {
    for (const r of this.rising) { r.age += dt; r.sprite.position.y += dt * 0.42 * Math.max(0.25, 1 - r.age * 0.6); r.sprite.material.opacity = Math.min(1, r.age * 8, (1.7 - r.age) * 2) }
    while (this.rising[0]?.age > 1.7) this.gone(this.rising.shift()!.sprite)
  }

  /** The shop with nobody in it, seen slowly from side to side behind the title. */
  backdrop(dt: number): void {
    this.time += dt
    const t = this.time * 0.05
    this.stage.stroll(false, 1, 0)
    this.stage.market.visible = this.market.root.visible = this.night.root.visible = this.street.root.visible = this.season.root.visible = false
    for (const o of [this.player.root, this.marker, this.frame, this.board]) o.visible = false
    this.stage.opened(false, false)
    this.bought.show([], 0)
    this.cellar.update(dt, this.time, 1, false, [9, 9])
    if (!this.bare) { this.bare = true; for (const p of SHELVES) { const m = new Mesh(shelfShape.clone(), solid); m.castShadow = m.receiveShadow = true; m.position.set(p.x, 0, p.z); m.rotation.y = Math.atan2(p.dx, p.dz); this.fixed.add(m) } }
    this.camera.position.set(4.9 + Math.sin(t) * 0.7, 1.72 + Math.sin(t * 1.7) * 0.06, 5.4)
    this.camera.lookAt(-2.2 + Math.sin(t * 0.8) * 0.5, 1.4, -1.4)
    this.draw(dt)
  }

  fed(outcome: Outcome): void { this.cellar.react(outcome) }

  private notices(s: GameState): void {
    this.board.visible = s.upgrades.includes('board')
    if (this.papers === s.opportunities.length) return
    this.papers = s.opportunities.length
    this.board.geometry.dispose()
    this.board.geometry = board(this.papers)
  }

  private champions(s: GameState, at: number, dt: number, running: number): void {
    const here = new Set<string>()
    s.champions.forEach((c, i) => {
      const seen = championAt(s, c)
      if (!seen.here) return
      here.add(c.id)
      let p = this.heroes.get(c.id)
      if (!p) { p = new Person(i, 'hero'); this.stage.scene.add(p.root); this.heroes.set(c.id, p) }
      const w = whereIs(seen, at), speed = running && w.walking ? Math.hypot(w.x - p.root.position.x, w.z - p.root.position.z) / Math.max(dt, 0.001) : 0
      p.root.position.set(w.x, 0, w.z)
      if (w.walking) p.turn(w.dx, w.dz, dt)
      else p.turn(0.6, -1, dt)
      p.animate(dt, speed, { limp: seen.limp, look: !w.walking && Math.hypot(this.position[0] - w.x, this.position[1] - w.z) < NOTICED ? this.eyes : null })
    })
    for (const [id, p] of this.heroes) if (!here.has(id)) { p.dispose(); this.heroes.delete(id) }
  }

  private welcome(c: Customer, trade: ClassId): Walker {
    const person = new Person(c.look, 'customer', trade, softOf(c.name)), load = person.load
    const sprite = (color: string, h: number, order: number) => { const m = new Sprite(new SpriteMaterial({ color, depthWrite: false, transparent: true, fog: false })); m.position.y = 2.15; m.scale.set(0.43, h, 1); m.renderOrder = order; return m }
    const back = sprite('#ffffff', 0.095, 5), bar = sprite('#9ad08f', 0.034, 6)
    back.material.map = barFrame()
    back.scale.x = 0.52
    person.root.add(back, bar)
    this.stage.scene.add(person.root)
    return { person, bar, back, held: '', seen: '', load, bubble: null, heard: -1, age: 0 }
  }

  /** Clears everything tied to one game, before another is shown. */
  reset(): void {
    for (const v of this.walkers.values()) { this.hush(v); v.person.dispose() }
    this.walkers.clear()
    for (const v of this.crew.values()) { this.empty(v.load); v.person.dispose() }
    this.crew.clear()
    for (const p of this.heroes.values()) p.dispose()
    this.heroes.clear()
    this.market.reset()
    this.night.reset()
    this.street.reset()
    this.bare = false
    for (const r of this.rising.splice(0)) this.gone(r.sprite)
    this.heldKey = ''
    this.shelves.length = 0
    this.crates.clear()
    this.noises.length = 0
    this.empty(this.player.load)
    this.empty(this.fixed)
    this.position = [...START]
    this.yaw = Math.PI / 2
    this.pitch = 0.22
    this.player.root.rotation.y = -Math.PI / 2
    this.still()
  }
}

/** What metal and glass mirror: a dark room with a few warm lights and one cold window. */
export function around(renderer: WebGLRenderer): Texture {
  const room = new Scene(), make = (color: string, power: number, size: [number, number, number], at: [number, number, number]) => { const m = new Mesh(new BoxGeometry(...size), new MeshBasicMaterial({ color })); m.material.color.multiplyScalar(power); m.position.set(...at); room.add(m) }
  const shell = new Mesh(new BoxGeometry(20, 10, 20), new MeshBasicMaterial({ color: '#2b1d13', side: BackSide }))
  room.add(shell, new AmbientLight())
  make('#3a2616', 1, [20, 0.1, 20], [0, -4.9, 0])
  for (const [x, z] of [[-5, 3], [5, -2], [0, -7]]) make('#ffb066', 14, [1.2, 1.6, 1.2], [x, 3, z])
  make('#7fa2e8', 3, [3, 3, 0.2], [2, 1, 9.8])
  const maker = new PMREMGenerator(renderer), { texture } = maker.fromScene(room, 0.03)
  maker.dispose()
  room.traverse(o => { if (o instanceof Mesh) { o.geometry.dispose(); o.material.dispose() } })
  return texture
}
