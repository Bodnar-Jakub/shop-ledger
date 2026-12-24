import { goods } from './items'
import { BoxGeometry, BufferGeometry, CanvasTexture, Group, Mesh, MeshStandardMaterial, PlaneGeometry, type Sprite, SRGBColorSpace, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { byId } from '../sim/catalog'
import { classOf } from '../sim/classes'
import { hash, lookOf, softOf } from '../sim/folk'
import { EAST, FRONT, type Point, PRICE_BOARD, RIVAL_FRONT, RIVAL_SHOP, STALL_SPOTS } from '../sim/layout'
import { fill, HAWK, SILAS } from '../sim/lines'
import { fortune, RIVAL, rivalOpen, rivalSale, STALLS } from '../sim/rival'
import { dayOf } from '../sim/state'
import type { GameState } from '../sim/types'
import { BOARDS, box, build, crate, type Part, spotOf, stand, tube } from './models'
import { Person } from './people'
import { bubble } from './speech'

export const TOP = 0.92
/** A table under a striped awning, facing -z. Each stall has its own colour. */
export const stall = (cloth: string): BufferGeometry => build([
  [box(2.3, 0.06, 0.86), '#7c5330', [0, TOP - 0.03, 0]], [box(2.2, 0.62, 0.05), '#4b301b', [0, 0.56, -0.36]], [box(2.24, 0.3, 0.02), cloth, [0, 0.74, -0.42]],
  ...[-1.1, 1.1].flatMap((x): Part[] => [[tube(0.035, 0.045, 2.2, 8), '#4a3020', [x, 1.1, -0.38]], [tube(0.035, 0.045, 2.5, 8), '#4a3020', [x, 1.25, 0.75]]]),
  ...Array.from({ length: 10 }, (_, i): Part[] => [[box(0.252, 0.025, 1.5), i % 2 ? '#cdbd98' : cloth, [-1.134 + i * 0.252, 2.36, 0.12], [-0.24, 0, 0]], [box(0.246, 0.15, 0.02), i % 2 ? '#cdbd98' : cloth, [-1.134 + i * 0.252, 2.11, -0.62]]]).flat(),
])
const CLOTHS = ['#7a5a24', '#6e2420', '#3b2f63']
/** Boards across their front while nobody is there. */
const shutters = (w: number): BufferGeometry => build([
  ...Array.from({ length: Math.round(w / 0.3) }, (_, i): Part => [box(0.29, 1.62, 0.05), ['#4b301b', '#553720', '#432a17'][i % 3], [-w / 2 + 0.15 + i * 0.3, 1.8, 0]]),
  ...[1.3, 2.3].map((y): Part => [box(w, 0.12, 0.05), '#6a4626', [0, y, 0.05]]),
])
const awning = (w: number): BufferGeometry => build(Array.from({ length: Math.round(w / 0.3) }, (_, i): Part[] => [
  [box(0.3, 0.03, 1.1), i % 2 ? '#b59a5a' : '#23423c', [-w / 2 + 0.15 + i * 0.3, 2.72, 0.5], [0.3, 0, 0]], [box(0.292, 0.16, 0.02), i % 2 ? '#b59a5a' : '#23423c', [-w / 2 + 0.15 + i * 0.3, 2.48, 1.02]],
]).flat())

/** What the rival has on show behind the counter, dearest at eye level. */
const SHOWN = [['iron_sword', 'mace', 'spear', 'war_axe', 'short_bow', 'dagger', 'kite_shield', 'buckler', 'boots'], ['healing', 'tonic', 'silver_ring', 'music_box', 'honey', 'ale', 'swiftness', 'silk', 'cheese']]

/** Paint or chalk on a board, drawn again only when the words change. */
class Written {
  readonly mesh: Mesh
  private readonly canvas = document.createElement('canvas')
  private readonly map: CanvasTexture
  private key = ''
  constructor(w: number, h: number, dots = 170) {
    this.canvas.width = Math.round(w * dots); this.canvas.height = Math.round(h * dots)
    this.map = new CanvasTexture(this.canvas)
    this.map.colorSpace = SRGBColorSpace
    this.map.anisotropy = 4
    // A little light of its own, so that it can be read at night.
    this.mesh = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map: this.map, roughness: 0.9, emissive: '#ffffff', emissiveMap: this.map, emissiveIntensity: 0.22 }))
  }
  draw(key: string, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): void {
    if (key === this.key) return
    this.key = key
    paint(this.canvas.getContext('2d')!, this.canvas.width, this.canvas.height)
    this.map.needsUpdate = true
  }
}
const FONT = '"Palatino Linotype", Palatino, Georgia, serif'

interface Speaker { person: Person; at: Point; bubble: Sprite | null; age: number; ready: boolean }
const HEARS = 3.2, FORGETS = 6, SPOKEN = 5

/** The market street: the rival's shop, its people and the stalls. Nothing here is drawn or moved while you are indoors. */
export class MarketView {
  readonly root = new Group()
  private readonly boards: Mesh
  private readonly awning: Mesh
  private readonly sign = new Written(4.7, 0.62)
  private readonly prices = new Written(1, 1.3, 260)
  private readonly wares: { key: string; mesh: Mesh | null }[] = STALLS.map(() => ({ key: '', mesh: null }))
  private readonly step: Mesh
  private readonly shown: Mesh[]
  private keepers: Speaker[] = []
  private host: Speaker | null = null
  private hosted = ''
  private guests: { person: Person; x: number }[] = []
  private out = false

  constructor(private readonly material: MeshStandardMaterial) {
    const mid = (RIVAL_FRONT[0] + RIVAL_FRONT[1]) / 2, wide = RIVAL_FRONT[1] - RIVAL_FRONT[0]
    const put = (g: BufferGeometry, x: number, z: number) => { const m = new Mesh(g, material); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; this.root.add(m); return m }
    STALL_SPOTS.forEach(([x, z], i) => put(stall(CLOTHS[i]), x, z))
    this.shown = SHOWN.map((_, k) => put(new BufferGeometry(), mid - 1.35 + k * 2.7, RIVAL_SHOP.z0 + 0.55))
    this.restock()
    this.awning = put(awning(wide), mid, FRONT + 0.1)
    this.boards = put(shutters(wide), mid, FRONT + 0.12)
    this.step = put(crate(), mid, FRONT - 1.05)
    this.sign.mesh.position.set(mid, 3.12, FRONT + 0.2)
    this.prices.mesh.position.set((PRICE_BOARD.x0 + PRICE_BOARD.x1) / 2, 1.45, PRICE_BOARD.z1 + 0.005)
    const frame = new Mesh(new BoxGeometry(1.1, 1.4, 0.07), new MeshStandardMaterial({ color: '#4a3020', roughness: 0.85 }))
    frame.position.set(this.prices.mesh.position.x, 1.45, PRICE_BOARD.z0 + 0.045)
    this.root.add(this.sign.mesh, this.prices.mesh, frame)
    this.root.visible = false
  }

  /** Puts all goods out anew, after the graphics setting changed how finely they are made. */
  restock(): void {
    SHOWN.forEach((all, k) => {
      const parts = [stand('plain', true)]
      all.forEach((id, i) => { const at = spotOf(i, true); for (let n = 0; n < 6; n++) parts.push(goods(id).clone().rotateY(((n * 7 + i * 5) % 9 - 4) * 0.055).translate(at.x + ((n % 4) - 1.5) * 0.175, BOARDS[at.row], 0.14 - Math.floor(n / 4) * 0.27)) })
      this.shown[k].geometry.dispose()
      this.shown[k].geometry = mergeGeometries(parts)
    })
    for (const w of this.wares) w.key = ''
  }

  /** `said` is told every line, so that what is heard can be known outside the picture. */
  update(s: GameState, dt: number, [x, z]: Point, eyes: Vector3, chatter: boolean, bright: boolean, said: (text: string) => void): void {
    const out = z > 5 || x > EAST + 0.2
    this.root.visible = out
    if (!out) { this.out = false; return }
    const r = s.world!.rival, open = rivalOpen(s), mine = r.bought !== null
    if (!this.out) { this.out = true; this.invite(s) }
    this.boards.visible = !open && !mine
    this.awning.visible = open || mine
    this.paint(s, open, mine)
    this.fillStalls(s)
    this.serve(s, open, mine)
    this.step.visible = mine
    const near = (p: Point) => Math.hypot(x - p[0], z - p[1])
    for (const k of [...this.keepers, ...(this.host ? [this.host] : [])]) {
      const far = near(k.at)
      k.person.animate(dt, 0, { look: far < 4.5 ? eyes : null, speaking: !!k.bubble && k.age < 2.2, pose: k.bubble && k.age < 3 ? 'talk' : '' })
      if (far > FORGETS) k.ready = true
      if (far < HEARS && k.ready) {
        k.ready = false
        const text = this.words(s, k)
        // One at a time, or neither could be read.
        if (text && chatter) { for (const o of [...this.keepers, ...(this.host ? [this.host] : [])]) this.hush(o); k.bubble = bubble(text[0].toUpperCase() + text.slice(1), bright); k.bubble.position.y = k.person.height + 0.32; k.age = 0; k.person.root.add(k.bubble); said(text[0].toUpperCase() + text.slice(1)) }
      }
      if (!k.bubble) continue
      k.age += dt
      k.bubble.material.opacity = Math.min(1, k.age * 6 + 0.1, (SPOKEN - k.age) * 3)
      if (k.age > SPOKEN) this.hush(k)
    }
    for (const g of this.guests) g.person.animate(dt, 0, { pose: 'browse', look: near([g.x, 8]) < 2.6 ? eyes : null })
  }

  private words(s: GameState, k: Speaker): string {
    const key = hash(`${s.seed} ${dayOf(s.tick)} ${k.at[0]}`), i = this.keepers.indexOf(k)
    if (i >= 0) { const b = s.world!.rival.stalls[i]; return b ? fill(b.left ? HAWK.fresh : HAWK.sold, key, { x: b.price, item: byId(b.item).name.toLowerCase() }) : '' }
    if (s.world!.rival.bought !== null) return fill(SILAS.goblin, key)
    const sale = rivalSale(s), won = s.world!.rival.won.length
    return fill(sale ? SILAS.sale : fortune(s) === 'nearly broke' ? SILAS.broke : won > 7 ? SILAS.winning : SILAS.plain, key, { want: sale?.kind, x: won })
  }
  private hush(k: Speaker): void { if (k.bubble) { k.bubble.removeFromParent(); k.bubble.material.map?.dispose(); k.bubble.material.dispose() } k.bubble = null }

  private place(person: Person, x: number, y: number, z: number, turn: number): Person { person.root.position.set(x, y, z); person.root.rotation.y = turn; person.turn(Math.sin(turn), Math.cos(turn), 9); this.root.add(person.root); return person }
  private speaker(person: Person, x: number, y: number, z: number, turn: number): Speaker { return { person: this.place(person, x, y, z, turn), at: [x, z], bubble: null, age: 0, ready: true } }

  private serve(s: GameState, open: boolean, mine: boolean): void {
    if (s.world!.rival.stalls.length && !this.keepers.length) this.keepers = STALL_SPOTS.map(([x, z], i) => this.speaker(new Person([4031, 2217, 1322][i], 'customer', (['artisan', 'fighter', 'rogue'] as const)[i], i !== 1), x, 0, z + 0.78, Math.PI))
    const who = open ? 'silas' : mine ? 'goblin' : ''
    if (who === this.hosted) return
    this.hosted = who
    if (this.host) { this.hush(this.host); this.host.person.dispose(); this.host = null }
    const mid = (RIVAL_FRONT[0] + RIVAL_FRONT[1]) / 2
    if (who) this.host = this.speaker(open ? new Person(1750, 'customer', 'noble', false) : new Person(6, 'goblin'), mid, open ? 0 : 0.4, FRONT - 1.05, 0)
  }

  /** Those they won over stand at their counter: the very people who used to come to you. */
  private invite(s: GameState): void {
    for (const g of this.guests) g.person.dispose()
    const { won } = s.world!.rival, first = Math.floor(s.tick / 60)
    this.guests = rivalOpen(s) ? won.slice(0, 2).map((_, i) => {
      const name = won[(first + i) % won.length], x = [17.5, 20.9][i]
      return { person: this.place(new Person(lookOf(s, name), 'customer', classOf(s, name), softOf(name)), x, 0, FRONT + 0.85, Math.PI), x }
    }) : []
  }

  private fillStalls(s: GameState): void {
    this.wares.forEach((w, i) => {
      const b = s.world!.rival.stalls[i], key = b ? `${b.item}${b.left}` : ''
      if (key === w.key) return
      w.key = key
      if (w.mesh) { w.mesh.geometry.dispose(); w.mesh.removeFromParent(); w.mesh = null }
      if (!b?.left) return
      const [x, z] = STALL_SPOTS[i]
      w.mesh = new Mesh(mergeGeometries(Array.from({ length: b.left }, (_, n) => goods(b.item).clone().rotateY(Math.PI + (((n * 7) % 9) - 4) * 0.07).translate(-0.8 + (n % 6) * 0.32, TOP, -0.2 + Math.floor(n / 6) * 0.32))), this.material)
      w.mesh.position.set(x, 0, z)
      w.mesh.castShadow = true
      this.root.add(w.mesh)
    })
  }

  private paint(s: GameState, open: boolean, mine: boolean): void {
    const r = s.world!.rival, named = mine || dayOf(s.tick) >= r.opens - 2
    this.sign.draw(`${named}${mine}`, (g, w, h) => {
      g.fillStyle = '#17231f'; g.fillRect(0, 0, w, h)
      g.strokeStyle = '#a58344'; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, h - 18)
      g.fillStyle = '#d9b765'; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.font = `700 ${h * (mine ? 0.46 : 0.56)}px ${FONT}`
      g.fillText(named ? RIVAL.name : 'To let', w / 2, mine ? h * 0.34 : h * 0.5)
      if (mine) { g.font = `italic ${h * 0.2}px ${FONT}`; g.fillText('under new management', w / 2, h * 0.7) }
    })
    const sale = open ? rivalSale(s) : null, key = open ? `${dayOf(s.tick)}${sale?.kind}` : ''
    this.prices.draw(`${key}.`, (g, w, h) => {
      g.fillStyle = '#1b1f1d'; g.fillRect(0, 0, w, h)
      if (!open) return
      g.fillStyle = '#e6e0cf'; g.textBaseline = 'middle'; g.textAlign = 'center'
      g.font = `700 ${h * 0.085}px ${FONT}`; g.fillText('Today', w / 2, h * 0.09)
      // One thing of each kind; E reads them all.
      ;['bread', 'iron', 'healing', 'iron_sword', 'buckler', 'silver_ring'].forEach((id, i) => {
        const y = h * (0.21 + i * 0.105), cut = sale?.kind === byId(id).category
        g.fillStyle = cut ? '#f0c04f' : '#cfcabb'; g.font = `${h * 0.066}px ${FONT}`
        g.textAlign = 'left'; g.fillText(byId(id).name, w * 0.08, y)
        g.textAlign = 'right'; g.fillText(String(r.tags[id]), w * 0.92, y)
      })
      if (sale) { g.fillStyle = '#f0c04f'; g.textAlign = 'center'; g.font = `700 ${h * 0.078}px ${FONT}`; g.fillText(`${sale.kind} ${Math.round(RIVAL.sale * 100)}% off`, w / 2, h * 0.91) }
    })
  }

  /** Another game is about to be shown. */
  reset(): void {
    for (const k of [...this.keepers, ...(this.host ? [this.host] : [])]) { this.hush(k); k.person.dispose() }
    for (const g of this.guests) g.person.dispose()
    this.keepers = []; this.guests = []; this.host = null; this.hosted = ''; this.out = false
  }
}
