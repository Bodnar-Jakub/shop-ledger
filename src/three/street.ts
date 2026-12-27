import { AdditiveBlending, Color, Group, Mesh, MeshBasicMaterial, type MeshStandardMaterial, PlaneGeometry, PointLight, Sprite, SpriteMaterial, Vector3 } from 'three'
import { classOf } from '../sim/classes'
import { FOLK, hash, lookOf, softOf } from '../sim/folk'
import { FIRESIDE, FRONT, type Point } from '../sim/layout'
import { fill, GOSSIP, STREET_TALK } from '../sim/lines'
import { NIGHT, phase } from '../sim/night'
import { running as newsNow } from '../sim/news'
import { seasonOf } from '../sim/seasons'
import { DAY, dayOf } from '../sim/state'
import type { GameState } from '../sim/types'
import type { SoundName } from '../ui/heard'
import { blaze, type Puff, Puffs } from './air'
import { Beast, Hen } from './creatures'
import { advance, along, CART, LANE, LENGTH, passing, RACE } from './lane'
import { Person } from './people'
import { coarse, piece, type Prop, Props } from './props'
import { bubble } from './speech'
import { glow } from './textures'

const BACK = Math.PI, FIRE: Point = [4, FRONT + 3.9]
/** Under the shop windows and at the foot of the walls, where nobody can stand anyway. What grows in the boxes is up to the season. */
const OUTSIDE: Prop[] = [
  ['trough0', 1.2, 1.13, FRONT + 0.3], ['trough1', 4, 1.13, FRONT + 0.3], ['trough0', 6.8, 1.13, FRONT + 0.3], ['bench', 4, 0, FRONT + 0.31], ['woodpile', 6.77, 0, FRONT + 0.38], ['apples', 1.58, 0, FRONT + 0.36, 0.08], ['sacks', 0.86, 0, FRONT + 0.36],
  ['broom', -0.32, 0, FRONT + 0.18], ['ladder', 8.1, 0, FRONT + 0.18, 0.02], ['bucket', 8.58, 0, FRONT + 0.36], ['cask', -5.5, 0, FRONT + 0.42, 1], ['crates', -4.62, 0, FRONT + 0.4], ['tools', -3.5, 0, FRONT + 0.18], ['haybale', -8.35, 0, FRONT + 0.4, 0.06], ['haybale', -8.3, 0.385, FRONT + 0.38, -0.08], ['strewn', -8.1, 0.002, FRONT + 0.75], ['bucket', -7.72, 0, FRONT + 0.36, 2],
  // By the low wall, and behind it.
  ['potatoes', -4.3, 0, FRONT + 4.12], ['basketstack', -4.75, 0, FRONT + 4.1, 1], ['pots', -7.9, 0, FRONT + 4.12, BACK], ['strewn', -4.5, 0.002, FRONT + 3.9, 1], ['cask', 7.55, 0, FRONT + 4.9], ['cask', 8.06, 0, FRONT + 4.92, 2], ['crates', -0.9, 0, FRONT + 4.86, BACK], ['haybale', 3, 0, FRONT + 4.87, 0.03], ['sackheap', -8.2, 0, FRONT + 4.87],
  // Round the fire.
  ['brazier', FIRE[0], 0, FIRE[1], 0.3], ['embers', FIRE[0], 0, FIRE[1]], ['kettle', FIRE[0], 0, FIRE[1]], ['busker', 2.2, 0, FRONT + 3.6], ['logseat', 5.02, 0, FRONT + 4.16], ['supper', 3.18, 0, FRONT + 3.72, 0.5], ['firelogs', 2.95, 0, FRONT + 4.14, 0.1], ['firelogs', 4.35, 0, FRONT + 4.18, 1.62, 0.85],
  // Before the houses across the lane.
  ['well', 11.2, 0, FRONT + 7.88], ['handcart', 8.6, 0, FRONT + 7.95, Math.PI / 2], ['handcart_wheels', 8.6, 0, FRONT + 7.95, Math.PI / 2], ['strewn', 8.6, 0.002, FRONT + 7.7], ['wagon', 27.2, 0, FRONT + 7.98], ...[-0.68, 0.68].flatMap((x): Prop[] => [-1, 1].map((k): Prop => ['wheel_old', 27.2 + x, 0.46, FRONT + 7.98 + k * 0.45, Math.PI / 2])),
  ['tub', -9.2, 0, FRONT + 7.75], ['basketstack', -8.55, 0, FRONT + 7.85], ['woodstack', -6.9, 0, FRONT + 8.15, BACK], ['woodpile', 1.9, 0, FRONT + 7.64, BACK], ['bench', 5.1, 0, FRONT + 7.68, BACK], ['cask', 19.5, 0, FRONT + 7.62], ['cask', 20.02, 0, FRONT + 7.62, 1], ['crates', 22.8, 0, FRONT + 7.68, BACK],
  ['bunting', 6.55, 0, FRONT + 7.27], ['bunting', 24.25, 0, FRONT + 7.27], ['crossing', 8.9, 0, FRONT + 3.9, -Math.PI / 2],
]
/** In autumn pumpkins and corn stand in their place. */
const SPARE: Prop[] = [['wheel_lean', 5.52, 0, FRONT + 0.18], ['roots', 2.32, 0, FRONT + 0.39], ['cabbages', 2.84, 0, FRONT + 0.36, -0.05]]
/** Along the fence and the walls of the yard, clear of where crates are left. */
const YARD: Prop[] = [
  ['coop', 1.58, 0, -4.5], ['feeder', 3.5, 0, -4.27, BACK], ['woodstack', 6.7, 0, -9.62], ['block', 8.6, 0, -8.14, 1.2], ['tools', 8.84, 0, -6.9, -Math.PI / 2], ['hayheap', 1.62, 0, -9.52], ['strewn', 1.95, 0.002, -8.9], ['strewn', 2.2, 0.002, -5.2, 1], ['bucket', 1.36, 0, -8.68], ['ladder', 5.63, 0, -4.17, BACK], ['grain', 2.36, 0, -4.38], ['hoe', 1.17, 0, -7.7, Math.PI / 2], ['sackheap', 4.9, 0, -9.66],
]

type Voice = { person: Person; bubble: Sprite | null; age: number; /** Said something and not yet out of earshot. */ said: boolean; count: number }
interface Stroller extends Voice { gone: number; far: boolean }
interface Standing extends Voice { at: Point; look: Point; act: 'lute' | 'warm' | 'listen' }
const WARM = new Vector3()
/** How high the axle of the cart is. */
const WHEEL = 0.56
const FROM_CHIMNEY: Puff = { from: 0.45, to: 2.7, life: 9, alpha: 0.3, color: new Color(0.045, 0.052, 0.07), lift: 0.42, drag: 0.5, drift: 0.3 }
const FROM_FIRE: Puff = { from: 0.22, to: 1.1, life: 3.4, alpha: 0.13, color: new Color(0.12, 0.09, 0.075), lift: 0.62, drag: 0.8, drift: 0.12 }
const DUST: Puff = { from: 0.12, to: 0.6, life: 1.7, alpha: 0.16, color: new Color(0.11, 0.09, 0.07), lift: 0.06, drag: 1.6, drift: 0.05 }
const BREATH: Puff = { from: 0.05, to: 0.32, life: 1.5, alpha: 0.2, color: new Color(0.3, 0.34, 0.42), lift: 0.06, drag: 2.2, drift: 0.04 }
const SPARK: Puff = { from: 0.022, to: 0.008, life: 1.6, alpha: 1, color: new Color(5, 1.7, 0.35), lift: 0.35, drag: 0.7, drift: 0.35 }
const PACE = 1.15, SEEN = 34, SPOKEN = 5, HEARS = 4.2
const PLACES: { x: number; act: Standing['act'] }[] = [{ x: 1.62, act: 'lute' }, { x: 4.85, act: 'warm' }, { x: 2.75, act: 'listen' }]
/** How many are about. A computer without a graphics card gets by with a few. */
export const CROWD = { plain: { walkers: 3, fireside: 2, hens: 2 }, rich: { walkers: 8, fireside: 3, hens: 3 } }

/** Life outside the shop. None of it is part of the game's rules: nobody here buys, blocks or rolls a die. */
export class StreetView {
  readonly root = new Group()
  private readonly still: Props
  private readonly spare: Props
  private readonly yard: Props
  private readonly wash: Mesh
  private readonly fire: { flames: ReturnType<typeof blaze>; halo: Sprite; pool: Mesh; light: PointLight }
  /** Lanterns of the market. They are always there, or the picture would stall when they are lit. */
  private readonly lanterns: PointLight[]
  private readonly smoke = new Puffs(260)
  private readonly sparks = new Puffs(60, true)
  private due = { chimney: 0, fire: 0, spark: 0, breath: 0, dust: 0 }
  private readonly cart = new Group()
  private readonly wheels: Mesh[]
  /** What people carry, drawn more roughly on low graphics. */
  private pieces: Mesh[] = []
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
    const own = (node: string, to: Group, x = 0, y = 0, z = 0) => { const m = piece(node, material); m.position.set(x, y, z); to.add(m); this.pieces.push(m); return m }
    this.still = new Props(OUTSIDE, material); this.spare = new Props(SPARE, material); this.yard = new Props(YARD, material)
    this.wash = own('washing', this.still.root, -8.1, 3.6, FRONT + 8)
    const halo = glow(), flames = blaze(0.36, 1.0, [[0, 0, 1], [-0.12, 0.05, 0.78], [0.13, 0.03, 0.72], [0.02, -0.12, 0.62]])
    flames.position.set(FIRE[0], 0.58, FIRE[1])
    const h = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.32, color: '#ffb070' }))
    h.position.set(FIRE[0], 0.95, FIRE[1])
    // Firelight on the stones, painted on for slow graphics, which have no lamp here.
    const pool = new Mesh(new PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.3 }))
    pool.position.set(FIRE[0], 0.006, FIRE[1])
    pool.visible = false
    this.still.root.add(flames, h, pool)
    const lamp = (color: string, reach: number, x: number, y: number, z: number) => { const l = new PointLight(color, 0, reach, 1.7); l.position.set(x, y, z); this.root.add(l); return l }
    this.fire = { flames, halo: h, pool, light: lamp('#ff8a3c', 11, FIRE[0], 1.2, FIRE[1] - 0.1) }
    this.lanterns = [lamp('#ffb366', 9, 12.4, 1.75, 8.9), lamp('#ffb366', 10, 25.9, 1.75, 8.85)]

    this.pony = new Beast('pony', material); this.hound = new Beast('hound', material); this.dog = new Beast('dog', material); this.cat = new Beast('cat', material)
    own('cart', this.cart)
    this.wheels = [-1, 1].map(i => own('wheel', this.cart, i * 0.51, WHEEL, 0))
    const lit = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.4 }))
    lit.position.set(0.4, 1.3, 0.9); lit.scale.setScalar(0.8)
    this.cart.add(lit)
    this.dog.root.position.set(FIRESIDE.x1 - 0.2, 0, FRONT + 3.75); this.dog.root.rotation.y = -Math.PI / 2 - 0.4
    this.root.add(this.still.root, this.spare.root, this.smoke.points, this.sparks.points, this.cart, this.pony.root, this.hound.root, this.dog.root, this.cat.root)
    this.hens = [0, 1, 2].map(i => { const n = new Hen(i, { x0: 2.3, x1: 5.4, z0: -6.1, z1: -4.5 }, material); this.yard.root.add(n.root); return n })
    this.root.add(this.yard.root)
  }

  quality(rich: boolean): void {
    if (rich === this.rich) return
    this.rich = rich
    for (const p of [this.still, this.spare, this.yard]) p.quality(rich)
    for (const m of this.pieces) coarse(m, rich)
    for (const l of [this.fire.light, ...this.lanterns]) l.visible = rich
    this.fire.pool.visible = !rich
    this.smoke.clear(); this.sparks.clear()
    this.people()
  }

  /** `eye` is the camera, `noise` is told what can be heard and how near it is. */
  update(s: GameState, dt: number, [x, z]: Point, eyes: Vector3, eye: Vector3, chatter: boolean, bright: boolean, said: (text: string) => void, noise: (name: SoundName, near: number) => void): void {
    const out = z > FRONT || x > 9.2, indoors = !out && z > -4 && x > -6
    // The yard is seen from the yard and through its two doors.
    this.yard.root.visible = !out && z < 0.5
    this.still.root.visible = out || indoors
    this.spare.root.visible = this.still.root.visible && seasonOf(s) !== 'autumn'
    this.time += dt
    if (this.yard.root.visible) {
      const n = this.rich ? CROWD.rich.hens : CROWD.plain.hens, foes: Point[] = [[x, z], ...s.world!.helpers.map(h => h.path[0] as Point)]
      this.hens.forEach((h, i) => { h.root.visible = i < n; if (i < n && h.update(dt, foes) && dt) { this.kick(h.root.position.x, h.root.position.z, 5); noise('cluck', 0.8 - Math.hypot(h.root.position.x - x, h.root.position.z - z) / 12) } })
    }
    // Indoors only what passes the open door is drawn, and on low graphics not even that.
    const lively = out || (indoors && this.rich)
    // On a market evening the passers-by are at the market, and no cart gets through.
    const quiet = phase(s) === 'open'
    for (const o of [this.cart, this.pony.root, this.hound.root, this.dog.root, this.cat.root]) o.visible = lively
    const airy = this.rich && (out || indoors || this.yard.root.visible)
    if (out && !this.outdoors && airy) this.fill()
    this.outdoors = out
    this.smoke.points.visible = this.sparks.points.visible = airy
    if (airy) { this.smoke.update(dt); this.sparks.update(dt) }
    const open = quiet || (phase(s) === 'before' && s.tick % DAY >= NIGHT.ready)
    this.shine(out, open)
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

    this.burn(dt)
    this.wash.rotation.x = Math.sin(this.time * 1.1) * 0.05 + Math.sin(this.time * 2.7) * 0.02
    if (airy) { if (out) this.chimney(dt); if (['autumn', 'winter'].includes(seasonOf(s))) this.breathe(dt, eye) }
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
      if (act === 'lute') { const m = this.held('lute'); m.rotation.z = -1.05; m.position.set(0.02, 0.02, -0.03); p.load.add(m) }
      p.root.position.set(at[0], 0, at[1]); p.root.rotation.y = Math.atan2(look[0] - at[0], look[1] - at[1])
      this.fireside.push({ ...voice(p), at, look, act })
    } else if (!this.driver) this.driver = p = someone(50)
    else if (this.strollers.length < n.walkers) {
      const i = this.strollers.length
      p = someone(i)
      // One carries a crate home, others light their own way.
      if (i % 4 === 1) { p.load.add(this.held('tote')) }
      else if (i % 4 === 2) {
        const m = this.held('lamp'), h = new Sprite(new SpriteMaterial({ map: this.fire.halo.material.map, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.42 }))
        m.position.y = -0.31; h.position.y = -0.18; h.scale.setScalar(0.85)
        p.palm.add(m, h)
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
      for (const w of this.wheels) w.rotation.x += (speed * dt) / WHEEL
      this.pony.animate(dt, speed)
      if (this.cart.visible && dt && (this.due.dust -= dt) < 0) { this.due.dust = 0.22; for (const i of [-1, 1]) this.kick(this.cart.position.x, this.cart.position.z + i * 0.5, 1) }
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

  private held(node: string): Mesh { const m = piece(node, this.material); if (!this.rich) coarse(m, false); this.pieces.push(m); return m }
  private outdoors = false
  private burn(dt: number): void {
    const t = this.time, k = 1 + 0.1 * Math.sin(t * 9.1) + 0.07 * Math.sin(t * 15.7) + 0.05 * Math.sin(t * 23.3), { flames, halo, pool, light } = this.fire
    flames.material.uniforms.time.value = t
    halo.scale.setScalar(2 * k)
    ;(pool.material as MeshBasicMaterial).opacity = 0.3 * k
    light.intensity = 13 * k
    light.position.set(FIRE[0] + Math.sin(t * 7.7) * 0.035, 1.2 + Math.sin(t * 11.3) * 0.03, FIRE[1] - 0.1 + Math.sin(t * 6.1) * 0.035)
    if (!this.rich || !dt) return
    for (this.due.fire -= dt; this.due.fire < 0; this.due.fire += 0.3) this.smoke.add(FROM_FIRE, FIRE[0] + (Math.random() - 0.5) * 0.2, 1.4, FIRE[1] + (Math.random() - 0.5) * 0.15, 0, 0.5)
    for (this.due.spark -= dt; this.due.spark < 0; this.due.spark += 0.05 + Math.random() * 0.3) this.sparks.add(SPARK, FIRE[0] + (Math.random() - 0.5) * 0.3, 0.8, FIRE[1] + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.5, 0.7 + Math.random() * 0.8, (Math.random() - 0.5) * 0.5)
  }
  /** Lanterns hang in the stalls every evening, and burn brighter at the night market. */
  private shine(out: boolean, market: boolean): void {
    const k = 1 + 0.04 * Math.sin(this.time * 6.3)
    this.lanterns.forEach((l, i) => { l.intensity = out ? (market ? 9 : 5) * k * (i ? 1.2 : 1) : 0 })
    if (!out) this.fire.light.intensity = 0
  }
  private chimney(dt: number): void {
    for (this.due.chimney -= dt; this.due.chimney < 0; this.due.chimney += 0.75 / this.chimneys.length) { const [x, y, z] = this.chimneys[Math.floor(Math.random() * this.chimneys.length)]; this.smoke.add(FROM_CHIMNEY, x + (Math.random() - 0.5) * 0.15, y - 0.1, z + (Math.random() - 0.5) * 0.15, 0.1, 0.35) }
  }
  /** Smoke hangs over the roofs already when you step outside. */
  private fill(): void { for (let i = 0; i < 24; i++) { this.chimney(0.35); this.smoke.update(0.35) } }
  /** Dust from under feet and wheels. */
  private kick(x: number, z: number, n: number): void { if (this.rich) for (let i = 0; i < n; i++) this.smoke.add(DUST, x + (Math.random() - 0.5) * 0.25, 0.06, z + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.5, 0.15, (Math.random() - 0.5) * 0.5) }
  /** On cold evenings breath can be seen. */
  private breathe(dt: number, eye: Vector3): void {
    if ((this.due.breath -= dt) > 0) return
    this.due.breath = 0.28
    const all = this.everyone().filter(p => p.root.visible && p.root.position.distanceTo(eye) < 11), p = all[Math.floor(this.time / 0.28) % Math.max(9, all.length)]
    const puff = (r: Group, y: number, ahead: number) => { const { x, z } = r.position, a = r.rotation.y; this.smoke.add(BREATH, x + Math.sin(a) * ahead, y, z + Math.cos(a) * ahead, Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35) }
    if (p) puff(p.root, p.height - 0.17, 0.17)
    if (this.pony.root.visible && Math.floor(this.time / 0.28) % 7 === 0) for (let i = 0; i < 3; i++) puff(this.pony.root, 1.42, 1.15)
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
    // Only the washing, the cart and its wheels stay.
    this.pieces.length = 4
  }
  /** Another game is about to be shown, with other townspeople. */
  reset(): void { this.people(); this.time = 23; this.tune = 0; this.songs = 0; this.quiet = 0; this.greeted = false }
}
