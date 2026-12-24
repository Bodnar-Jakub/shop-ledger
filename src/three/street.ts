import { AdditiveBlending, CanvasTexture, Float32BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three'
import { classOf } from '../sim/classes'
import { FOLK, hash, lookOf, softOf } from '../sim/folk'
import { FIRESIDE, FRONT, type Point } from '../sim/layout'
import { fill, GOSSIP, STREET_TALK } from '../sim/lines'
import { phase } from '../sim/night'
import { running as newsNow } from '../sim/news'
import { dayOf } from '../sim/state'
import type { GameState } from '../sim/types'
import type { SoundName } from '../ui/heard'
import { Beast, cartBody, coop, Hen, lute, SACK, wheel } from './creatures'
import { advance, along, CART, LANE, LENGTH, passing, RACE } from './lane'
import { ball, box, build, cone, crate, flame, lantern, oval, type Part, rock, tube, turned } from './models'
import { Person } from './people'
import { bubble } from './speech'
import { glow } from './textures'

const CLOTH = ['#7a2f2a', '#b08a3c', '#2f4f5c', '#5c6b3a', '#6a4a72']
/** Boxes of flowers under the shop windows, a bench and firewood by the wall, and pennants across the street. */
const dressing = () => build([
  ...[1.2, 4, 6.8].flatMap((x, w): Part[] => [
    [box(1.4, 0.2, 0.22), '#5d3d22', [x, 1.13, FRONT + 0.3]],
    ...Array.from({ length: 15 }, (_, i): Part[] => { const at = x - 0.6 + i * 0.086, up = 0.08 + ((i * 7) % 5) * 0.022, z = FRONT + 0.27 + ((i * 3) % 4) * 0.03; return [[oval(0.055, 0.075, 0.05, 7), ['#33502c', '#3f5f33', '#2b4527'][i % 3], [at, 1.24, z]], [ball(0.034, 7), [['#c9543f', '#e0a23c'], ['#8f6fc0', '#d9d0c0'], ['#d07a96', '#c9543f']][w][i % 2], [at, 1.24 + up, z + 0.02]]] }).flat(),
    // Some of it hangs over the edge.
    ...Array.from({ length: 22 }, (_, i): Part => [oval(0.028, 0.036, 0.014, 6), ['#33502c', '#3f5f33', '#2b4527'][i % 3], [x - 0.62 + ((i * 0.618) % 1) * 1.24, 1.2 - ((i * 0.377) % 1) ** 2 * 0.24, FRONT + 0.42], [0, 0, i]]),
  ]),
  // Under the windows, where nobody can stand anyway.
  [box(1.5, 0.06, 0.3), '#7a5230', [4, 0.44, FRONT + 0.31]], ...[-0.62, 0.62].map((x): Part => [box(0.08, 0.42, 0.26), '#4a3020', [4 + x, 0.21, FRONT + 0.3]]),
  ...Array.from({ length: 13 }, (_, i): Part => { const row = i < 5 ? 0 : i < 9 ? 1 : 2, k = i - [0, 5, 9][row]; return [tube(0.075, 0.075, 0.42, 8), ['#6b4a2e', '#7c5736', '#5b3f28'][i % 3], [6.45 + k * 0.155 + row * 0.077, 0.08 + row * 0.135, FRONT + 0.37], [Math.PI / 2, 0, 0]] }),
  [box(0.36, 0.34, 0.34), '#7a502a', [1.55, 0.17, FRONT + 0.33], [0, 0.1, 0]], ...[0, 1, 2, 3, 4].map((i): Part => [ball(0.075, 8), ['#a33a2a', '#b8562f'][i % 2], [1.43 + (i % 3) * 0.12, 0.36, FRONT + 0.27 + Math.floor(i / 3) * 0.12]]),
  [turned(SACK, 14), '#75623f', [0.98, 0, FRONT + 0.37], [0, 0.4, 0]],
  ...pennants(0, 13.1, FRONT + 7.27), ...pennants(17.7, 30.8, FRONT + 7.27),
  // The fire basket.
  [tube(0.3, 0.2, 0.36, 12), '#2d2f33', [FIRE[0], 0.44, FIRE[1]]], ...[0, 1, 2].map((i): Part => [box(0.04, 0.4, 0.04), '#2d2f33', [FIRE[0] + Math.cos(i * 2.1) * 0.2, 0.17, FIRE[1] + Math.sin(i * 2.1) * 0.2], [Math.sin(i * 2.1) * 0.25, 0, -Math.cos(i * 2.1) * 0.25]]),
])
/** Little flags on a line that sags from one house to another. */
function pennants(x0: number, x1: number, z: number): Part[] {
  const n = Math.round((x1 - x0) / 0.42), y = (t: number) => 3.3 - Math.sin(Math.PI * t) * 0.5
  return Array.from({ length: n }, (_, i): Part[] => {
    const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, tilt = Math.atan((y(t + 0.01) - y(t - 0.01)) / ((x1 - x0) * 0.02))
    return [[box((x1 - x0) / n / Math.cos(tilt) + 0.01, 0.012, 0.012), '#8a7a5a', [x, y(t), z], [0, 0, tilt]], [cone(0.12, 0.26, 3).scale(1, 1, 0.12), CLOTH[i % CLOTH.length], [x, y(t) - 0.14, z], [Math.PI, 0, 0]]]
  }).flat()
}
const FIRE: Point = [4, FRONT + 3.9]
const embers = () => build(Array.from({ length: 12 }, (_, i): Part => [rock(0.075), i % 3 ? '#ff7a2a' : '#ffc14d', [Math.cos(i * 2.4) * 0.17 * Math.sqrt((i + 1) / 12), 0.62, Math.sin(i * 2.4) * 0.17 * Math.sqrt((i + 1) / 12)]]))
/** Shirts and sheets on a line between two houses. */
const washing = () => build([[box(6.9, 0.012, 0.012), '#8a7a5a', [0, 0, 0]], ...[[-1.9, 0.6, 0.62, '#b9ae98'], [-1.05, 0.5, 0.5, '#54707c'], [-0.3, 0.62, 0.85, '#a89c86'], [0.55, 0.46, 0.55, '#8a4438'], [1.3, 0.7, 0.8, '#beb4a0'], [2, 0.34, 0.42, '#6d7650']].flatMap(([x, w, h, c]): Part[] => [[box(w as number, h as number, 0.02), c as string, [x as number, -(h as number) / 2, 0]]])])
/** By the fence of the yard: hay, a chopping block and logs, clear of where crates are left. */
const yardThings = () => build([
  ...Array.from({ length: 11 }, (_, i): Part => { const row = i < 5 ? 0 : i < 9 ? 1 : 2, k = i - [0, 5, 9][row]; return [tube(0.08, 0.08, 0.3, 8), ['#6b4a2e', '#7c5736', '#5b3f28'][i % 3], [6.6 + k * 0.165 + row * 0.08, 0.085 + row * 0.145, -9.69], [Math.PI / 2, 0, 0]] }),
  ...Array.from({ length: 26 }, (_, i): Part => { const x = [1.3, 8.7][i % 2] + Math.sin(i * 3.1) * 0.1, z = -9.4 + ((i * 0.618) % 1) * 5; return [cone(0.05, 0.2 + ((i * 5) % 4) * 0.05, 4), ['#33482a', '#3c5230', '#2a3d24'][i % 3], [x, 0.1, z], [Math.sin(i) * 0.2, i, 0]] }),
])

/** A sign of your own over the door. */
function sign(): Mesh {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, w = (c.width = 704), h = (c.height = 144)
  g.fillStyle = '#3a1518'; g.fillRect(0, 0, w, h)
  g.strokeStyle = '#b98f45'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20)
  g.fillStyle = '#e2bd68'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 84px "Palatino Linotype", Palatino, Georgia, serif'
  g.fillText('Shop Ledger', w / 2, h * 0.53)
  for (const x of [58, w - 58]) { g.beginPath(); g.arc(x, h / 2, 22, 0, Math.PI * 2); g.fill() }
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const m = new Mesh(new PlaneGeometry(2.2, 0.45), new MeshStandardMaterial({ map, roughness: 0.9, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.24 }))
  m.position.set(-2, 2.76, FRONT + 0.24)
  return m
}
/** Soft grey, for smoke. */
function puff(): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = c.height = 64
  const f = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  f.addColorStop(0, 'rgba(255,255,255,.55)'); f.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = f; g.fillRect(0, 0, 64, 64)
  return new CanvasTexture(c)
}

type Voice = { person: Person; bubble: Sprite | null; age: number; /** Said something and not yet out of earshot. */ said: boolean; count: number }
interface Stroller extends Voice { gone: number; far: boolean }
interface Standing extends Voice { at: Point; look: Point; act: 'lute' | 'warm' | 'listen' }
const WARM = new Vector3()
const PACE = 1.15, SEEN = 34, SPOKEN = 5, HEARS = 4.2
const PLACES: { x: number; act: Standing['act'] }[] = [{ x: 1.62, act: 'lute' }, { x: 4.85, act: 'warm' }, { x: 2.75, act: 'listen' }]
/** How many are about. A computer without a graphics card gets by with a few. */
export const CROWD = { plain: { walkers: 3, fireside: 2, hens: 2 }, rich: { walkers: 8, fireside: 3, hens: 3 } }

/** Life outside the shop. None of it is part of the game's rules: nobody here buys, blocks or rolls a die. */
export class StreetView {
  readonly root = new Group()
  private readonly still = new Group()
  private readonly yard = new Group()
  private readonly wash: Mesh
  private readonly fire: { flames: Mesh[]; halo: Sprite; pool: Mesh }
  private readonly smoke: Points
  private readonly cart = new Group()
  private readonly wheels: Mesh[]
  private readonly pony: Beast
  private readonly hound: Beast
  private readonly dog: Beast
  private readonly cat: Beast
  private readonly hens: Hen[]
  private driver: Person | null = null
  private racers: Person[] = []
  private strollers: Stroller[] = []
  private fireside: Standing[] = []
  private rich = true
  private time = 23
  private catAt = -3
  private tune = 0
  private hoof = 0
  private quiet = 0
  private greeted = false

  constructor(private readonly material: MeshStandardMaterial, private readonly chimneys: [number, number, number][]) {
    const add = (g: BufferGeometry, to: Group, x = 0, y = 0, z = 0) => { const m = new Mesh(g, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m }
    add(dressing(), this.still)
    this.still.add(sign())
    this.wash = add(washing(), this.still, -8.1, 3.6, FRONT + 8)
    add(embers(), this.still, FIRE[0], 0, FIRE[1])
    const hot = new MeshBasicMaterial({ color: '#ff9a3c', transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }), halo = glow()
    const flames = [0, 1, 2, 3].map(i => { const m = new Mesh(flame(), hot); m.position.set(FIRE[0] + Math.cos(i * 1.6) * 0.1, 0.72, FIRE[1] + Math.sin(i * 1.6) * 0.1); this.still.add(m); return m })
    const h = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }))
    h.position.set(FIRE[0], 0.85, FIRE[1])
    // Firelight on the stones, painted on: a real lamp would cost every pixel on screen.
    const pool = new Mesh(new PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.3 }))
    pool.position.set(FIRE[0], 0.006, FIRE[1])
    this.still.add(h, pool)
    this.fire = { flames, halo: h, pool }
    this.smoke = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(chimneys.length * PUFFS * 3), 3)).setAttribute('color', new Float32BufferAttribute(new Float32Array(chimneys.length * PUFFS * 4), 4)), new PointsMaterial({ map: puff(), size: 1.1, transparent: true, depthWrite: false, vertexColors: true }))
    this.smoke.frustumCulled = false

    this.pony = new Beast('pony', material); this.hound = new Beast('dog', material); this.dog = new Beast('dog', material); this.cat = new Beast('cat', material)
    add(cartBody(), this.cart)
    this.wheels = [-1, 1].map(i => add(wheel(), this.cart, i * 0.52, 0.46, 0))
    const lamp = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }))
    lamp.position.set(0.36, 1.2, 0.7); lamp.scale.setScalar(0.9)
    this.cart.add(lamp)
    this.dog.root.position.set(FIRESIDE.x1 - 0.2, 0, FRONT + 3.75); this.dog.root.rotation.y = -Math.PI / 2 - 0.4
    this.root.add(this.still, this.smoke, this.cart, this.pony.root, this.hound.root, this.dog.root, this.cat.root)

    add(coop(), this.yard, 1.58, 0, -4.5)
    add(yardThings(), this.yard)
    this.hens = [0, 1, 2].map(i => { const n = new Hen(i, { x0: 2.3, x1: 5.4, z0: -6.1, z1: -4.5 }, material); this.yard.add(n.root); return n })
    this.root.add(this.yard)
  }

  quality(rich: boolean): void {
    if (rich === this.rich) return
    this.rich = rich
    this.people()
  }

  /** `eye` is the camera, `noise` is told what can be heard and how near it is. */
  update(s: GameState, dt: number, [x, z]: Point, eyes: Vector3, eye: Vector3, chatter: boolean, bright: boolean, said: (text: string) => void, noise: (name: SoundName, near: number) => void): void {
    const out = z > FRONT || x > 9.2, indoors = !out && z > -4 && x > -6
    // The yard is seen from the yard and through its two doors.
    this.yard.visible = !out && z < 0.5
    this.still.visible = out || indoors
    this.time += dt
    if (this.yard.visible) {
      const n = this.rich ? CROWD.rich.hens : CROWD.plain.hens, foes: Point[] = [[x, z], ...s.world!.helpers.map(h => h.path[0] as Point)]
      this.hens.forEach((h, i) => { h.root.visible = i < n; if (i < n && h.update(dt, foes) && dt) noise('cluck', 0.8 - Math.hypot(h.root.position.x - x, h.root.position.z - z) / 12) })
    }
    // Indoors only what passes the open door is drawn, and on low graphics not even that.
    const lively = out || (indoors && this.rich)
    // On a market evening the passers-by are at the market, and no cart gets through.
    const quiet = phase(s) === 'open'
    for (const o of [this.smoke, this.cart, this.pony.root, this.hound.root, this.dog.root, this.cat.root]) o.visible = lively
    this.smoke.visible = out && this.rich
    if (!lively) { for (const p of this.everyone()) p.root.visible = false; return }
    this.gather(s)
    const seen = (px: number, pz: number) => {
      // Nobody fills the picture by standing right before the camera.
      if (Math.hypot(px - eye.x, pz - eye.z) < 2.1) return false
      if (out) return Math.hypot(px - x, pz - z) < SEEN
      const at = eye.x + ((px - eye.x) * (FRONT - eye.z)) / (pz - eye.z)
      return at > -3.6 && at < -0.4
    }
    const near = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z), muffled = out ? 1 : 0.35, heard = (name: SoundName, d: number, reach: number) => { if (dt && d < reach) noise(name, (1 - d / reach) * muffled) }
    this.quiet = Math.max(0, this.quiet - dt)

    this.burn()
    this.wash.rotation.x = Math.sin(this.time * 1.1) * 0.09 + Math.sin(this.time * 2.7) * 0.03
    if (this.smoke.visible) this.drift()
    if (quiet) { for (const v of this.strollers) { this.hush(v); v.person.root.visible = false } for (const o of [this.cart, this.pony.root, this.hound.root, ...this.racers.map(p => p.root), ...(this.driver ? [this.driver.root] : [])]) o.visible = false }
    else { this.stroll(s, dt, seen, near, eyes, out && chatter, bright, said)
    this.pass(dt, seen, near, heard) }

    // Round the fire.
    for (const f of this.fireside) {
      const p = f.person.root.position, d = near(p)
      if (!(f.person.root.visible = seen(p.x, p.z))) { this.hush(f); continue }
      const you = d < 3 && f.act !== 'lute'
      f.person.animate(dt, 0, { work: f.act === 'lute' ? 'lute' : '', pose: f.bubble && f.age < 3 ? 'talk' : f.act === 'listen' ? 'glad' : '', look: you ? eyes : null, speaking: !!f.bubble && f.age < 2.2, reach: f.act === 'warm' && !f.bubble ? WARM.set(FIRE[0] + 0.3, 1.0 + Math.sin(this.time * 0.9) * 0.03, FIRE[1]) : null, far: f.act === 'warm' && !f.bubble ? 0.75 : 0 })
      this.speak(s, f, d, dt, f.act === 'lute' ? 'lute' : 'fire', out && chatter, bright, said)
    }
    const music = Math.hypot(x - PLACES[0].x, z - FIRE[1])
    if (this.fireside.length && this.time > this.tune) {
      // Four phrases, then a breather.
      const n = (this.songs = (this.songs + 1) % 5)
      this.tune = this.time + (n ? 3.05 : 14)
      if (n) heard('lute', music, 15)
    }
    const d = near(this.dog.root.position), friendly = d < 2.6
    this.dog.root.visible = seen(this.dog.root.position.x, this.dog.root.position.z)
    this.dog.animate(dt, 0, { rest: !friendly, glad: friendly, look: d < 5 ? this.toward(this.dog.root, x, z) : 0 })
    if (friendly && !this.greeted) { this.greeted = true; heard('bark', d, 9) } else if (d > 7) this.greeted = false
    this.prowl(dt, x, z)
    this.cat.root.visible = seen(this.cat.root.position.x, this.cat.root.position.z)
    if (out && Math.floor(this.time / 47) !== Math.floor((this.time - dt) / 47)) heard('owl', 5, 9)
  }
  private songs = 0

  /** How far a head turns to look at a spot, as far as a neck goes. */
  private toward(root: Group, x: number, z: number): number { const a = Math.atan2(x - root.position.x, z - root.position.z) - root.rotation.y; return Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(a), Math.cos(a)))) }

  private everyone(): Person[] { return [...this.strollers.map(v => v.person), ...this.fireside.map(v => v.person), ...this.racers, ...(this.driver ? [this.driver] : [])] }
  /** One more person each frame until all are there, so that stepping outside never stalls. */
  private gather(s: GameState): void {
    const n = this.rich ? CROWD.rich : CROWD.plain, voice = (person: Person): Voice => ({ person, bubble: null, age: 0, said: false, count: 0 })
    // Townspeople you know, but nobody who might be standing at your counter: those are asked for by name.
    const someone = (i: number) => { const name = FOLK[(hash(`${s.seed} out`) + i * 7) % FOLK.length]; return new Person(lookOf(s, name) + 4111, 'customer', classOf(s, name), softOf(name)) }
    let p: Person
    if (this.fireside.length < n.fireside) {
      const { x, act } = PLACES[this.fireside.length], at: Point = [x, FIRE[1]], look: Point = act === 'lute' ? [x + 1, FIRE[1] - 1.6] : act === 'listen' ? [PLACES[0].x, FIRE[1]] : FIRE
      p = someone(40 + this.fireside.length)
      if (act === 'lute') { const m = new Mesh(lute(), this.material); m.rotation.z = -1.05; m.position.set(0.02, 0.02, -0.03); m.castShadow = true; p.load.add(m) }
      p.root.position.set(at[0], 0, at[1]); p.root.rotation.y = Math.atan2(look[0] - at[0], look[1] - at[1])
      this.fireside.push({ ...voice(p), at, look, act })
    } else if (!this.driver) this.driver = p = someone(50)
    else if (this.strollers.length < n.walkers) {
      const i = this.strollers.length
      p = someone(i)
      // One carries a crate home, others light their own way.
      if (i % 4 === 1) { const m = new Mesh(crate(), this.material); m.scale.setScalar(0.62); m.position.y = -0.1; m.castShadow = true; p.load.add(m) }
      else if (i % 4 === 2) {
        const m = new Mesh(lantern(), this.material), f = new Mesh(flame(), new MeshBasicMaterial({ color: '#ffd08a' })), h = new Sprite(new SpriteMaterial({ map: this.fire.halo.material.map, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }))
        for (const o of [m, f, h]) o.position.y = -0.2
        p.palm.add(m, f, h)
      }
      this.strollers.push({ ...voice(p), gone: LENGTH * ((Math.floor(i / 2) + (i % 2) * 0.5) / Math.ceil(n.walkers / 2)) + i, far: i % 2 === 1 })
    } else if (this.rich && this.racers.length < 2) this.racers.push((p = new Person(9 + this.racers.length * 5, 'goblin')))
    else return
    this.root.add(p.root)
  }

  private stroll(s: GameState, dt: number, seen: (x: number, z: number) => boolean, near: (p: { x: number; z: number }) => number, eyes: Vector3, chatter: boolean, bright: boolean, said: (text: string) => void): void {
    for (const far of [false, true]) {
      const line = this.strollers.filter(w => w.far === far), stopped = line.map(w => !!w.bubble && w.age < 3.2), was = line.map(w => w.gone)
      advance(was, stopped, PACE * dt).forEach((g, i) => {
        const w = line[i], { root } = w.person
        // Round the last corner they set out again, once the first stretch is clear.
        w.gone = g >= LENGTH && !line.some(o => o !== w && o.gone < 2) ? 0 : g
        const spot = along(far ? LANE.far : LANE.near, !far, w.gone), speed = w.gone > was[i] && dt ? PACE : 0, d = Math.hypot(spot.at[0] - eyes.x, spot.at[1] - eyes.z), hail = !!w.bubble && w.age < 3.2
        root.position.set(spot.at[0], 0, spot.at[1])
        if (hail) w.person.turn(eyes.x - spot.at[0], eyes.z - spot.at[1], dt)
        else w.person.turn(spot.dx, spot.dz, dt)
        if (!(root.visible = w.gone > 0 && w.gone < LENGTH && seen(...spot.at))) { this.hush(w); return }
        w.person.animate(dt, speed, { carry: this.strollers.indexOf(w) % 4 === 1 ? 0.18 : undefined, pose: hail ? 'glad' : '', look: d < 5 ? eyes : null, speaking: !!w.bubble && w.age < 2.2 })
        this.speak(s, w, near(root.position), dt, 'passing', chatter, bright, said)
      })
    }
  }

  private pass(dt: number, seen: (x: number, z: number) => boolean, near: (p: { x: number; z: number }) => number, heard: (name: SoundName, d: number, reach: number) => void): void {
    const { cart, race, east } = passing(this.time), spot = (gone: number) => along(LANE.mid, east, gone).at
    const set = (o: { position: Vector3; rotation: { y: number }; visible: boolean }, at: Point, to: Point) => { o.position.set(at[0], 0, at[1]); if (Math.hypot(to[0] - at[0], to[1] - at[1]) > 0.05) o.rotation.y = Math.atan2(to[0] - at[0], to[1] - at[1]); o.visible = seen(...at) }
    const going = cart !== null, speed = dt ? CART : 0
    for (const o of [this.cart, this.pony.root]) o.visible = going
    if (this.driver) this.driver.root.visible = going
    if (going) {
      // Each follows the one ahead, so the train bends round corners.
      set(this.cart, spot(cart), spot(cart + 2.1))
      set(this.pony.root, spot(cart + 2.1), spot(cart + 2.7))
      if (this.driver) { const at = spot(cart + 3.5), to = spot(cart + 4); this.driver.root.position.set(at[0], 0, at[1]); this.driver.root.visible = seen(...at); this.driver.turn(to[0] - at[0], to[1] - at[1], dt); if (this.driver.root.visible) this.driver.animate(dt, speed) }
      for (const w of this.wheels) w.rotation.x += (speed * dt) / 0.46
      this.pony.animate(dt, speed)
      this.hoof -= dt
      if (this.hoof <= 0) { this.hoof = 0.58; heard('hooves', near(this.pony.root.position), 14) }
    }
    this.hound.root.visible = this.rich && race !== null
    this.racers.forEach((p, i) => {
      p.root.visible = false
      if (race === null || race < i * 1.5) return
      const at = along(LANE.mid + (i ? 0.25 : -0.2), east, race - i * 1.5), v = (p.root.visible = seen(...at.at))
      p.root.position.set(at.at[0], 0, at.at[1])
      p.turn(at.dx, at.dz, dt)
      if (v) p.animate(dt, dt ? RACE : 0, { pose: 'glad' })
    })
    if (race !== null && this.rich) { const g = Math.max(0, race - 3.4); set(this.hound.root, spot(g), spot(g + 0.4)); this.hound.animate(dt, dt ? RACE : 0, { glad: true }) }
  }

  /** The cat has the low wall to itself: a few steps, then a long sit. */
  private prowl(dt: number, x: number, z: number): void {
    const { root } = this.cat, t = this.time % 40, ways = [-3, -7.4, 0.3], n = Math.floor(this.time / 40), to = ways[n % 3], walking = t > 24 && Math.abs(to - this.catAt) > 0.05
    if (walking) this.catAt += Math.sign(to - this.catAt) * Math.min(Math.abs(to - this.catAt), 0.55 * dt)
    root.position.set(this.catAt, 0.58, FRONT + 4.5)
    const want = walking ? Math.sign(to - this.catAt) * (Math.PI / 2) : Math.PI, turn = Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y))
    root.rotation.y += turn * Math.min(1, dt * 6)
    this.cat.animate(dt, walking && dt ? 0.55 : 0, { rest: !walking, look: !walking && Math.hypot(x - this.catAt, z - FRONT - 4.5) < 7 ? this.toward(root, x, z) : 0 })
  }

  private burn(): void {
    const t = this.time, k = 1 + 0.12 * Math.sin(t * 9.1) + 0.08 * Math.sin(t * 15.7)
    this.fire.flames.forEach((f, i) => f.scale.set(1.5, 2.6 + Math.sin(t * (8 + i * 1.7) + i * 2) * 0.8, 1.5))
    this.fire.halo.scale.setScalar(1.9 * k)
    ;(this.fire.pool.material as MeshBasicMaterial).opacity = 0.3 * k
  }
  private drift(): void {
    const at = this.smoke.geometry.getAttribute('position'), color = this.smoke.geometry.getAttribute('color')
    this.chimneys.forEach(([x, y, z], c) => {
      for (let i = 0; i < PUFFS; i++) {
        const n = c * PUFFS + i, k = (this.time * 0.075 + i / PUFFS + c * 0.37) % 1
        at.setXYZ(n, x + k * 1.6 + Math.sin(this.time * 0.5 + n) * 0.15 * k, y + k * 3.4, z + Math.cos(n * 2.1) * 0.2 * k)
        color.setXYZW(n, 0.2, 0.23, 0.3, Math.min(1, k * 8) * (1 - k) * 0.42)
      }
    })
    at.needsUpdate = color.needsUpdate = true
  }

  /** Someone near enough says one thing, and nobody else until it has been read. */
  private speak(s: GameState, v: Voice, d: number, dt: number, kind: keyof typeof STREET_TALK, chatter: boolean, bright: boolean, said: (text: string) => void): void {
    if (d > HEARS + 3) v.said = false
    if (chatter && dt && d < HEARS && !v.said && !this.quiet && !v.bubble) {
      v.said = true
      v.count++
      this.quiet = SPOKEN + 1.5
      const key = hash(`${s.seed} ${dayOf(s.tick)} ${kind} ${this.everyone().indexOf(v.person)} ${v.count}`), news = newsNow(s).flatMap(n => GOSSIP[n.id] ?? [])
      const text = fill(news.length && kind !== 'lute' && key % 3 === 0 ? news : STREET_TALK[kind], key >>> 3)
      v.bubble = bubble(text, bright)
      v.bubble.position.y = v.person.height + 0.07
      v.age = 0
      v.person.root.add(v.bubble)
      said(text)
    }
    if (!v.bubble) return
    v.age += dt
    v.bubble.material.opacity = Math.min(1, v.age * 6 + 0.1, (SPOKEN - v.age) * 3)
    if (v.age > SPOKEN || !chatter) this.hush(v)
  }
  private hush(v: Voice): void { if (v.bubble) { v.bubble.removeFromParent(); v.bubble.material.map?.dispose(); v.bubble.material.dispose() } v.bubble = null }

  private people(): void {
    for (const v of [...this.strollers, ...this.fireside]) this.hush(v)
    for (const p of this.everyone()) p.dispose()
    this.strollers = []; this.fireside = []; this.racers = []; this.driver = null
  }
  /** Another game is about to be shown, with other townspeople. */
  reset(): void { this.people(); this.time = 23; this.tune = 0; this.songs = 0; this.quiet = 0; this.greeted = false }
}
const PUFFS = 9
