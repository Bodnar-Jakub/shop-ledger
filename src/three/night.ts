import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, type MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial, Sprite, SpriteMaterial, type Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CLASSES } from '../sim/classes'
import { hash } from '../sim/folk'
import { EAST, FRONT, NIGHT_SPOTS, NIGHT_STALL, type Point, STALL_SPOTS } from '../sim/layout'
import { NIGHT, type NightBuyer, phase } from '../sim/night'
import { whereIs } from '../sim/shop'
import { DAY, dayOf } from '../sim/state'
import type { GameState } from '../sim/types'
import { goods } from './items'
import { stall, TOP } from './market'
import { ball, box, build, crate, type Part, tube } from './models'
import { Person } from './people'
import { glow } from './textures'

const CLOTHS = ['#1f4d5e', '#6b3a1c', '#4a2350']
/** What the two others sell. */
const OTHERS = [['lucky_coin', 'silver_ring', 'music_box', 'old_map', 'carved_idol'], ['honey', 'spiced_wine', 'cheese', 'apples', 'bread']]
/** Paper lanterns on a line that sags from post to post. */
const LINES: { x0: number; x1: number; z: number; y: number }[] = [[9.6, 14.4, 11.3], [14.4, 19.2, 11.3], [19.2, 24, 11.3], [24, 29, 11.3], [9.5, 14.7, FRONT + 0.5], [23.3, 29.2, FRONT + 0.5]].map(([x0, x1, z]) => ({ x0, x1, z, y: 3 }))
const HUNG = LINES.flatMap(l => Array.from({ length: 6 }, (_, i): [number, number, number] => { const t = (i + 0.5) / 6; return [l.x0 + (l.x1 - l.x0) * t, l.y - 0.2 - Math.sin(Math.PI * t) * 0.32, l.z] }))
const PAPER = ['#ffb45c', '#ff8a4a', '#ffd58a']
const lines = () => build([
  ...LINES.flatMap((l): Part[] => Array.from({ length: 12 }, (_, i): Part => {
    const y = (t: number) => l.y - Math.sin(Math.PI * t) * 0.32, a = i / 12, b = (i + 1) / 12, w = (l.x1 - l.x0) / 12, tilt = Math.atan2(y(b) - y(a), w)
    return [box(w / Math.cos(tilt) + 0.01, 0.012, 0.012), '#2b2018', [l.x0 + (l.x1 - l.x0) * (a + b) / 2, (y(a) + y(b)) / 2, l.z], [0, 0, tilt]]
  })),
  ...[...new Set(LINES.filter(l => l.z > 10).flatMap(l => [l.x0, l.x1]))].map((x): Part => [tube(0.03, 0.045, 3.05, 8), '#4a3020', [x, 1.52, 11.3]]),
  ...HUNG.flatMap(([x, y, z]): Part[] => [[box(0.09, 0.02, 0.09), '#2b2018', [x, y + 0.115, z]], [box(0.09, 0.02, 0.09), '#2b2018', [x, y - 0.115, z]]]),
])
const papers = () => build(HUNG.map(([x, y, z], i): Part => [ball(0.105, 10), PAPER[i % 3], [x, y, z]]))

/** Where people stop to look: before every stall but yours, and at the counter across the street. */
const STOPS: Point[] = [...STALL_SPOTS, ...NIGHT_SPOTS.slice(1)].flatMap(([x, z]): Point[] => [[x - 0.5, z - 1.05], [x + 0.5, z - 1.05]])
export const NIGHT_CROWD = { plain: 3, rich: 9 }
const STEP = 1.2

interface Guest { person: Person; way: Point[]; rest: number; stop: number; turns: number }
interface Buyer { person: Person; bar: Sprite; back: Sprite; held: string }

/** The market every seventh evening: more stalls, lanterns and a crowd. Only the buyers and the goods come from the rules. */
export class NightView {
  readonly root = new Group()
  private readonly lit = new Group()
  private readonly ware = new Mesh(new BufferGeometry())
  private readonly others: Mesh[]
  private wareKey = ''
  private readonly halos: Points
  private readonly pools: Mesh
  private guests: Guest[] = []
  private keepers: Person[] = []
  private goblin: Person | null = null
  private readonly step: Mesh
  private readonly buyers = new Map<number, Buyer>()
  private rich = true
  private time = 0

  constructor(private readonly material: MeshStandardMaterial) {
    const put = (g: BufferGeometry, x = 0, z = 0) => { const m = new Mesh(g, material); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; this.root.add(m); return m }
    NIGHT_SPOTS.forEach(([x, z], i) => put(stall(CLOTHS[i]), x, z))
    this.others = OTHERS.map((_, i) => put(new BufferGeometry(), ...NIGHT_SPOTS[i + 1]))
    this.restock()
    put(lines()).castShadow = false
    this.ware.material = material
    this.ware.castShadow = true
    this.ware.position.set(NIGHT_STALL[0], 0, NIGHT_STALL[1])
    this.step = put(crate(), NIGHT_STALL[0] + 0.72, NIGHT_STALL[1] + 0.78)
    const map = glow(), light = { map, blending: AdditiveBlending, depthWrite: false, transparent: true }
    this.halos = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(HUNG.flat(), 3)), new PointsMaterial({ ...light, color: '#ffb873', size: 0.8, opacity: 0.36 }))
    // Lantern light on the stones is painted on. Real lamps would cost every pixel on screen.
    const spots = [11.9, 15.3, 18.3, 21.3, 24.4, 27.5].map(x => new PlaneGeometry(4.6, 3.6).rotateX(-Math.PI / 2).translate(x, 0.008, 9.3))
    this.pools = new Mesh(mergeGeometries(spots), new MeshBasicMaterial({ ...light, color: '#ffc58a', opacity: 0.13 }))
    this.lit.add(new Mesh(papers(), new MeshBasicMaterial({ vertexColors: true })), this.halos, this.pools)
    this.root.add(this.ware, this.lit)
    this.root.visible = false
  }

  quality(rich: boolean): void { if (rich !== this.rich) { this.rich = rich; this.reset() } }
  /** Puts all goods out anew, after the graphics setting changed how finely they are made. */
  restock(): void {
    this.wareKey = '-'
    OTHERS.forEach((ids, i) => { this.others[i].geometry.dispose(); this.others[i].geometry = laid(ids.flatMap(id => [id, id, id, id])) })
  }

  update(s: GameState, at: number, dt: number, [x, z]: Point, eyes: Vector3, eye: Vector3): void {
    const now = phase(s), t = s.world!.night.stall
    this.root.visible = now !== 'none' && (z > 5 || x > EAST + 0.2)
    if (!this.root.visible) return
    this.time += dt
    this.lit.visible = now === 'open' || (now === 'before' && s.tick % DAY >= NIGHT.ready)
    ;(this.halos.material as PointsMaterial).opacity = 0.34 + Math.sin(this.time * 2.3) * 0.03
    const key = (t?.goods ?? []).filter(p => p.qty).map(p => `${p.item}${p.qty}`).join()
    if (key !== this.wareKey) {
      this.wareKey = key
      this.ware.geometry.dispose()
      this.ware.geometry = key ? laid(t!.goods.flatMap(p => Array<string>(p.qty).fill(p.item))) : new BufferGeometry()
      this.ware.visible = !!key
    }
    this.gather(s, now === 'open', !!t)
    // Nobody fills the picture by standing right before the camera.
    const seen = (p: Vector3) => Math.hypot(p.x - eye.x, p.z - eye.z) > 1.3, close = (p: Vector3) => Math.hypot(p.x - x, p.z - z)
    const buyer = !!t?.buyers.some(b => b.state === 'waiting')
    this.step.visible = !!this.goblin
    this.goblin?.animate(dt, 0, { pose: buyer ? 'serve' : '', look: !buyer && close(this.goblin.root.position) < 3 ? eyes : null })
    for (const k of this.keepers) k.animate(dt, 0, { pose: Math.sin(this.time * 0.4 + k.root.position.x) > 0.3 ? 'talk' : '', look: close(k.root.position) < 3.5 ? eyes : null })
    for (const g of this.guests) { this.wander(g, dt, [x, z]); g.person.root.visible = seen(g.person.root.position) }
    this.serve(t?.buyers ?? [], at, dt, seen)
  }

  /** One more person each frame until all are there, so that the opening never stalls. */
  private gather(s: GameState, open: boolean, mine: boolean): void {
    if (!open) { for (const g of this.guests.splice(0)) g.person.dispose(); for (const k of this.keepers.splice(0)) k.dispose() }
    if (!mine && this.goblin) { this.goblin.dispose(); this.goblin = null }
    const stand = (p: Person, x: number, y: number, z: number, turn: number) => { p.root.position.set(x, y, z); p.root.rotation.y = turn; p.turn(Math.sin(turn), Math.cos(turn), 9); this.root.add(p.root); return p }
    if (mine && !this.goblin) { this.goblin = stand(new Person(11, 'goblin'), NIGHT_STALL[0] + 0.72, 0.4, NIGHT_STALL[1] + 0.78, Math.PI); return }
    if (!open) return
    const n = this.keepers.length
    if (n < 2) { this.keepers.push(stand(new Person([2904, 3620][n], 'customer', (['rogue', 'townsfolk'] as const)[n], n === 1), NIGHT_SPOTS[n + 1][0], 0, NIGHT_SPOTS[n + 1][1] + 0.78, Math.PI)); return }
    const i = this.guests.length
    if (i >= (this.rich ? NIGHT_CROWD.rich : NIGHT_CROWD.plain)) return
    const h = hash(`${s.seed} ${dayOf(s.tick)} guest ${i}`), stop = (i * 4 + 3) % STOPS.length, at = STOPS[stop]
    this.guests.push({ person: stand(new Person(h % 100_000, 'customer', CLASSES[(h >>> 7) % CLASSES.length], !!(h & 1)), at[0], 0, at[1], 0), way: [], rest: 2 + (h % 5), stop, turns: h % 97 })
  }

  /** From stall to stall, out into the street and in again, so that nobody walks through a table. */
  private wander(g: Guest, dt: number, you: Point): void {
    const p = g.person.root.position, next = g.way[0]
    if (!next) {
      g.person.turn(0, 1, dt)
      g.person.animate(dt, 0, { pose: Math.sin(this.time * 0.35 + g.turns) > 0.1 ? 'browse' : 'talk' })
      if ((g.rest -= dt) > 0) return
      g.turns++
      const free = STOPS.map((_, i) => i).filter(i => i !== g.stop && !this.guests.some(o => o !== g && o.stop === i)), to = free[hash(`${g.turns} ${g.stop}`) % free.length], lane = 7.95 + (g.turns % 4) * 0.12
      g.way = [[p.x, lane], [STOPS[to][0], lane], STOPS[to]]
      g.stop = to
      g.rest = 4 + (g.turns % 5) * 1.5
      return
    }
    const dx = next[0] - p.x, dz = next[1] - p.z, d = Math.hypot(dx, dz)
    // They wait for you to step aside rather than walk through you.
    const ahead = ((you[0] - p.x) * dx + (you[1] - p.z) * dz) / Math.max(d, 0.01), stuck = ahead > 0 && Math.hypot(you[0] - p.x, you[1] - p.z) < 0.75
    if (d < 0.06) { g.way.shift(); return }
    const go = stuck ? 0 : Math.min(d, STEP * dt)
    p.x += (dx / d) * go; p.z += (dz / d) * go
    g.person.turn(dx, dz, dt)
    g.person.animate(dt, go ? STEP : 0)
  }

  private serve(all: NightBuyer[], at: number, dt: number, seen: (p: Vector3) => boolean): void {
    const here = new Set(all.map(b => b.id))
    for (const b of all) {
      let v = this.buyers.get(b.id)
      const p = whereIs(b, at)
      if (!v) {
        const person = new Person(b.look, 'customer', b.who, b.soft), sprite = (color: string, h: number, order: number) => { const m = new Sprite(new SpriteMaterial({ color, depthWrite: false, transparent: true, fog: false })); m.position.y = 2.15; m.scale.set(0.43, h, 1); m.renderOrder = order; return m }
        this.buyers.set(b.id, (v = { person, back: sprite('#14110d', 0.062, 5), bar: sprite('#9ad08f', 0.034, 6), held: '' }))
        person.root.add(v.back, v.bar)
        person.turn(p.dx, p.dz, 9)
        this.root.add(person.root)
      }
      const { root } = v.person, speed = dt ? Math.min(3, Math.hypot(p.x - root.position.x, p.z - root.position.z) / dt) : 0, left = (b.until - at) / NIGHT.patience, still = b.state === 'waiting', holds = still || b.mood === 'happy' ? b.item : ''
      root.position.set(p.x, 0, p.z)
      if (p.walking) v.person.turn(p.dx, p.dz, dt)
      else v.person.turn(0, 1, dt)
      if (holds !== v.held) { v.held = holds; v.person.palm.clear(); if (holds) v.person.palm.add(new Mesh(goods(holds), this.material)) }
      v.person.animate(dt, p.walking ? speed : 0, { inspect: still, pose: b.state === 'leaving' ? (b.mood === 'happy' ? 'glad' : 'cross') : left < 0.35 ? 'wait' : '' })
      v.bar.visible = v.back.visible = still
      v.bar.scale.x = 0.4 * Math.min(1, Math.max(0.02, left))
      v.bar.material.color.set(left < 0.35 ? '#ff6b52' : '#9ad08f')
      root.visible = seen(root.position)
    }
    for (const [id, v] of this.buyers) if (!here.has(id)) { this.away(v); this.buyers.delete(id) }
  }
  private away(v: Buyer): void { v.person.palm.clear(); v.bar.material.dispose(); v.back.material.dispose(); v.person.dispose() }

  /** Another game is about to be shown. */
  reset(): void {
    for (const g of this.guests.splice(0)) g.person.dispose()
    for (const k of this.keepers.splice(0)) k.dispose()
    this.goblin?.dispose()
    this.goblin = null
    for (const v of this.buyers.values()) this.away(v)
    this.buyers.clear()
    this.wareKey = '-'
  }
}
/** Up to twenty things in two rows on a table, facing the street. */
const laid = (ids: string[]): BufferGeometry => mergeGeometries(ids.slice(0, 20).map((id, n) => goods(id).clone().rotateY(Math.PI + (((n * 7) % 9) - 4) * 0.07).translate(-0.96 + Math.floor(n / 2) * 0.213, TOP, n % 2 ? 0.17 : -0.17)))
