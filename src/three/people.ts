import { type Bone, type BufferGeometry, Euler, Group, Matrix4, Mesh, Quaternion, type SkinnedMesh, Sprite, Vector3 } from 'three'
import type { ClassId } from '../sim/classes'
import type { Body } from '../sim/helpers'
import { type Kind, type Look, lookOfKind } from './looks'
import { build, model, surfaces } from './models'
import { cloth as material, mane, plainly } from './flesh'
import { shadow, type Worn } from './wardrobe'
import { clamp01, level, lerp, ramp, reach, Rig } from './rig'

const solid = surfaces(0.08), hammers = new Map<BufferGeometry, BufferGeometry>()
/** The hammer smiths wear at the belt, turned to lie in a hand: the shaft along +z. Shared by everyone. */
function hammer(): BufferGeometry {
  const worn = model('people-wear', 'm0/hammer')
  let g = hammers.get(worn)
  if (!g) hammers.set(worn, (g = worn.clone().translate(0.189, -0.822, -0.007).rotateX(Math.PI / 2)))
  return g
}

/** What someone does while standing: search a shelf, talk with their hands, grow tired of waiting, or leave in a mood. */
export type Pose = '' | 'browse' | 'talk' | 'wait' | 'cross' | 'glad' | 'serve'
export interface Act {
  pose?: Pose
  /** Half the width of what they carry, or nothing. */
  carry?: number
  /** Where they put it down in front of them: how far away and how high. */
  put?: [far: number, high: number] | null
  work?: 'hammer' | 'stir' | 'lute' | ''
  limp?: boolean
  /** Something in the world worth looking at. */
  look?: Vector3 | null
  /** A spot in the world a hand goes to, and how far along it is, from 0 to 1. */
  reach?: Vector3 | null
  far?: number
  /** Holding something up to have a look at it. */
  inspect?: boolean
  speaking?: boolean
}
/** Where a hand is going: from the shoulder, outward, up and forward, for an arm of half a metre. Then its turn (1 is palm up), bend, how closed it is, and how far the elbow sticks out. */
type Hand = [out: number, up: number, fore: number, roll: number, bend: number, curl: number, elbow: number]
const HANG: Hand = [0.045, -0.505, 0.035, 0, 0.05, 0.35, 0.3]
const TALK: ((t: number) => [right: Hand, left: Hand | null])[] = [
  // An open palm, making the point.
  t => [[0.03, -0.2 + Math.sin(t * 5) * 0.03, 0.34, 0.8, -0.15, 0.1, 0.4], null],
  // Counting it out on the other hand.
  t => [[-0.12, -0.14 + Math.abs(Math.sin(t * 5.5)) * 0.045, 0.27, -0.35, 0.3, 0.55, 0.9], [-0.1, -0.21, 0.29, 0.95, 0, 0.12, 0.5]],
  // Both hands out: what can you do.
  t => [[0.16, -0.23 + Math.sin(t * 3) * 0.015, 0.24, 0.95, -0.25, 0.05, 0.3], [0.16, -0.23 + Math.sin(t * 3) * 0.015, 0.24, 0.95, -0.25, 0.05, 0.3]],
  // A hand on the chin, thinking it over.
  () => [[-0.145, 0.03, 0.17, 0.4, 0.35, 0.9, 0.35], [-0.2, -0.27, 0.17, -0.3, 0.1, 0.4, 0.5]],
  // Chopping the price in half.
  t => [[-0.02, -0.13 + Math.max(0, Math.sin(t * 6)) * 0.1, 0.32, 0, 0, 0.05, 0.4], null],
  // A hand on the heart.
  () => [[-0.12, -0.13, 0.14, -0.2, 0.35, 0.15, 0.8], null],
]
const E = new Euler(), Q = new Quaternion(), M = new Matrix4(), N = new Matrix4(), ONE = new Vector3(1, 1, 1), P = new Vector3(), R = new Vector3(), POLE = new Vector3()

/** A figure facing +z, about 1.75 metres tall. */
export class Person {
  readonly root = new Group()
  /** What they carry in both arms, and what they hold up in one hand. */
  readonly load = new Group()
  readonly palm = new Group()
  /** How tall they stand, for what floats above them. */
  readonly height: number
  private readonly body = new Group()
  private readonly rig: Rig
  private readonly made: Look
  private skins: SkinnedMesh[] = []
  private low = false
  private readonly tool: Mesh
  private readonly arm: number
  private readonly leg: number
  private readonly stone: boolean
  private readonly hands: [left: Hand, right: Hand] = [[...HANG], [...HANG]]
  /** How far each hand follows a spot in the world rather than the chest. */
  private readonly fixed = [0, 0]
  /** Slowly changing measures, so that nobody snaps from one pose to the next. */
  private readonly now = { go: 0, speed: 0, turn: 0, lean: 0, stoop: 0, twist: 0, yaw: 0, pitch: 0, roll: 0, smile: 0, brow: 0, frown: 0, jaw: 0, put: 0, limp: 0, tap: 0 }
  /** Skirt, long hair and cloak hang from the body and follow it a little late: how far each has swung to the back, to the side and around, and how fast. */
  private readonly loose = { skirt: [0, 0, 0, 0, 0, 0], locks: [0, 0, 0, 0, 0, 0], cape: [0, 0, 0, 0, 0, 0] }
  /** Where a hand hangs, clear of the clothes. */
  private readonly hang: Hand = [...HANG]
  private stride = 0
  private clock: number
  private facing = 0
  private blink = 1
  private readonly seed: number

  constructor(look: number, kind: Kind = 'customer', trade: ClassId = 'townsfolk', soft = false, body: Body = 'porter') {
    this.seed = (look * 0.618) % 1 * 40
    this.clock = this.seed
    this.stride = this.seed % 1
    this.made = lookOfKind(look, kind, trade, soft, body)
    const f = this.made.frame
    this.stone = kind === 'golem'
    this.height = kind === 'goblin' ? 1.5 : kind === 'golem' ? (body === 'guardian' ? 2.6 : 2.35) : trade === 'mage' ? 2.4 : 2.15
    this.arm = (f.upper + f.fore) / 0.52
    if (this.made.dress) { this.hang[0] = this.made.long ? 0.125 : 0.1; this.hang[1] = -0.488; for (const h of this.hands) { h[0] = this.hang[0]; h[1] = this.hang[1] } }
    this.leg = (f.thigh + f.shin) / 0.81
    this.rig = new Rig(f)
    this.body.scale.setScalar(this.made.scale)
    this.body.add(this.rig.root, this.load, this.palm)
    this.dress()
    this.root.add(this.body)
    this.tool = new Mesh(hammer(), solid)
    this.tool.position.y = -0.085
    this.tool.scale.setScalar(this.stone ? (body === 'smith' ? 2.6 : 1.8) : this.arm)
    this.tool.visible = false
    this.rig.bone.handR.add(this.tool)
    this.animate(0.5, 0)
  }

  /** Puts on everything they wear. Shapes are shared, so this is quick, and is done again when graphics change. */
  private dress(): void {
    const { made } = this
    for (const m of this.skins) m.removeFromParent()
    this.low = plainly()
    this.skins = made.parts.length ? [this.rig.wear(build(made.parts), material)] : (made.dress?.(this.low) ?? made.skins ?? []).map(x => this.rig.wear(x.geometry, x.material))
    if (made.dress) {
      // Hair is cut out of flat cards, whose shadow would be solid. The rest leaves its shadow to a lighter shape.
      for (const m of this.skins) m.castShadow = this.low && m.material !== mane
      if (!this.low) { const x = shadow(made.dress(true) as Worn[]), m = this.rig.wear(x.geometry, x.material); m.receiveShadow = false; this.skins.push(m) }
    }
    this.body.add(...this.skins)
    if (made.dyes) this.rig.dye(made.dyes)
  }

  /** speed in metres per second of real time. */
  animate(dt: number, speed: number, act: Act = {}): void {
    this.clock += dt
    if (this.made.dress && this.low !== plainly()) this.dress()
    const { now, clock, made, rig: { bone: b }, arm, leg } = this, f = made.frame, s = made.scale, k = (rate: number) => 1 - Math.exp(-dt * rate), t = clock + this.seed
    // Turning on the spot takes small steps too.
    let turned = this.root.rotation.y - this.facing
    turned = Math.atan2(Math.sin(turned), Math.cos(turned))
    this.facing = this.root.rotation.y
    now.turn += ((dt > 0 ? Math.max(-6, Math.min(6, turned / dt)) : 0) - now.turn) * k(9)
    const moving = Math.max(speed / s, speed < 0.1 ? Math.min(0.5, Math.abs(now.turn) * 0.2) : 0)
    now.go += (clamp01(moving / 0.45) - now.go) * k(11)
    now.speed += (moving - now.speed) * k(10)
    now.limp += (Number(!!act.limp) - now.limp) * k(5)
    this.pose(act, k, t)

    // Legs. A foot on the ground moves back exactly as fast as the body moves forward, so it never slides.
    const v = now.speed / leg, cycle = Math.min(3.1, v < 1.2 ? 0.25 + v * 0.81 : 0.72 + 0.42 * v) * leg * (made.long ? 0.66 : 1), duty = lerp(0.62, 0.38, ramp(1.7, 4.6, v)), run = ramp(1.9, 4.4, v), go = now.go
    this.stride = (this.stride + dt * Math.min(now.speed / Math.max(cycle, 0.05), this.leg < 0.7 ? 3.4 : made.long ? 3 : 2.4)) % 1
    const at = this.stride, wave = Math.PI * 2, low = lerp(0, duty / 2, run), drop = (0.014 + 0.007 * Math.min(v, 5)) * go + 0.006
    const shift = Math.sin(t * 0.31) + 0.5 * Math.sin(t * 0.83), stand = (1 - go) * (this.stone ? 0.3 : 1), ease = Math.max(-1, Math.min(1, shift * 1.4)) * stand
    const over = Math.sin(wave * (at + 0.08)) * go
    b.hips.position.set((ease * 0.024 + over * 0.02 * (1 - run * 0.6)) * leg, f.hipY - (drop + (0.018 + 0.012 * run) * go * Math.cos(wave * 2 * (at - low)) + now.stoop * 0.24 + Math.abs(ease) * 0.004) * leg - now.limp * go * 0.05 * Math.max(0, Math.sin(wave * at)), -now.stoop * 0.09)
    b.hips.rotation.set(0.05 * run * go + now.stoop * 0.32, Math.cos(wave * at) * 0.11 * go, -(ease * 0.045 + over * 0.035) - now.limp * 0.06)
    M.compose(b.hips.position, b.hips.quaternion, ONE).invert()
    for (const [n, side] of [[0, 'L'], [1, 'R']] as const) {
      const i = n ? -1 : 1, p = (at + n * 0.5) % 1, step = cycle * duty * (n === 0 ? 1 - now.limp * 0.3 : 1)
      let z: number, up: number, tip: number
      if (p < duty) {
        const u = p / duty
        z = step * (0.5 - u)
        tip = -0.3 * (1 - run * 0.6) * ramp(0.16, 0, u) + 0.72 * ramp(0.62, 1, u)
        up = Math.max(0, tip) * 0.13 * leg
      } else {
        const u = (p - duty) / (1 - duty)
        z = step * (-0.5 + lerp(u, ramp(0, 1, u), 0.7))
        tip = lerp(0.72, -0.3 * (1 - run * 0.6), ramp(0.05, 0.8, u))
        up = (0.094 * (1 - u) ** 2 + Math.sin(Math.PI * u) * (0.045 + 0.055 * Math.min(v, 3.4) * (0.4 + run * 0.6)) * (act.carry === undefined ? 1 : 0.55)) * leg
      }
      const tap = n ? now.tap * Math.max(0, Math.sin(clock * 9)) * 0.3 * (1 - go) : 0
      P.set(i * lerp(f.hipX * (this.stone ? 1 : 1.12), f.hipX * lerp(0.75, 0.45, run), this.stone ? 0 : go), f.ankle + up * go, lerp((n ? 0.02 : -0.02) * leg, z, go))
      E.set(tip * go - tap, i * lerp(0.2, 0.06, go), 0)
      P.applyMatrix4(M)
      POLE.set(i * lerp(0.16, 0.04, go), 0, 1)
      reach(b[`thigh${side}`], b[`shin${side}`], f.thigh, f.shin, P.x, P.y, P.z, POLE, 1)
      level(b[`foot${side}`], Q.setFromEuler(E), b.hips, b[`thigh${side}`], b[`shin${side}`])
    }

    // The back: shoulders turn against the hips, and lean into the way ahead.
    const breath = Math.sin(clock * 1.7), sway = Math.cos(wave * at) * go, fast = Math.min(v, 5)
    const lean = now.lean + (0.02 + 0.035 * fast) * go
    b.spine.rotation.set(lean * 0.5 + now.stoop * 0.35, -sway * 0.08 + now.twist * 0.4, ease * 0.04 + over * 0.02 + now.limp * 0.05)
    b.chest.rotation.set(lean * 0.5 + now.stoop * 0.35 + breath * 0.012 * (this.stone ? 0.3 : 1), -sway * (0.13 + 0.05 * run) + now.twist * 0.6, ease * 0.045 + over * 0.015 + now.limp * 0.04)
    const tilt = b.hips.rotation.x, back = tilt + b.spine.rotation.x + b.chest.rotation.x, beat = Math.sin(wave * 2 * at) * go
    this.follow('cape', b.cape, dt, 0.02 + Math.min(0.75, fast * 0.12) * go + beat * 0.03 + Math.sin(clock * 1.1) * 0.01 - Math.max(0, back) * 0.55, Math.sin(wave * at) * 0.04 * go, -now.turn * 0.05, 7)
    // A skirt hangs straight whatever the hips do, trails behind, and swings on when its wearer stops.
    this.follow('skirt', b.skirt, dt, -tilt * 0.8 + Math.min(0.3, fast * 0.045) * go + beat * 0.02, -b.hips.rotation.z * 0.8 + Math.sin(wave * at) * 0.045 * go, -now.turn * 0.045 - b.hips.rotation.y * 0.5, 9)
    // From the body to the chest, for hands that must stay where they are put.
    M.compose(b.hips.position, b.hips.quaternion, ONE)
    for (const n of [b.spine, b.chest]) M.multiply(N.compose(n.position, n.quaternion, ONE))
    N.copy(M).invert()
    for (const [n, side] of [[0, 'L'], [1, 'R']] as const) {
      const i = n ? -1 : 1, h = this.hands[n], hold = this.fixed[n], swing = -i * sway * (1 - hold) * (1 - 0.8 * clamp01((h[1] + 0.45) * 5)), jog = run * go * (1 - hold)
      const up = lerp(h[1], -0.3, jog) + swing * swing * 0.03 + Math.max(0, swing) * 0.06 * (1 + jog), fore = lerp(h[2], 0.12, jog) + swing * (0.13 + 0.03 * fast) + 0.03 * go * (1 - hold)
      P.set(i * (f.shX + h[0] * arm - Math.max(0, swing) * 0.05), f.shY + up * arm, fore * arm)
      R.copy(P).applyMatrix4(N)
      P.y -= f.chestY
      P.lerp(R, hold)
      const high = clamp01((h[1] + 0.12) * 3)
      POLE.set(i * lerp(h[6], 0.7, high), lerp(-0.15, -1, high), lerp(-1, -0.25, high))
      reach(b[`upper${side}`], b[`fore${side}`], f.upper, f.fore, P.x, P.y, P.z, POLE, -1)
      b[`hand${side}`].rotation.set(0, i * h[3] * 1.5, -i * h[4])
      b[`fingers${side}`].rotation.z = -i * h[5] * (this.stone ? 0.5 : 1)
      if (n) { P.applyMatrix4(M); this.palm.position.set(P.x, P.y - 0.02 * arm, P.z + 0.075 * arm) }
    }

    // The head stays level while the back moves under it.
    const nod = lean + now.stoop * 0.9, yaw = now.yaw + Math.max(-0.5, Math.min(0.5, now.turn * 0.09)) + sway * 0.08 - now.twist
    b.neck.rotation.set((now.pitch - nod * 0.8) * 0.4, yaw * 0.4, now.roll * 0.4 - ease * 0.03)
    b.head.rotation.set((now.pitch - nod * 0.8) * 0.6 + Math.cos(wave * 2 * at) * 0.012 * go, yaw * 0.6, now.roll * 0.6 - ease * 0.02)
    this.follow('locks', b.locks, dt, -(b.neck.rotation.x + b.head.rotation.x) * 0.6 - Math.max(0, back) * 0.5 + Math.min(0.2, fast * 0.03) * go + beat * 0.03, -(b.neck.rotation.z + b.head.rotation.z) * 0.7 + Math.sin(wave * at) * 0.03 * go, -(b.neck.rotation.y + b.head.rotation.y) * 0.25, 11)
    this.express(dt, t)
  }
  /** What hangs loose goes where it should like a weight on a string: late, and a little too far. */
  private follow(name: 'skirt' | 'locks' | 'cape', bone: Bone, dt: number, x: number, z: number, y: number, quick: number): void {
    const s = this.loose[name], to = [x, z, y]
    for (let left = Math.min(dt, 0.25); left > 0; left -= 0.02) {
      const d = Math.min(left, 0.02)
      for (let i = 0; i < 3; i++) { s[i + 3] += ((to[i] - s[i]) * quick * quick - s[i + 3] * quick * 0.9) * d; s[i] += s[i + 3] * d }
    }
    bone.rotation.set(s[0], s[2], s[1])
  }

  /** Works out where the hands and eyes should be, and moves them part of the way there. */
  private pose(act: Act, k: (rate: number) => number, t: number): void {
    const { now, clock, made, arm, hands, fixed } = this, f = made.frame, s = made.scale, pose = act.pose ?? '', holding = act.carry !== undefined, w = act.carry ?? 0
    const { hang } = this, want: [Hand, Hand] = [[...hang], [...hang]], [left, right] = want, fix = [0, 0]
    let yaw = (Math.sin(clock * 0.37 + this.seed) * 0.24 + Math.sin(clock * 0.91) * 0.12) * (1 - now.go), pitch = Math.sin(clock * 0.53) * 0.04, roll = 0, lean = 0, twist = 0, stoop = 0, smile = 0.35, brow = 0, frown = 0, tap = 0, jaw = 0
    const set = (h: Hand, to: Hand) => { for (let i = 0; i < 7; i++) h[i] = to[i] }
    // Idle hands find something to do now and then.
    const idle = Math.floor((clock + this.seed) / 6.5), habit = (idle * 7 + Math.floor(this.seed)) % 6
    if (!this.stone && now.go < 0.3) {
      if (habit === 1) { set(right, [hang[0] + 0.03, -0.355, 0.03, -0.4, 0.5, 0.5, 1.4]) }
      if (habit === 2) { const out = Math.max(0.13, (made.front + 0.01) / arm); set(left, [-0.17, -0.42, out, 0.2, 0.2, 0.6, 0.5]); set(right, [-0.17, -0.415, out + 0.035, 0.2, 0.2, 0.6, 0.5]) }
      if (habit === 4) { set(left, [hang[0] + 0.03, -0.355, 0.03, -0.4, 0.5, 0.5, 1.4]); set(right, [hang[0] + 0.03, -0.355, 0.03, -0.4, 0.5, 0.5, 1.4]) }
    }
    if (act.look) {
      P.copy(act.look)
      this.root.worldToLocal(P)
      const to = Math.atan2(P.x, P.z), flat = Math.hypot(P.x, P.z)
      if (Math.abs(to) < 1.5) { yaw = Math.max(-1.1, Math.min(1.1, to)) + Math.sin(clock * 0.7) * 0.03; pitch = Math.max(-0.5, Math.min(0.6, Math.atan2(f.faceY * s - P.y, Math.max(flat, 0.2)))); twist = yaw * 0.12 }
    }
    if (pose === 'browse') {
      if (!act.look) { yaw = Math.sin(clock * 1.1 + this.seed) * 0.5; pitch = 0.1 + Math.sin(clock * 0.7 + this.seed) * 0.25 }
      if (Math.floor(clock / 3 + this.seed) % 2) { set(right, TALK[3](t)[0]); set(left, TALK[3](t)[1]!) }
    } else if (pose === 'talk' || pose === 'serve') {
      const beat = Math.floor(t / 2.3), pick = (beat * 5 + Math.floor(this.seed)) % TALK.length, [a, o] = TALK[pose === 'serve' && pick === 3 ? 0 : pick](t)
      // Between points they rest their hands.
      if (t % 2.3 < 1.75) { set(right, a); if (o) set(left, o) }
      pitch += Math.sin(clock * 2.6) * 0.05
      roll = Math.sin(clock * 0.9 + this.seed) * 0.08 + (pick === 2 ? 0.12 : 0)
      brow = pick === 2 || pick === 0 ? 0.7 : pick === 3 ? -0.4 : 0.1
      lean = pose === 'serve' ? 0.06 : 0.04
    } else if (pose === 'wait') {
      // Folded arms, a tapping foot and a hard look.
      set(left, [-0.22, -0.2, 0.235, 0, 0.9, 0.9, 0.9]); set(right, [-0.24, -0.235, 0.18, 0, 0.9, 0.9, 0.9])
      brow = -0.5; frown = 0.8; smile = -0.7; tap = 1; pitch += 0.05
    } else if (pose === 'cross') {
      yaw = Math.sin(clock * 7) * 0.3; pitch = 0.16; frown = 1; smile = -1; brow = -0.6
      set(right, [0.1, -0.24 + Math.sin(clock * 5) * 0.05, 0.27, 0.5, 0, 0.2, 0.5])
    } else if (pose === 'glad') {
      smile = 1; brow = 0.5; pitch -= 0.05; roll = Math.sin(clock * 3) * 0.06
      if (Math.floor(this.seed) % 2 && !holding) set(right, [0.13 + Math.sin(clock * 9) * 0.05, 0.17, 0.2, -0.9, 0, 0, 0.6])
    }
    if (act.work === 'hammer') {
      // Up slowly, down fast, and a look at the work.
      const u = (clock * 1.7) % 1, blow = u < 0.62 ? ramp(0, 0.62, u) : 1 - ramp(0.62, 0.78, u)
      set(right, [-0.02, lerp(-0.27, 0.12, blow), lerp(0.37, 0.24, blow), 0.1, lerp(0.05, -0.1, blow), 1.35, 0.6]); set(left, [-0.08, -0.31, 0.33, -0.7, 0, 0.8, 0.5])
      lean = 0.17 - blow * 0.1; pitch = 0.42; yaw = -0.08; brow = -0.25; twist = blow * -0.12
    } else if (act.work === 'stir') {
      const a = clock * 4.4
      set(right, [-0.08 + Math.cos(a) * 0.055, -0.2, 0.33 + Math.sin(a) * 0.055, -0.8, 0.15, 1.2, 0.7]); set(left, [0.0, -0.3, 0.3, -0.6, 0, 0.7, 0.5])
      lean = 0.09; pitch = 0.42; yaw = 0.05
    }
    else if (act.work === 'lute') {
      // One hand walks along the neck while the other strums.
      set(left, [0.13 + Math.sin(clock * 1.3) * 0.02, -0.1 + Math.sin(clock * 1.3) * 0.03, 0.27, 0.9, 0, 0.95, 0.7]); set(right, [-0.1, -0.31 + Math.sin(clock * 9) * 0.035, 0.25, -0.2, 0.25, 0.6, 1])
      pitch += 0.12 + Math.sin(clock * 2.4) * 0.05; roll = Math.sin(clock * 1.2) * 0.1; smile = 0.8; lean = Math.sin(clock * 1.2) * 0.02; tap = 1
    }
    this.tool.visible = act.work === 'hammer'
    if (act.inspect) { set(right, [-0.1, -0.13, 0.27, 0.7, 0, 0.65, 0.4]); pitch = 0.3; yaw = -0.12; roll = Math.sin(clock * 2.2) * 0.07; brow = 0.25 }
    // Things carried rest against the front, or go down on the counter.
    now.put += (Number(!!act.put && holding) - now.put) * k(7)
    const [far, high] = act.put ?? [0.6, 1.05], big = w > 0.15, restY = f.shY - (big ? 0.5 : 0.4) * arm, restZ = made.front + 0.02 + Math.max(w, 0.08)
    this.load.position.set(0, lerp(restY, high / s, now.put) + (this.rig.bone.hips.position.y - f.hipY) * (1 - now.put), lerp(restZ, far / s, now.put))
    this.load.scale.setScalar(1 / s)
    if (holding && now.put < 0.6) {
      want.forEach((h, n) => { set(h, [(w + made.palm - f.shX) / arm, (this.load.position.y + (big ? 0.1 : 0.03) - f.shY) / arm, (this.load.position.z - 0.02) / arm, big ? 0 : 0.35, 0, 0.35, 0.5]); fix[n] = 1 })
      lean -= 0.03
    }
    if (act.reach && act.far) {
      const i = P.copy(act.reach) && this.root.worldToLocal(P).divideScalar(s).x > 0 && !act.inspect ? 0 : 1, side = i ? -1 : 1, y = P.y
      stoop = act.far * clamp01((f.shY * 0.66 - y) / (f.shY * 0.36)) * 1.3
      // What is far or high takes a turn of the shoulder and a longer lean.
      const more = clamp01((Math.hypot(P.x * side - f.shX, y - f.shY, P.z) / arm - 0.5) * 4) * act.far
      lean += act.far * 0.14 + more * 0.16
      twist -= side * more * 0.38
      // An arm's length is as far as it goes.
      const h: Hand = [(P.x * side - f.shX) / arm, (y - f.shY) / arm, Math.min(0.5, P.z / arm), 0, 0, 0.2, 0.4]
      for (let n = 0; n < 7; n++) want[i][n] = lerp(want[i][n], h[n], act.far)
      fix[i] = act.far
      pitch = lerp(pitch, Math.atan2(f.faceY - y, 0.6) * 0.7, act.far); yaw = lerp(yaw, Math.atan2(P.x, 0.6) * 0.8, act.far)
    }
    if (act.speaking) jaw = Math.max(0, Math.sin(clock * 13) * Math.sin(clock * 7.3 + 1)) * 0.17 + 0.015
    const quick = k(act.work ? 26 : act.reach || holding ? 13 : 7.5)
    for (const n of [0, 1] as const) { for (let i = 0; i < 7; i++) hands[n][i] += (want[n][i] - hands[n][i]) * quick; fixed[n] += (fix[n] - fixed[n]) * quick }
    const to = { lean, twist, stoop, yaw, pitch, roll, smile, brow, frown, jaw, tap }
    for (const n of Object.keys(to) as (keyof typeof to)[]) now[n] += (to[n] - now[n]) * k(n === 'jaw' ? 30 : n === 'yaw' && pose === 'cross' ? 14 : 6)
  }

  /** Eyes, brows and mouth. */
  private express(dt: number, t: number): void {
    const { rig: { bone: b }, now, made: { frame: f } } = this, { face: q } = f, by = f.shY / 1.395
    this.blink -= dt
    if (this.blink < 0) this.blink = 1.6 + ((t * 7.7) % 1) * 3.6
    const shut = this.stone ? 0 : ramp(0.16, 0.08, this.blink) * ramp(0, 0.05, this.blink)
    b.lids.rotation.x = shut * 0.95 + now.frown * 0.16 - now.brow * 0.08
    // Real eyes turn; painted ones slide.
    const look = Math.floor(t * 0.9) * 12.9
    b.eyeL.rotation.set(Math.max(-0.25, Math.min(0.25, now.pitch * 0.3)), Math.max(-0.32, Math.min(0.32, now.yaw * 0.3 + Math.sin(look) * 0.07)), 0)
    b.eyeR.rotation.copy(b.eyeL.rotation)
    b.gaze.position.set(Math.max(-0.0035, Math.min(0.0035, now.yaw * 0.004 + Math.sin(Math.floor(t * 0.9) * 12.9) * 0.0016)), q.eyeY - f.headY - now.pitch * 0.003, q.eyeZ)
    for (const [side, i] of [['L', 1], ['R', -1]] as const) {
      b[`brow${side}`].position.y = q.browY - f.headY + (now.brow * 0.006 - now.frown * 0.003) * by
      b[`brow${side}`].rotation.z = i * (now.frown * 0.36 - now.brow * 0.08)
      b[`corner${side}`].position.set(i * (0.02 + now.smile * 0.0025), q.mouthY - f.headY + now.smile * 0.0062 * by, q.mouthZ - Math.max(0, now.smile) * 0.001)
    }
    b.jaw.rotation.x = now.jaw
  }

  turn(dx: number, dz: number, dt: number): void {
    if (!dx && !dz) return
    let d = Math.atan2(dx, dz) - this.root.rotation.y
    d = Math.atan2(Math.sin(d), Math.cos(d))
    this.root.rotation.y += d * Math.min(1, dt * 9)
  }
  dispose(): void {
    this.root.removeFromParent()
    this.skins[0]?.skeleton.dispose()
    // What was made for this one person goes; what everyone wears stays.
    if (this.made.parts.length) this.skins[0].geometry.dispose()
    this.root.traverse(o => { if (o instanceof Sprite) o.material.dispose() })
  }
}
