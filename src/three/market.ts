import { goods } from './items'
import { type BufferGeometry, CanvasTexture, Group, type Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, type Sprite, SRGBColorSpace, Vector3 } from 'three'
import { byId } from '../sim/catalog'
import { classOf } from '../sim/classes'
import { hash, lookOf, softOf } from '../sim/folk'
import { EAST, FRONT, type Point, PRICE_BOARD, RIVAL_FRONT, RIVAL_SHOP, STALL_SPOTS } from '../sim/layout'
import { fill, HAWK, SILAS } from '../sim/lines'
import { fortune, RIVAL, rivalOpen, rivalSale, STALLS } from '../sim/rival'
import { seasonOf } from '../sim/seasons'
import { dayOf } from '../sim/state'
import type { GameState } from '../sim/types'
import { BOARDS, crate, heap, spot, spotOf, stand, unheap } from './models'
import { Person } from './people'
import { coarse, piece, type Prop, Props } from './props'
import { BODY, TITLE } from './lettering'
import { bubble } from './speech'

export const TOP = 0.92
/** What stands about in the market, at the foot of walls and fences and inside the rival's shop. */
const ABOUT: Prop[] = [
  ...STALL_SPOTS.flatMap(([x, z], i): Prop[] => [[`stall${i}`, x, 0, z], ['lamp', x + (i % 2 ? 0.3 : -0.35), 2.12, z + 0.62], ['slate', x + (i === 1 ? 0.62 : -0.62), 0.56, z - 0.5]]),
  // Along the fence, this side of the rival and beyond.
  ['crates', 9.75, 0, 5.47], ['cask', 10.55, 0, 5.52], ['haybale', 11.4, 0, 5.46], ['haybale', 11.33, 0.385, 5.44, 0.1], ['hayheap', 12.45, 0, 5.44], ['strewn', 12.2, 0.002, 5.9], ['tools', 13.45, 0, 5.2], ['sackheap', 14.32, 0, 5.46], ['bucket', 9.36, 0, 6.3],
  ['kegs', 23.75, 0, 5.42], ['basketstack', 24.6, 0, 5.46], ['crates', 25.4, 0, 5.47, 0.05], ['wheel_lean', 26.5, 0, 5.2], ['ladder', 25.95, 0, 5.2], ['haybale', 27.3, 0, 5.46], ['strewn', 27.1, 0.002, 5.8, 1], ['potatoes', 28.05, 0, 5.42], ['grain', 28.46, 0, 5.44], ['cask', 29.05, 0, 5.5],
  // Before the rival's front, between those who stand there.
  ['pots', 15.7, 0, FRONT + 0.36], ['potatoes', 16.42, 0, FRONT + 0.38], ['cabbages', 18.55, 0, FRONT + 0.47], ['apples', 19.35, 0, FRONT + 0.46, 0.1], ['onions', 20.05, 0, FRONT + 0.46, 0.4], ['kegs', 22.2, 0, FRONT + 0.42], ['cask', 22.85, 0, FRONT + 0.42],
  ['counterset', 19.2, 1.03, FRONT - 0.12],
  ['cask', 15.62, 0, 3.25], ['cask', 15.6, 0, 3.8, 2], ['crates', 15.5, 0, 4.7, Math.PI / 2], ['sackheap', 22.45, 0, 3.6, -Math.PI / 2], ['crates', 22.55, 0, 4.9, -Math.PI / 2], ['basketstack', 16.2, 0, 3.15],
  // By the low wall, behind the stalls.
  ['roots', 10.35, 0, 11.1], ['crates', 13.55, 0, 11.1, Math.PI], ['firelogs', 14.55, 0, 11.14], ['basketstack', 19.85, 0, 11.1], ['sacks', 22.75, 0, 11.12, Math.PI], ['cabbages', 25.95, 0, 11.12, Math.PI], ['cask', 29.05, 0, 11.05],
  ['crossing', 16.2, 0, FRONT + 3.9, -Math.PI / 2], ['crossing', 22.6, 0, FRONT + 3.9, -Math.PI / 2],
]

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

/** Chalk on slate, with the dust of what was wiped off. */
function chalked(g: CanvasRenderingContext2D, w: number, h: number, lines: string[]): void {
  g.fillStyle = '#23282a'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(210,214,208,${0.015 + (i % 4) * 0.008})`; g.lineWidth = 10 + (i * 7) % 22; g.beginPath(); g.moveTo(((i * 0.618) % 1) * w - 40, ((i * 0.377) % 1) * h); g.lineTo(((i * 0.618) % 1) * w + 90, ((i * 0.377) % 1) * h - 26); g.stroke() }
  g.fillStyle = '#d9d5c6'; g.textAlign = 'center'; g.textBaseline = 'middle'
  lines.forEach((l, i) => { g.font = `700 ${h * (i ? 0.44 : 0.25)}px ${BODY}`; g.fillText(l, w / 2, h * (lines.length === 1 ? 0.5 : i ? 0.66 : 0.24), w * 0.9) })
}
const shelfAt = (k: number): Point => [(RIVAL_FRONT[0] + RIVAL_FRONT[1]) / 2 - 1.35 + k * 2.7, RIVAL_SHOP.z0 + 0.55]

interface Speaker { person: Person; at: Point; bubble: Sprite | null; age: number; ready: boolean }
const HEARS = 3.2, FORGETS = 6, SPOKEN = 5

/** The market street: the rival's shop, its people and the stalls. Nothing here is drawn or moved while you are indoors. */
export class MarketView {
  readonly root = new Group()
  private readonly boards: Mesh
  private readonly awning: Mesh
  private readonly sign = new Written(4.7, 0.62)
  private readonly prices = new Written(1, 1.3, 260)
  private readonly wares: { key: string; goods: Group | null; slate: Written }[] = STALLS.map(() => ({ key: '', goods: null, slate: new Written(0.3, 0.2, 900) }))
  private readonly step: Mesh
  private readonly pieces: Mesh[]
  private stock: Group | null = null
  private readonly about: Props
  private readonly caps: Props
  private keepers: Speaker[] = []
  private host: Speaker | null = null
  private hosted = ''
  private guests: { person: Person; x: number }[] = []
  private out = false

  constructor(private readonly material: MeshStandardMaterial) {
    const mid = (RIVAL_FRONT[0] + RIVAL_FRONT[1]) / 2
    const put = (g: BufferGeometry, x: number, z: number) => { const m = new Mesh(g, material); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; this.root.add(m); return m }
    this.about = new Props(ABOUT, material)
    this.caps = new Props(STALL_SPOTS.map(([x, z]): Prop => ['snowcap', x, 0, z]), material)
    SHOWN.forEach((_, k) => put(stand('plain', true), shelfAt(k)[0], shelfAt(k)[1]))
    const own = (node: string, y: number, z: number, x = mid) => { const m = piece(node, material); m.position.set(x, y, z); this.root.add(m); return m }
    this.awning = own('awning', 0, FRONT + 0.1)
    this.boards = own('shutters', 0, FRONT + 0.12)
    this.step = put(crate(), mid, FRONT - 1.05)
    this.sign.mesh.position.set(mid, 3.12, FRONT + 0.225)
    this.prices.mesh.position.set((PRICE_BOARD.x0 + PRICE_BOARD.x1) / 2, 1.45, PRICE_BOARD.z1 + 0.005)
    this.pieces = [this.awning, this.boards, own('signboard', 3.12, FRONT + 0.215), own('priceframe', 1.45, PRICE_BOARD.z1 - 0.005, this.prices.mesh.position.x)]
    // Written on the slate that hangs on the front of each stall.
    this.wares.forEach(({ slate: { mesh } }, i) => { mesh.position.set(STALL_SPOTS[i][0] + (i === 1 ? 0.62 : -0.62), 0.68, STALL_SPOTS[i][1] - 0.508); mesh.rotation.set(0.22, Math.PI, 0, 'YXZ'); mesh.rotation.x = -0.22; this.root.add(mesh) })
    this.root.add(this.about.root, this.caps.root, this.sign.mesh, this.prices.mesh)
    this.restock()
    this.root.visible = false
  }

  /** Fewer triangles for slow graphics. */
  quality(rich: boolean): void { this.about.quality(rich); this.caps.quality(rich); for (const m of this.pieces) coarse(m, rich) }
  /** Puts all goods out anew, after the graphics setting changed how finely they are made. */
  restock(): void {
    if (this.stock) unheap(this.stock)
    this.stock = heap(SHOWN.flatMap((all, k) => all.flatMap((id, i) => { const at = spotOf(i, true), [x, z] = shelfAt(k); return Array.from({ length: 6 }, (_, n): [BufferGeometry, Matrix4] => [goods(id), spot(x + at.x + ((n % 4) - 1.5) * 0.175, BOARDS[at.row], z + 0.14 - Math.floor(n / 4) * 0.27, ((n * 7 + i * 5) % 9 - 4) * 0.055)]) })), this.material)
    this.root.add(this.stock)
    for (const w of this.wares) w.key = '-'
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
    this.caps.root.visible = seasonOf(s) === 'winter'
    this.wares.forEach((w, i) => {
      const b = s.world!.rival.stalls[i], key = b ? `${b.item}${b.left}` : ''
      if (key === w.key) return
      w.key = key
      if (w.goods) { unheap(w.goods); w.goods = null }
      w.slate.draw(`${b?.item} ${b?.price} ${!!b?.left}`, (g, wide, high) => chalked(g, wide, high, b?.left ? [byId(b.item).name, String(b.price)] : b ? ['Sold out'] : []))
      if (!b?.left) return
      const [x, z] = STALL_SPOTS[i]
      this.root.add((w.goods = heap(Array.from({ length: b.left }, (_, n): [BufferGeometry, Matrix4] => [goods(b.item), spot(x - 0.8 + (n % 6) * 0.32, TOP, z - 0.2 + Math.floor(n / 6) * 0.32, Math.PI + (((n * 7) % 9) - 4) * 0.07)]), this.material)))
    })
  }

  private paint(s: GameState, open: boolean, mine: boolean): void {
    const r = s.world!.rival, named = mine || dayOf(s.tick) >= r.opens - 2
    this.sign.draw(`${named}${mine}`, (g, w, h) => {
      g.fillStyle = '#17231f'; g.fillRect(0, 0, w, h)
      g.strokeStyle = '#a58344'; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, h - 18)
      g.fillStyle = '#d9b765'; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.font = `700 ${h * (mine ? 0.5 : 0.62)}px ${TITLE}`
      g.fillText(named ? RIVAL.name : 'To let', w / 2, mine ? h * 0.34 : h * 0.5)
      if (mine) { g.font = `italic ${h * 0.23}px ${BODY}`; g.fillText('under new management', w / 2, h * 0.7) }
    })
    const sale = open ? rivalSale(s) : null, key = open ? `${dayOf(s.tick)}${sale?.kind}` : ''
    this.prices.draw(`${key}.`, (g, w, h) => {
      chalked(g, w, h, [])
      if (!open) return
      g.fillStyle = '#e6e0cf'; g.textBaseline = 'middle'; g.textAlign = 'center'
      g.font = `700 ${h * 0.1}px ${TITLE}`; g.fillText('Today', w / 2, h * 0.09)
      // One thing of each kind; E reads them all.
      ;['bread', 'iron', 'healing', 'iron_sword', 'buckler', 'silver_ring'].forEach((id, i) => {
        const y = h * (0.21 + i * 0.105), cut = sale?.kind === byId(id).category
        g.fillStyle = cut ? '#f0c04f' : '#cfcabb'; g.font = `${h * 0.074}px ${BODY}`
        g.textAlign = 'left'; g.fillText(byId(id).name, w * 0.08, y)
        g.textAlign = 'right'; g.fillText(String(r.tags[id]), w * 0.92, y)
      })
      if (sale) { g.fillStyle = '#f0c04f'; g.textAlign = 'center'; g.font = `700 ${h * 0.082}px ${BODY}`; g.fillText(`${sale.kind} ${Math.round(RIVAL.sale * 100)}% off`, w / 2, h * 0.91) }
    })
  }

  /** Another game is about to be shown. */
  reset(): void {
    for (const k of [...this.keepers, ...(this.host ? [this.host] : [])]) { this.hush(k); k.person.dispose() }
    for (const g of this.guests) g.person.dispose()
    this.keepers = []; this.guests = []; this.host = null; this.hosted = ''; this.out = false
  }
}
