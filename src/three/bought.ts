import { AdditiveBlending, type BufferGeometry, CanvasTexture, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Sprite, SpriteMaterial, SRGBColorSpace } from 'three'
import { COUNTER, EAST, FRONT, PLINTHS, RACK, REST_SPOTS } from '../sim/layout'
import type { GameState } from '../sim/types'
import { goods } from './items'
import { TITLE } from './lettering'
import { bed, burning, cot, joined, lantern, lowRack, mesh, moved, own, rack, spot } from './models'
import { Person } from './people'
import { glow } from './textures'

/** Inner faces of the walls. */
const IN = { east: EAST - 0.15, west: -5.85, back: -3.85 }
const mid = (a: number, b: number) => (a + b) / 2
const at = (g: BufferGeometry, x: number, y: number, z: number, turn = 0) => moved(g, spot(x, y, z, turn))
/** Modelled in tools/gfx/furniture_bought.py. The loft, the feast, the vault and the chute are made where they stand. */
const thing = (node: string) => own(node, 'furniture_bought')
const LOFT = 2.235

/** Low stones for golems to stand on, with a rune along the edge. People walk over them, so they stay this flat. */
export const PLINTH_HIGH = 0.08
const PLINTH_IDS = ['golems', 'plinth2', 'plinth3']
/** How high the floor is there, so that golems stand on their stones and step down from them. */
export function plinthAt(owned: readonly string[], x: number, z: number): number {
  const i = PLINTHS.findIndex(([px, pz], n) => owned.includes(PLINTH_IDS[n]) && Math.abs(x - px) < 0.62 && Math.abs(z - pz) < 0.45)
  return i < 0 ? 0 : PLINTH_HIGH * Math.min(1, (0.62 - Math.abs(x - PLINTHS[i][0])) / 0.2, (0.45 - Math.abs(z - PLINTHS[i][1])) / 0.12)
}
/** Where the glass cases hang, the way they face and how wide they are. */
const CASES = [{ x: 1.2, z: IN.back, turn: 0, w: 1 }, { x: 5.05, z: IN.back, turn: 0, w: 1.1 }, { x: IN.east, z: -1.75, turn: -Math.PI / 2, w: 1.5 }]
const FINE = [['dragon_scale', 'silver_ring', 'music_box'], ['carved_idol', 'crown_shard', 'spyglass'], ['jade_mask', 'crown_shard', 'music_box', 'dragon_scale']]
/** Where the middle of the hanging sign is. Its arm comes out of the wall behind it, and a lantern hangs at each side. */
const HANGING = { x: -3.75, y: 2.5, z: FRONT + 0.86 }
const HUNG = [-0.6, 0.6].map((d): [number, number, number] => [HANGING.x, HANGING.y + 0.12, HANGING.z + d])
/** A coach behind the west fence, and the post that tells where it goes. */
const COACH = { x: -11.4, z: 9.5 }
const LAMP: [number, number, number] = [COACH.x + 0.78, 1.78, COACH.z + 1.12]
/** A soapbox behind the low wall, clear of where people walk on either side of it. */
export const CRIER: [number, number] = [-5.2, FRONT + 4.95]

/** Everything bought that can be seen, joined into one shape for each side of the front door. `beds` is how many goblins sleep here. */
export function props(owned: readonly string[], beds: number): { inside: BufferGeometry; outside: BufferGeometry | null } {
  const has = (id: string) => owned.includes(id), inside: BufferGeometry[] = [], outside: BufferGeometry[] = []
  inside.push(at(has('rack') ? rack() : lowRack(), mid(RACK.x0, RACK.x1), 0, mid(RACK.z0, RACK.z1)))
  const cots = has('bunks')
  REST_SPOTS.slice(0, Math.min(5, beds)).forEach(([x]) => inside.push(at(cots ? cot() : bed(), x, 0, -4.5, Math.PI / 2)))
  if (has('loft')) {
    inside.push(moved(thing('loft'), spot(0, 0, 0)))
    for (const x of cots && has('hall') ? [-5.3, -1.8] : [-4.8, -2.6]) inside.push(at(cots ? cot() : bed(), x, LOFT, -4.5))
  }
  for (const id of ['vault', 'chute']) if (has(id)) inside.push(moved(thing(id), spot(0, 0, 0)))
  if (has('hall')) inside.push(moved(thing('feast'), spot(0, 0, 0)))
  if (has('abacus')) inside.push(at(thing('abacus'), mid(COUNTER.x0, COUNTER.x1) + 0.02, 1.045, mid(COUNTER.z0, COUNTER.z1) + 1.42))
  if (has('overseer')) inside.push(at(thing('bell'), IN.west, 0, 0.6))
  if (has('cases')) CASES.forEach(({ x, z, turn, w }, i) => {
    inside.push(at(thing(`cabinet${i}`), x, 0, z, turn))
    const all = FINE[i], place = spot(x, 0, z, turn)
    // The same goods on both boards, in another order.
    for (const [row, y] of [[0, 1.331], [1, 1.761]]) all.forEach((_, k) => { const g = moved(goods(all[(k + row) % all.length]), place.clone().multiply(spot(((k + 0.5) / all.length - 0.5) * (w - 0.1), y, 0.105, (k + row) % 2 ? 0.2 : -0.15, 1.15))); g.userData.shade = null; inside.push(g) })
  })
  PLINTHS.forEach(([x, z], i) => { if (has(PLINTH_IDS[i])) inside.push(at(thing('plinth'), x, 0, z)) })
  if (has('sign2')) { outside.push(at(thing('sign'), HANGING.x, HANGING.y, HANGING.z)); for (const p of HUNG) outside.push(at(lantern(), ...p)) }
  if (has('coach')) { outside.push(at(thing('coach'), COACH.x, 0, COACH.z), at(thing('signpost'), -9.3, 0, 8.1), at(lantern(), ...LAMP)) }
  if (has('crier')) outside.push(at(thing('soapbox'), CRIER[0], 0, CRIER[1]))
  return { inside: joined(inside), outside: outside.length ? joined(outside) : null }
}

/** The name over the door, in paint that has seen some weather, on boards that show through it. */
function overDoor(): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, w = (c.width = 1408), h = (c.height = 288), r = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v) }
  g.fillStyle = '#34191a'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 700; i++) { g.fillStyle = r(i, 1) < 0.6 ? `rgba(12,5,4,${0.05 + r(i, 2) * 0.16})` : `rgba(130,84,58,${0.03 + r(i, 2) * 0.09})`; g.fillRect(r(i, 3) * w - 60, r(i, 4) * h, 60 + r(i, 5) * 420, 1 + r(i, 6) * 2.4) }
  g.fillStyle = 'rgba(8,3,2,.75)'; for (const y of [h / 3, (h * 2) / 3]) g.fillRect(0, y - 1.5, w, 3)
  g.strokeStyle = '#9a7436'; g.lineWidth = 5; g.strokeRect(24, 24, w - 48, h - 48); g.lineWidth = 2; g.strokeRect(36, 36, w - 72, h - 72)
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 184px ${TITLE}`
  g.fillStyle = 'rgba(6,2,1,.8)'; g.fillText('Shop Ledger', w / 2 + 6, h * 0.53 + 7)
  const gold = g.createLinearGradient(0, h * 0.2, 0, h * 0.85); gold.addColorStop(0, '#e3bf72'); gold.addColorStop(0.5, '#c99b4a'); gold.addColorStop(1, '#94692c')
  g.fillStyle = gold; g.fillText('Shop Ledger', w / 2, h * 0.53)
  for (const x of [116, w - 116]) for (let k = 0; k < 8; k++) { g.save(); g.translate(x, h / 2); g.rotate((k * Math.PI) / 4); g.beginPath(); g.moveTo(-9, 0); g.lineTo(0, k % 2 ? -32 : -52); g.lineTo(9, 0); g.fill(); g.restore() }
  // Flakes that have come off, along the grain.
  for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(46,28,22,${0.35 + r(i, 7) * 0.5})`; g.beginPath(); g.ellipse(r(i, 8) * w, r(i, 9) ** 1.3 * h, 2 + r(i, 10) * 11, 0.8 + r(i, 11) * 1.8, 0, 0, Math.PI * 2); g.fill() }
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return map
}
function charter(): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, w = 300, h = 390
  c.width = w * 3; c.height = h * 3; g.scale(3, 3)
  g.fillStyle = '#d2bd8c'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 60; i++) { const x = ((i * 0.618) % 1) * w, y = ((i * 0.377) % 1) * h, s = 14 + ((i * 29) % 50), f = g.createRadialGradient(x, y, 0, x, y, s); f.addColorStop(0, i % 3 ? 'rgba(120,84,40,.1)' : 'rgba(255,240,205,.14)'); f.addColorStop(1, 'rgba(120,84,40,0)'); g.fillStyle = f; g.fillRect(x - s, y - s, s * 2, s * 2) }
  g.strokeStyle = '#8a5a24'; g.lineWidth = 3; g.strokeRect(14, 14, w - 28, h - 28)
  g.fillStyle = '#5a1d14'; g.textAlign = 'center'; g.font = `700 44px ${TITLE}`; g.fillText('Guild', w / 2, 66); g.fillText('Charter', w / 2, 108)
  g.fillStyle = '#5b4426'; g.strokeStyle = '#4a3420'; g.lineWidth = 1.1
  // Handwriting too small to read.
  for (let i = 0; i < 9; i++) { g.beginPath(); for (let x = 38, k = 0; x < w - 40 - (i === 8 ? 110 : 0); x += 1.6, k++) { const gap = Math.sin(k * 0.21 + i * 2.7) > 0.86, y = 142 + i * 17 + Math.sin(k * 1.9 + i) * 2.1 + Math.sin(k * 0.73 + i * 5) * 1.6 - (Math.sin(k * 0.37 + i * 3) > 0.9 ? 5 : 0); if (gap) g.moveTo(x, y); else g.lineTo(x, y) } g.stroke() }
  g.fillStyle = '#8f1f1c'; g.beginPath(); for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, r = 33 + Math.sin(i * 2.3) * 2.6; g.lineTo(w * 0.72 + Math.cos(a) * r, 322 + Math.sin(a) * r) } g.fill()
  g.strokeStyle = '#5f1110'; g.lineWidth = 4; g.beginPath(); g.arc(w * 0.72, 322, 21, 0, Math.PI * 2); g.stroke()
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return map
}

/** Where the board over the door is, and its size is 2.2 by 0.45. */
const DOOR: [number, number, number] = [-2, 2.76, FRONT + 0.24]
/** What you have bought, where you can see it. It follows the list of upgrades and changes no rule. */
export class BoughtView {
  readonly root = new Group()
  private readonly still = new Group()
  private readonly door: Mesh<PlaneGeometry, MeshStandardMaterial>
  private readonly deed = new Group()
  private readonly lights = { sign2: new Group(), coach: new Group() }
  private person: Person | null = null
  private key = ''

  constructor(private readonly material: MeshStandardMaterial) {
    this.door = new Mesh(new PlaneGeometry(2.2, 0.45), new MeshStandardMaterial({ roughness: 0.8, emissive: '#ffffff', emissiveIntensity: 0.14 }))
    this.door.position.set(...DOOR)
    const map = charter(), sheet = new Mesh(new PlaneGeometry(0.69, 0.87), new MeshStandardMaterial({ map, roughness: 0.9, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.1 }))
    sheet.position.z = 0.02
    this.deed.add(mesh(thing('charter'), material), sheet)
    this.deed.position.set(IN.east - 0.012, 1.85, 2.65)
    this.deed.rotation.y = -Math.PI / 2
    // Painted light, like the fire across the street: a real lamp would cost every pixel on screen.
    const halo = new SpriteMaterial({ map: glow(), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 })
    for (const [g, spots] of [[this.lights.sign2, HUNG], [this.lights.coach, [LAMP]]] as const) for (const [x, y, z] of spots) {
      const f = burning(0.11), h = new Sprite(halo)
      f.position.set(x, y - 0.065, z); h.position.set(x, y, z); h.scale.setScalar(1.1)
      g.add(f, h)
    }
    this.root.add(this.still, this.door, this.deed, this.lights.sign2, this.lights.coach)
  }

  /** Goods in the cases are built more roughly on low graphics. */
  restock(): void { this.key = '' }

  show(owned: readonly string[], beds: number): void {
    const key = `${beds} ${owned.join()}`
    if (key === this.key) return
    this.key = key
    const { inside, outside } = props(owned, beds), painted = owned.includes('sign1')
    for (const o of this.still.children) if (o instanceof Mesh) { o.geometry.dispose(); (o.geometry.userData.glass as BufferGeometry | undefined)?.dispose(); (o.geometry.userData.shade as BufferGeometry | undefined)?.dispose() }
    this.still.clear()
    this.still.add(mesh(inside, this.material))
    if (outside) this.still.add(mesh(outside, this.material))
    const over = mesh(thing(painted ? 'over_door_painted' : 'over_door_bare'), this.material)
    over.position.set(...DOOR)
    this.root.remove(...this.root.children.filter(c => c.name === 'over'))
    over.name = 'over'
    this.root.add(over)
    const has = (id: string) => owned.includes(id)
    this.deed.visible = has('charter'); this.lights.sign2.visible = has('sign2'); this.lights.coach.visible = has('coach'); this.door.visible = painted
    if (painted && !this.door.material.map) { this.door.material.map = this.door.material.emissiveMap = overDoor(); this.door.material.needsUpdate = true }
  }

  /** The crier stands outside, and is only drawn while you are out there and not close enough to fill the picture. */
  update(s: GameState, dt: number, [x, z]: readonly [number, number], eye: { x: number; z: number }): void {
    const here = s.upgrades.includes('crier') && z > FRONT && x < 14
    if (here && !this.person) {
      const p = (this.person = new Person(77, 'customer', 'townsfolk', false)), hand = mesh(thing('handbell'), this.material)
      p.palm.add(hand)
      p.root.position.set(CRIER[0], 0.46, CRIER[1])
      p.root.rotation.y = Math.PI
      this.root.add(p.root)
    }
    if (!this.person) return
    this.person.root.visible = here && Math.hypot(eye.x - CRIER[0], eye.z - CRIER[1]) > 1.6
    if (this.person.root.visible) { this.person.turn(Math.max(-0.8, Math.min(0.8, (x - CRIER[0]) * 0.3)), -1, dt); this.person.animate(dt, 0, { inspect: true, speaking: Math.sin(performance.now() / 2600) > 0 }) }
  }
}
