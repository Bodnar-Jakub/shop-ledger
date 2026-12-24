import type { ClassId } from '../sim/classes'
import { NEWCOMER } from '../sim/folk'
import { Group, Mesh, SphereGeometry, Sprite } from 'three'
import { ball, box, build, cone, oval, type Part, rock, surfaces, tube, turned } from './models'

const SKIN = ['#d9a67e', '#b97f57', '#7d5036', '#e2bb96', '#99664a', '#7ea06a']
const CLOTH = ['#54384a', '#3a4e5a', '#634630', '#435235', '#693d37', '#3c3c55', '#6d5f3a', '#4d4a53']
const HAIR = ['#2a1d17', '#5d3b20', '#a0733a', '#807c77', '#6b2a1c']
/** What the newcomers wear, and their hair. */
const NEW_CLOTH = ['#7a4a2e', '#2f5550', '#5c3f63', '#81683a', '#394a72', '#73323f', '#56613f', '#5b5148'], NEW_HAIR = ['#c9a25a', '#141012', '#8a4524', '#cfc8ba', '#46302a', '#96572f']
const LEATHER = '#3a291d', BOOT = '#241a13', EYE = '#e9e2d4', INK = '#17110d', GOLD = '#d9a441', STEEL = '#9aa4ab'
const material = surfaces(0.13)
const mesh = (parts: Part[]) => { const m = new Mesh(build(parts), material); m.castShadow = true; m.receiveShadow = true; return m }
/** The same piece on both sides. */
const pair = (make: (i: number) => Part[]): Part[] => [-1, 1].flatMap(make)
const dome = (r: number, down: number) => new SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, down)

/** Hair that follows the head closely. */
const mop = (down: number) => dome(1, down).scale(0.163, 0.193, 0.175)

/** A face looking towards +z, around the middle of the head. */
const face = (skin: string, hair: string, old = false): Part[] => [
  [oval(0.15, 0.178, 0.158, 18), skin, [0, 0, 0]], [oval(0.1, 0.07, 0.1), skin, [0, -0.115, 0.04]],
  [oval(0.023, 0.036, 0.032), skin, [0, -0.018, 0.158]], [box(0.058, 0.009, 0.01), '#6e3b32', [0, -0.088, 0.142]],
  ...pair(i => [
    [oval(0.03, 0.043, 0.02), skin, [i * 0.15, -0.005, 0]], [oval(0.024, 0.0165, 0.013), EYE, [i * 0.057, 0.028, 0.138]], [oval(0.0135, 0.015, 0.009), INK, [i * 0.055, 0.028, 0.1475]], [oval(0.03, 0.012, 0.016), skin, [i * 0.057, 0.046, 0.139]],
    [box(0.058, 0.013, 0.02), old ? '#a8a39c' : hair, [i * 0.058, 0.068, 0.142], [0, i * 0.3, i * -0.1]],
  ]),
]
const HAIRCUT: ((c: string) => Part[])[] = [
  c => [[mop(1.72), c, [0, 0.012, -0.012], [-0.62, 0, 0]], [oval(0.135, 0.115, 0.075), c, [0, -0.045, -0.105]], [oval(0.1, 0.035, 0.05), c, [0.035, 0.145, 0.085], [0.5, 0, -0.25]], ...pair(i => [[oval(0.022, 0.06, 0.04), c, [i * 0.142, 0.03, 0.035]]])],
  c => [[mop(1.8), c, [0, 0.012, -0.014], [-0.62, 0, 0]], [oval(0.15, 0.2, 0.08), c, [0, -0.1, -0.1]], ...pair(i => [[oval(0.035, 0.15, 0.06), c, [i * 0.143, -0.07, -0.02], [0, 0, i * 0.08]], [oval(0.075, 0.03, 0.05), c, [i * 0.06, 0.145, 0.085], [0.5, 0, i * -0.4]]])],
  c => [[mop(1.6), c, [0, 0.008, -0.012], [-0.6, 0, 0]], [oval(0.125, 0.09, 0.07), c, [0, -0.03, -0.1]], [oval(0.062, 0.055, 0.06), c, [0, 0.15, -0.12]]],
]
/** Styles only newcomers have: a braid over the shoulder, two buns, a tall crop, a bald crown. The last one goes under any hat. */
const NEW_HAIRCUT: ((c: string) => Part[])[] = [
  c => [[mop(1.72), c, [0, 0.012, -0.012], [-0.62, 0, 0]], [oval(0.13, 0.12, 0.075), c, [0, -0.05, -0.105]], [oval(0.11, 0.035, 0.05), c, [-0.03, 0.145, 0.085], [0.5, 0, 0.25]], ...[0, 1, 2, 3].map((i): Part => [ball(0.042 - i * 0.004, 8), c, [0.13 + i * 0.004, -0.13 - i * 0.062, -0.01 + i * 0.034]]), [tube(0.022, 0.022, 0.025, 8), '#9c3a2c', [0.146, -0.36, 0.11]]],
  c => [[mop(1.65), c, [0, 0.01, -0.012], [-0.6, 0, 0]], [oval(0.13, 0.1, 0.07), c, [0, -0.04, -0.1]], ...pair(i => [[ball(0.062, 10), c, [i * 0.13, 0.13, -0.07]], [oval(0.07, 0.03, 0.05), c, [i * 0.055, 0.145, 0.085], [0.5, 0, i * -0.35]]])],
  c => [[mop(1.45), c, [0, 0.02, -0.012], [-0.5, 0, 0]], [oval(0.062, 0.075, 0.13), c, [0, 0.185, 0.005], [-0.15, 0, 0]], [oval(0.055, 0.05, 0.06), c, [0, 0.19, 0.095], [0.3, 0, 0]]],
  c => [[oval(0.158, 0.085, 0.09), c, [0, -0.02, -0.085]], ...pair(i => [[oval(0.03, 0.07, 0.07), c, [i * 0.142, 0.0, -0.03]]])],
]
const BEARD = (c: string): Part[] => [[oval(0.112, 0.1, 0.078), c, [0, -0.13, 0.075]], [oval(0.06, 0.018, 0.02), c, [0, -0.066, 0.152]]]

const DRESS: Record<ClassId, string[]> = {
  townsfolk: CLOTH, fighter: ['#5a2f2a', '#3f4753', '#5b4a34'], ranger: ['#3c4f30', '#4a5230', '#4f4129'], mage: ['#3b3470', '#5a2f66', '#26506a'],
  artisan: ['#6b5a42', '#5a5f58', '#74543a'], noble: ['#7a1f3a', '#1f4d6b', '#5b2a70'], rogue: ['#26262e', '#2f2a26', '#2b3130'],
}
const cowl = (c: string): Part[] => [[turned([[0.18, -0.12], [0.2, 0.02], [0.17, 0.16], [0.09, 0.27], [0.02, 0.38], [0.001, 0.4]], 16), c, [0, 0.045, -0.075], [-0.52, 0, 0]], [oval(0.15, 0.16, 0.09), c, [0, -0.06, -0.1]]]
const mantle = (c: string): Part => [turned([[0.24, 1.31], [0.255, 1.35], [0.17, 1.44], [0.1, 1.48]], 16, 0.85), c, [0, 0, 0]]
/** What shows someone's trade at a glance: a shape against the lamplight first, small things after. */
const OUTFIT: Record<Exclude<ClassId, 'townsfolk'>, (look: number, cloth: string, hair: string, cuts: typeof HAIRCUT) => { torso: Part[]; head: Part[] }> = {
  fighter: (look, _, hair, cuts) => ({
    torso: [
      [turned([[0.205, 0.98], [0.225, 1.02], [0.252, 1.18], [0.24, 1.32], [0.17, 1.41]], 18, 0.82), STEEL, [0, 0, 0]],
      ...pair(i => [[oval(0.105, 0.075, 0.11), STEEL, [i * 0.25, 1.37, 0]]]),
      [box(0.05, 0.62, 0.02), '#c9d2d8', [-0.27, 0.62, -0.06], [0.35, 0, 0]], [box(0.05, 0.035, 0.18), GOLD, [-0.27, 0.92, -0.17], [0.35, 0, 0]], [tube(0.017, 0.017, 0.15, 8), LEATHER, [-0.27, 1.0, -0.2], [0.35, 0, 0]],
    ],
    head: look % 2 ? cuts[look % cuts.length](hair) : [[dome(0.187, 1.6), STEEL, [0, 0.025, -0.012]], [turned([[0.186, -0.01], [0.194, 0], [0.188, 0.035]], 18), '#6f787f', [0, 0.02, -0.012]], [oval(0.13, 0.12, 0.07), hair, [0, -0.05, -0.1]]],
  }),
  ranger: (_, cloth, hair) => ({
    torso: [
      mantle(cloth), [tube(0.055, 0.045, 0.46, 10), LEATHER, [0.1, 1.2, -0.24], [0, 0, -0.35]],
      ...[-0.025, 0.005, 0.035].map((x): Part => [box(0.012, 0.12, 0.03), '#d8cfb8', [0.19 + x, 1.46, -0.24], [0, 0, -0.35]]),
      // The bow lies across the back, as two bent halves.
      ...pair(i => [[tube(0.014, 0.018, 0.55, 7), '#7a5a34', [-0.12 - i * 0.06, 1.13 + i * 0.25, -0.3], [i * 0.18, 0, 0.25]]]),
    ],
    head: [...cowl(cloth), [oval(0.13, 0.05, 0.06), hair, [0, 0.12, 0.085], [0.5, 0, 0]]],
  }),
  mage: (look, cloth, hair) => ({
    torso: [
      [turned([[0.33, 0.14], [0.34, 0.17], [0.28, 0.5], [0.235, 0.88], [0.22, 0.9]], 18, 0.85), cloth, [0, 0, 0]], [turned([[0.336, 0.14], [0.35, 0.155], [0.335, 0.2]], 18, 0.85), GOLD, [0, 0, 0]],
      [ball(0.032, 8), '#8fd8e8', [0, 1.33, 0.185]], [box(0.13, 0.17, 0.05), '#6b2a2a', [0.25, 0.84, 0.02], [0, 0.2, 0]], [box(0.115, 0.15, 0.056), '#e2d6b4', [0.255, 0.84, 0.02], [0, 0.2, 0]],
    ],
    head: [...HAIRCUT[1 + look % 2](hair), [turned([[0.15, 0.075], [0.31, 0.06], [0.315, 0.072], [0.165, 0.1], [0.12, 0.27], [0.06, 0.45], [0.001, 0.6]], 18), cloth, [0, 0.025, -0.03], [-0.14, 0, 0]], [turned([[0.166, 0.1], [0.171, 0.115], [0.158, 0.15]], 18), GOLD, [0, 0.025, -0.03], [-0.14, 0, 0]]],
  }),
  artisan: (look, _, hair, cuts) => ({
    torso: [
      [box(0.32, 0.5, 0.02), '#4d3320', [0, 0.77, 0.205], [-0.13, 0, 0]], [box(0.26, 0.26, 0.02), '#4d3320', [0, 1.12, 0.187]], [box(0.2, 0.1, 0.022), '#61432b', [0, 0.74, 0.224], [-0.13, 0, 0]],
      ...pair(i => [[box(0.024, 0.34, 0.012), '#61432b', [i * 0.115, 1.33, 0.14], [-0.5, 0, i * 0.14]]]),
      [tube(0.014, 0.014, 0.28, 7), '#8a6a42', [0.25, 0.8, 0.04]], [box(0.05, 0.055, 0.13), '#7d858b', [0.25, 0.94, 0.04]],
    ],
    head: [...cuts[look % 3 < 2 ? look % 3 : cuts.length - 1](hair), [dome(0.2, 1.4), '#6e5231', [0, 0.035, -0.015], [-0.1, 0, 0]], [box(0.2, 0.014, 0.1), '#5a4227', [0, 0.075, 0.17], [0.15, 0, 0]]],
  }),
  noble: (look, cloth, hair, cuts) => ({
    torso: [
      [turned([[0.2, 1.33], [0.262, 1.36], [0.235, 1.43], [0.12, 1.47]], 18, 0.85), '#e6dcc8', [0, 0, 0]], [turned([[0.262, 0.6], [0.284, 0.61], [0.276, 0.67]], 18, 0.79), '#e6dcc8', [0, 0, 0]],
      ...pair(i => [[box(0.016, 0.24, 0.014), GOLD, [i * 0.055, 1.24, 0.196], [0, 0, i * -0.42]]]), [ball(0.036, 8), '#b8324a', [0, 1.12, 0.2]],
    ],
    head: [...cuts[look % 3 < 2 ? look % 3 : cuts.length - 1](hair), [turned([[0.13, 0.07], [0.235, 0.075], [0.24, 0.09], [0.2, 0.15], [0.15, 0.18], [0.001, 0.19]], 18), cloth, [0, 0.03, -0.02], [-0.1, 0, 0.12]], [oval(0.025, 0.16, 0.05), '#efe8d8', [0.17, 0.24, -0.07], [-0.6, 0, -0.3]], [ball(0.024, 7), GOLD, [0.16, 0.13, 0.08]]],
  }),
  rogue: (_, cloth) => ({
    torso: [
      mantle(cloth), [box(0.055, 0.52, 0.014), LEATHER, [0, 1.17, 0.19], [0, 0, 0.6]],
      ...pair(i => [[box(0.03, 0.2, 0.016), '#aab3b8', [i * 0.235, 0.8, 0.07], [0.2, 0, i * 0.12]], [box(0.075, 0.018, 0.03), GOLD, [i * 0.225, 0.905, 0.09]], [tube(0.012, 0.012, 0.08, 6), INK, [i * 0.222, 0.95, 0.1]]]),
    ],
    head: [...cowl(cloth), [oval(0.125, 0.075, 0.085), '#4a2226', [0, -0.092, 0.085]]],
  }),
}

interface Limb { root: Group; lower: Mesh }

/** What someone does while standing: search a shelf, talk with a hand, or grow tired of waiting. */
export type Pose = '' | 'browse' | 'talk' | 'wait' | 'cross' | 'glad'

/** A figure facing +z, about 1.75 metres tall. */
export class Person {
  readonly root = new Group()
  private readonly body = new Group()
  private readonly head = new Group()
  private readonly legs: Limb[] = []
  private readonly arms: Limb[] = []
  private stride = 0
  private pace = 0
  private hold = 0
  /** How far into each pose they are, so that nobody snaps from one to the next. */
  private readonly posed = { browse: 0, talk: 0, wait: 0, cross: 0, glad: 0 }
  private clock: number

  private readonly work: number
  /** How tall they stand, for what floats above them. */
  readonly height: number

  constructor(look: number, kind: 'customer' | 'keeper' | 'goblin' | 'golem' | 'hero' = 'customer', trade: ClassId = 'townsfolk') {
    this.work = look
    this.clock = look % 50
    this.height = kind === 'goblin' ? 1.4 : kind === 'golem' ? 2.35 : trade === 'mage' ? 2.4 : 2.15
    this.root.add(this.body)
    this.body.add(this.head)
    if (kind === 'goblin') this.goblin(look)
    else if (kind === 'golem') this.golem(look)
    else this.human(look, kind, trade)
  }

  private human(look: number, kind: 'customer' | 'keeper' | 'hero', trade: ClassId): void {
    const keeper = kind === 'keeper', hero = kind === 'hero', fresh = kind === 'customer' && look >= NEWCOMER, cuts = fresh ? NEW_HAIRCUT : HAIRCUT, at = (list: string[], n: number) => list[Math.floor(look / n) % list.length]
    const skin = keeper ? '#d19c74' : at(SKIN, 1), cloth = keeper ? '#6b2b27' : hero ? '#4a4640' : at(fresh && trade === 'townsfolk' ? NEW_CLOTH : DRESS[trade], 7), under = keeper ? '#cfc3a6' : at(fresh ? NEW_CLOTH : CLOTH, 53), hair = keeper ? '#43281a' : at(fresh ? NEW_HAIR : HAIR, 61), extra = Math.floor(look / 311) % 5
    const torso: Part[] = [
      // A coat with a skirt, drawn in by a belt.
      [turned([[0.001, 0.6], [0.262, 0.6], [0.268, 0.63], [0.232, 0.8], [0.196, 0.93], [0.212, 1.05], [0.236, 1.2], [0.228, 1.31], [0.17, 1.4], [0.085, 1.445], [0.001, 1.45]], 18, 0.78), cloth, [0, 0, 0]],
      [turned([[0.21, 0.885], [0.218, 0.9], [0.216, 0.95], [0.206, 0.96]], 18, 0.8), LEATHER, [0, 0, 0]], [box(0.07, 0.065, 0.025), GOLD, [0, 0.922, 0.17]],
      [tube(0.062, 0.075, 0.12, 12), skin, [0, 1.46, 0.005]], [turned([[0.115, 1.38], [0.128, 1.4], [0.1, 1.47], [0.082, 1.475]], 14, 0.9), under, [0, 0, 0.004]],
      ...[1.04, 1.13, 1.22, 1.31].map((y, i): Part => [ball(0.012, 6), GOLD, [0, y, [0.166, 0.176, 0.181, 0.172][i]]]),
    ]
    const head = face(skin, hair, hair === HAIR[3] || hair === NEW_HAIR[3])
    if (keeper) {
      torso.push([box(0.3, 0.5, 0.02), '#b8a988', [0, 0.77, 0.205], [-0.13, 0, 0]], [box(0.25, 0.24, 0.02), '#b8a988', [0, 1.13, 0.187]], [box(0.13, 0.09, 0.02), '#a39372', [0.03, 0.72, 0.226], [-0.13, 0, 0]], ...pair(i => [[box(0.022, 0.34, 0.012), '#a39372', [i * 0.115, 1.33, 0.14], [-0.5, 0, i * 0.14]]]))
      torso.push([box(0.34, 0.02, 0.015), '#a39372', [0, 1.0, -0.165]], [box(0.05, 0.18, 0.012), '#a39372', [0.03, 0.9, -0.178], [0.1, 0, 0.15]])
      head.push(...HAIRCUT[0](hair), ...BEARD(hair))
    } else if (hero) {
      const cape = ['#6d2626', '#28425f', '#385637'][look % 3]
      torso.push(
        [turned([[0.205, 0.98], [0.225, 1.02], [0.252, 1.18], [0.24, 1.32], [0.17, 1.41]], 18, 0.82), STEEL, [0, 0, 0]], [box(0.02, 0.3, 0.03), GOLD, [0, 1.18, 0.198]],
        [turned([[0.09, 1.44], [0.2, 1.38], [0.25, 1.1], [0.32, 0.5], [0.3, 0.5], [0.23, 1.1], [0.18, 1.36]], 14, 0.45), cape, [0, 0, -0.16]],
        ...pair(i => [[oval(0.105, 0.075, 0.11), STEEL, [i * 0.25, 1.37, 0]], [turned([[0.11, -0.02], [0.118, 0], [0.108, 0.012]], 12), GOLD, [i * 0.25, 1.35, 0], [0, 0, i * -0.35]], [turned([[0.1, 0.92], [0.14, 0.72], [0.12, 0.7]], 8, 0.6), STEEL, [i * 0.12, 0, 0.03]]]),
        [box(0.055, 0.9, 0.02), '#c9d2d8', [0.05, 1.12, -0.36], [0, 0, 0.6]], [box(0.24, 0.04, 0.04), GOLD, [-0.2, 1.49, -0.36], [0, 0, 0.6]], [tube(0.018, 0.018, 0.18, 8), LEATHER, [-0.26, 1.58, -0.36], [0, 0, 0.6]], [ball(0.03, 8), GOLD, [-0.32, 1.66, -0.36]])
      head.push([dome(0.187, 1.6), STEEL, [0, 0.025, -0.012]], [turned([[0.186, -0.01], [0.194, 0], [0.188, 0.035]], 18), GOLD, [0, 0.02, -0.012]], [box(0.026, 0.13, 0.018), STEEL, [0, 0.0, 0.18]], [box(0.028, 0.12, 0.3), cape, [0, 0.215, -0.03]], [box(0.028, 0.1, 0.12), cape, [0, 0.15, -0.19], [0.5, 0, 0]], [turned([[0.175, -0.13], [0.185, 0.02]], 18), STEEL, [0, 0, -0.03]])
      head.splice(1, 1)
    } else if (trade !== 'townsfolk') {
      const own = OUTFIT[trade](look, cloth, hair, cuts)
      torso.push(...own.torso)
      head.push(...own.head)
      if (trade !== 'rogue' && (extra === 3 || look % 7 === 0)) head.push(...BEARD(hair))
    } else {
      if (extra === 0) { head.push([turned([[0.18, -0.12], [0.2, 0.02], [0.17, 0.16], [0.09, 0.27], [0.02, 0.38], [0.001, 0.4]].map(([a, b]): [number, number] => [a, b]), 16), cloth, [0, 0.045, -0.075], [-0.52, 0, 0]], [oval(0.15, 0.16, 0.09), cloth, [0, -0.06, -0.1]], [oval(0.13, 0.05, 0.06), hair, [0, 0.12, 0.085], [0.5, 0, 0]]); torso.push([turned([[0.24, 1.31], [0.255, 1.35], [0.17, 1.44], [0.1, 1.48]], 16, 0.85), cloth, [0, 0, 0]]) }
      else if (extra === 1) head.push(...HAIRCUT[look % 3](hair), [turned([[0.15, 0.075], [0.3, 0.07], [0.305, 0.082], [0.16, 0.1], [0.145, 0.2], [0.09, 0.31], [0.03, 0.4], [0.001, 0.41]], 20), '#33251a', [0, 0.025, -0.02], [-0.1, 0, 0]], [turned([[0.158, 0.1], [0.162, 0.115], [0.153, 0.145]], 18), '#7a3b2a', [0, 0.025, -0.02], [-0.1, 0, 0]])
      else head.push(...cuts[Math.floor(look / 17) % cuts.length](hair))
      if (extra === 3 || look % 7 === 0) head.push(...BEARD(hair))
      if (extra === 4) torso.push([box(0.3, 0.34, 0.15), '#5e4629', [0, 1.14, -0.25]], [box(0.31, 0.12, 0.17), '#6e5231', [0, 1.27, -0.25]], [tube(0.06, 0.06, 0.36, 10), '#6b5f45', [0, 1.4, -0.25], [0, 0, 1.57]], ...pair(i => [[box(0.03, 0.36, 0.015), LEATHER, [i * 0.12, 1.21, 0.165]]]))
      if (look % 5 === 1) torso.push([oval(0.055, 0.07, 0.04), '#6e5231', [0.17, 0.85, 0.11]])
      if (look % 4 === 2) torso.push([turned([[0.245, 0.62], [0.266, 0.606], [0.272, 0.64], [0.262, 0.66]], 18, 0.79), GOLD === under ? cloth : under, [0, 0, 0]])
    }
    this.body.add(mesh(torso))
    this.head.position.set(0, 1.615, 0.012)
    this.head.add(mesh(head))
    const sleeve = hero ? STEEL : cloth
    this.limbs('legs', 0.095, 0.74, 0.34, () => [[[turned([[0.05, -0.36], [0.066, -0.34], [0.09, 0], [0.001, 0.02]], 10), '#372c25', [0, 0, 0]]], [[turned([[0.05, -0.27], [0.074, -0.24], [0.072, -0.03], [0.055, 0.02]], 10), BOOT, [0, 0, 0]], [turned([[0.074, -0.06], [0.086, -0.05], [0.082, -0.005], [0.07, 0]], 10), LEATHER, [0, 0, 0]], [oval(0.062, 0.05, 0.12), BOOT, [0, -0.33, 0.045]], [box(0.115, 0.03, 0.225), '#17100b', [0, -0.363, 0.043]]]])
    this.limbs('arms', 0.245, 1.355, 0.27, () => [
      [[turned([[0.05, -0.29], [0.06, -0.26], [0.08, -0.05], [0.065, 0.04], [0.001, 0.07]], 12), cloth, [0, 0, 0]]],
      [[turned([[0.052, -0.2], [0.056, -0.19], [0.058, -0.02], [0.03, 0.03]], 10), sleeve, [0, 0, 0]], [turned([[0.05, -0.215], [0.068, -0.21], [0.07, -0.165], [0.056, -0.155]], 10), hero ? GOLD : under, [0, 0, 0]], [oval(0.036, 0.055, 0.045), skin, [0, -0.25, 0.004]], [oval(0.014, 0.034, 0.016), skin, [0, -0.24, 0.045], [-0.4, 0, 0]]],
    ])
    if (!keeper) this.body.scale.setScalar(0.94 + (look % 17) / 140)
  }

  /** Two jointed limbs: `make` gives the upper and lower parts for each side. */
  private limbs(which: 'legs' | 'arms', across: number, up: number, long: number, make: (i: number) => [Part[], Part[]]): void {
    for (const i of [-1, 1]) {
      const root = new Group(), [upper, lower] = make(i).map(mesh)
      root.position.set(i * across, up, 0)
      lower.position.y = -long
      root.add(upper, lower)
      this[which].push({ root, lower })
      this.body.add(root)
    }
  }
  private goblin(look: number): void {
    const skin = ['#67883f', '#768f48', '#567a4c', '#7f8a42'][look % 4], dark = ['#4f6b30', '#5a7037', '#41603b', '#636c33'][look % 4], cloth = ['#5e432b', '#523547', '#37494f', '#673a34', '#5d5630'][Math.floor(look / 5) % 5], patch = ['#7a6a3f', '#54504a', '#6b4a2c'][Math.floor(look / 3) % 3]
    this.body.add(mesh([
      [turned([[0.001, 0.32], [0.225, 0.32], [0.23, 0.35], [0.2, 0.45], [0.205, 0.55], [0.18, 0.68], [0.12, 0.76], [0.001, 0.78]], 14, 0.88), cloth, [0, 0, 0]],
      [turned([[0.206, 0.43], [0.216, 0.44], [0.214, 0.485], [0.204, 0.49]], 14, 0.9), LEATHER, [0, 0, 0]], [box(0.055, 0.055, 0.02), GOLD, [0, 0.462, 0.19]], [box(0.1, 0.09, 0.012), patch, [0.09, 0.57, 0.165], [0, 0.4, 0.15]],
      [oval(0.05, 0.06, 0.035), patch, [-0.18, 0.41, 0.08]], [turned([[0.15, 0.68], [0.17, 0.7], [0.1, 0.79]], 12), patch, [0, 0, 0]],
    ]))
    this.head.position.set(0, 0.93, 0.02)
    this.head.add(mesh([
      [oval(0.192, 0.16, 0.168, 16), skin, [0, 0, 0]], [oval(0.12, 0.075, 0.1), skin, [0, -0.1, 0.06]], [cone(0.036, 0.2, 9), dark, [0, -0.022, 0.24], [1.85, 0, 0]], [ball(0.034, 8), skin, [0, -0.004, 0.165]],
      [box(0.13, 0.009, 0.012), '#2c1a16', [0, -0.092, 0.157]], ...pair((i): Part[] => [
        [cone(0.075, 0.33, 7), skin, [i * 0.29, 0.05, -0.02], [0, 0, i * -1.2]], [cone(0.045, 0.24, 6), '#8f6a55', [i * 0.27, 0.045, 0.018], [0, 0, i * -1.2]],
        [ball(0.042, 10), '#ffe07a', [i * 0.075, 0.035, 0.133]], [ball(0.018, 8), INK, [i * 0.073, 0.033, 0.165]], [box(0.085, 0.022, 0.03), dark, [i * 0.076, 0.079, 0.142], [0, i * 0.3, i * 0.24]], [cone(0.012, 0.035, 5), '#efe6cc', [i * 0.045, -0.077, 0.163]],
      ]),
      ...(look % 3 ? [[turned([[0.17, 0.08], [0.182, 0.09], [0.165, 0.15], [0.09, 0.26], [0.025, 0.36], [0.001, 0.37]], 12), cloth, [0, -0.005, -0.015], [-0.22, 0, 0.1]], [turned([[0.176, 0.082], [0.192, 0.09], [0.186, 0.12], [0.17, 0.125]], 12), patch, [0, -0.005, -0.015], [-0.22, 0, 0.1]]] as Part[] : [[cone(0.03, 0.14, 5), '#2a1d17', [0, 0.19, -0.02], [-0.3, 0, 0]], [cone(0.025, 0.11, 5), '#2a1d17', [0.03, 0.18, -0.05], [-0.5, 0, -0.4]]] as Part[]),
    ]))
    this.limbs('legs', 0.09, 0.38, 0.16, () => [[[tube(0.06, 0.045, 0.18, 9), '#4a3a2a', [0, -0.08, 0]]], [[tube(0.045, 0.036, 0.16, 9), skin, [0, -0.07, 0]], [oval(0.055, 0.04, 0.105), '#3d2b1d', [0, -0.185, 0.04]], [cone(0.025, 0.07, 6), '#3d2b1d', [0, -0.165, 0.15], [1, 0, 0]]]])
    this.limbs('arms', 0.195, 0.7, 0.17, () => [[[turned([[0.04, -0.18], [0.045, -0.17], [0.06, -0.02], [0.001, 0.045]], 10), cloth, [0, 0, 0]]], [[tube(0.034, 0.03, 0.17, 8), skin, [0, -0.07, 0]], [turned([[0.034, -0.14], [0.046, -0.13], [0.044, -0.1], [0.032, -0.09]], 9), LEATHER, [0, 0, 0]], [oval(0.034, 0.045, 0.036), skin, [0, -0.185, 0]], ...[-1, 0, 1].map((k): Part => [cone(0.011, 0.055, 5), dark, [k * 0.019, -0.235, 0.006], [3.14, 0, 0]])]])
  }
  private golem(look: number): void {
    const stone = ['#6d6962', '#62656d', '#726353'][look % 3], dark = '#474441', ember = '#ffb347', moss = '#4b5a33'
    this.body.add(mesh([
      [box(0.8, 0.68, 0.52), stone, [0, 1.3, 0]], [box(0.68, 0.2, 0.46), dark, [0, 0.99, 0]], [box(0.52, 0.26, 0.4), stone, [0, 0.82, 0]], [box(0.62, 0.16, 0.44), dark, [0, 1.65, -0.02]],
      ...pair(i => [[rock(0.2), dark, [i * 0.4, 1.6, -0.03], [0.4, i, 0]], [oval(0.13, 0.05, 0.12), moss, [i * 0.38, 1.755, -0.04]], [box(0.022, 0.3, 0.02), ember, [i * 0.17, 1.27, 0.255], [0, 0, i * 0.5]]]),
      [rock(0.115), ember, [0, 1.37, 0.23]], [tube(0.15, 0.15, 0.05, 8), '#7d858b', [0, 1.37, 0.255], [1.57, 0, 0]], [rock(0.095), ember, [0, 1.37, 0.27]],
      [tube(0.07, 0.09, 0.42, 9), '#7d858b', [0.22, 1.82, -0.25]], [tube(0.088, 0.088, 0.05, 9), '#7d858b', [0.22, 2, -0.25]], [oval(0.2, 0.05, 0.12), moss, [-0.14, 1.64, 0.13]], [box(0.5, 0.3, 0.12), dark, [0, 1.35, -0.29]],
    ]))
    this.head.position.set(0, 1.86, 0.05)
    this.head.add(mesh([
      [box(0.4, 0.3, 0.36), stone, [0, 0, 0]], [box(0.46, 0.1, 0.42), dark, [0, 0.13, 0]], [box(0.3, 0.1, 0.32), dark, [0, -0.15, 0.03]], [oval(0.17, 0.035, 0.14), moss, [0.05, 0.185, -0.03]],
      ...pair(i => [[box(0.09, 0.045, 0.03), ember, [i * 0.095, 0.035, 0.178]], [box(0.13, 0.04, 0.05), dark, [i * 0.095, 0.08, 0.185], [0, 0, i * 0.18]]]), [box(0.2, 0.02, 0.02), INK, [0, -0.085, 0.178]],
    ]))
    this.limbs('legs', 0.19, 0.7, 0.32, () => [[[box(0.26, 0.36, 0.3), stone, [0, -0.14, 0]]], [[box(0.24, 0.3, 0.27), dark, [0, -0.13, 0]], [box(0.32, 0.12, 0.42), stone, [0, -0.32, 0.04]]]])
    this.limbs('arms', 0.52, 1.56, 0.4, i => [[[box(0.22, 0.42, 0.25), stone, [0, -0.18, 0]]], [[rock(0.12), dark, [0, 0, 0]], [box(0.27, 0.32, 0.29), stone, [0, -0.2, 0]], [box(0.03, 0.18, 0.02), ember, [i * 0.05, -0.2, 0.147]], [box(0.29, 0.14, 0.31), dark, [0, -0.41, 0]]]])
  }

  /** speed in metres per second of real time. */
  animate(dt: number, speed: number, carrying: boolean, working = false, limp = false, pose: Pose = ''): void {
    this.clock += dt
    this.pace += (Math.min(1, speed / 2.2) - this.pace) * Math.min(1, dt * 10)
    this.hold += ((carrying ? 1 : 0) - this.hold) * Math.min(1, dt * 12)
    this.stride += dt * Math.min(speed, 8) * 3.1
    const { pace, hold, clock } = this, still = 1 - pace
    this.legs.forEach(({ root, lower }, i) => {
      const at = this.stride + (i ? 0 : Math.PI)
      root.rotation.x = -Math.sin(at) * 0.62 * pace
      // The knee folds as the foot swings forward, and only then.
      lower.rotation.x = (0.12 + Math.max(0, Math.cos(at)) * 0.95) * pace
    })
    this.arms.forEach(({ root, lower }, i) => {
      const swing = Math.sin(this.stride + (i ? Math.PI : 0)) * -0.6 * pace
      root.rotation.x = (swing + Math.sin(clock * 1.3 + i) * 0.03 * still) * (1 - hold) - 0.55 * hold
      root.rotation.z = (i ? 1 : -1) * (0.13 - 0.06 * hold)
      lower.rotation.x = (-0.22 - 0.45 * pace) * (1 - hold) - 0.95 * hold
    })
    if (working) { const hit = Math.sin(performance.now() * 0.011 + this.work); this.arms[1].root.rotation.x = -0.75 + hit * 0.5; this.arms[1].lower.rotation.x = -0.75 + hit * 0.35 }
    // A bad leg: one hip drops with every other step, and they lean on it standing still.
    this.body.rotation.z = limp ? 0.07 + Math.max(0, Math.sin(this.stride)) * 0.16 * pace : Math.sin(this.stride) * 0.022 * pace
    if (limp) this.legs[0].root.rotation.x *= 0.35
    this.body.rotation.x = 0.05 * pace
    // Standing still they breathe and look about.
    this.body.position.y = Math.abs(Math.cos(this.stride)) * 0.04 * pace + Math.sin(clock * 1.7) * 0.004 * still
    this.head.rotation.y = (Math.sin(clock * 0.37) * 0.3 + Math.sin(clock * 0.91 + this.work) * 0.16) * still
    this.head.rotation.x = Math.sin(clock * 0.53) * 0.05 + (working ? 0.25 : 0)
    this.head.rotation.z = 0
    this.act(dt, pose)
  }
  private act(dt: number, pose: Pose): void {
    const { posed: p, clock, head, arms, legs } = this, [left, right] = arms
    for (const k of Object.keys(p) as (keyof typeof p)[]) p[k] += ((k === pose ? 1 : 0) - p[k]) * Math.min(1, dt * 5)
    const mix = (o: { rotation: { x: number; y: number; z: number } }, axis: 'x' | 'y' | 'z', to: number, by: number) => { if (by > 0.01) o.rotation[axis] += (to - o.rotation[axis]) * by }
    // Eyes go along the boards, and now and then a hand reaches for something.
    mix(head, 'y', Math.sin(clock * 0.9 + this.work) * 0.5, p.browse)
    mix(head, 'x', 0.12 + Math.sin(clock * 0.6 + this.work) * 0.28, p.browse)
    const reach = p.browse * Math.max(0, Math.sin(clock * 0.8 + this.work)) ** 3
    mix(right.root, 'x', -1.35, reach); mix(right.lower, 'x', -0.25, reach)
    // Talking: they look at you, nod, and one hand makes the point.
    mix(head, 'y', 0, p.talk)
    mix(head, 'x', Math.sin(clock * 2.6) * 0.07, p.talk)
    mix(right.root, 'x', -0.55 + Math.sin(clock * 3.1) * 0.16, p.talk); mix(right.lower, 'x', -1.05 + Math.sin(clock * 4.3) * 0.3, p.talk)
    // Waiting too long: folded arms if they are free, a tapping foot and a hard look.
    const fold = p.wait * (1 - this.hold)
    for (const [arm, side] of [[left, 1], [right, -1]] as const) { mix(arm.root, 'x', -0.62, fold); mix(arm.root, 'z', side * 0.12, fold); mix(arm.lower, 'x', -1.55, fold); mix(arm.lower, 'z', side * 0.95, fold) }
    if (fold < 0.01) for (const arm of arms) arm.lower.rotation.z = 0
    mix(legs[1].lower, 'x', Math.max(0, Math.sin(clock * 9)) * 0.22, p.wait)
    mix(head, 'x', 0.1, p.wait)
    // Leaving: shaking the head, or holding it high.
    mix(head, 'y', Math.sin(clock * 7) * 0.32, p.cross); mix(head, 'x', 0.22, p.cross)
    mix(head, 'x', -0.1, p.glad); mix(head, 'z', Math.sin(clock * 4) * 0.08, p.glad)
  }
  turn(dx: number, dz: number, dt: number): void {
    if (!dx && !dz) return
    let d = Math.atan2(dx, dz) - this.root.rotation.y
    d = Math.atan2(Math.sin(d), Math.cos(d))
    this.root.rotation.y += d * Math.min(1, dt * 11)
  }
  dispose(): void { this.root.removeFromParent(); this.root.traverse(o => { if (o instanceof Mesh) o.geometry.dispose(); else if (o instanceof Sprite) o.material.dispose() }) }
}
