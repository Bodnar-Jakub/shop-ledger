import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import type { ClassId } from '../sim/classes'
import type { Body } from '../sim/helpers'
import { ball, box, cone, oval, type Part, rock, tube, turned } from './models'
import { type Beard, beardOf, type Dice, type Face, features, hairOf, type Hairstyle, hatOf, headOf, helmetOf, hoodOf } from './heads'
import { BONES, type BoneName, type Frame, lerp, type Level, loft, type Pull, ramp, shade, stiff, weigh, type Weigh, wrap } from './rig'

const SKIN = ['#dba981', '#bd845c', '#80533a', '#e6c19d', '#9d6a4d', '#7ea06a', '#5f3b28', '#cf9670']
const HAIR = ['#2a1d17', '#5d3b20', '#a0733a', '#807c77', '#7a3420', '#c9a25a', '#141012', '#cfc8ba', '#46302a', '#96572f']
const GREY = ['#807c77', '#cfc8ba']
const CLOTH = ['#54384a', '#3a4e5a', '#634630', '#435235', '#693d37', '#3c3c55', '#6d5f3a', '#7a4a2e', '#2f5550', '#5c3f63', '#81683a', '#394a72', '#73323f', '#56613f']
const LINEN = ['#cdbf9f', '#b9ab8d', '#d8cdb4', '#a89c86', '#c4b08a'], TROUSERS = ['#372c25', '#2f3036', '#43382b', '#3a3a2f', '#4a3a30'], IRIS = ['#5a3a20', '#3f5f7a', '#4a6a44', '#6b5a3a', '#35281f', '#5f6f78']
const LEATHER = '#3a291d', BOOT = '#2a1e15', SOLE = '#17100b', GOLD = '#d9a441', STEEL = '#9aa4ab', DARK = '#120d0a'
const DRESS: Record<ClassId, string[]> = {
  townsfolk: CLOTH, fighter: ['#5a2f2a', '#3f4753', '#5b4a34'], ranger: ['#3c4f30', '#4a5230', '#4f4129'], mage: ['#3b3470', '#5a2f66', '#26506a'],
  artisan: ['#6b5a42', '#5a5f58', '#74543a'], noble: ['#7a1f3a', '#1f4d6b', '#5b2a70'], rogue: ['#2a2a34', '#35302a', '#2b3532'],
}

export type Kind = 'customer' | 'keeper' | 'goblin' | 'golem' | 'hero'
export interface Look { parts: Part[]; frame: Frame; scale: number; /** Half the thickness of a hand, and how far the belly sticks out. */ palm: number; front: number; /** In a dress to the ground, which asks for shorter steps. */ long?: boolean }

/** The same number always gives the same person, but every question about them its own answer. */
const dice = (look: number): Dice => n => { let h = Math.imul(look + 1, 2654435761) ^ Math.imul(n + 11, 1597334677); h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }

const HUMAN = { hipX: 0.088, hipY: 0.9, thigh: 0.42, shin: 0.39, ankle: 0.09, spineY: 1.04, chestY: 1.18, shY: 1.395, upper: 0.275, fore: 0.245, neckY: 1.46, headY: 1.525, faceY: 1.632 }
const both = (make: (i: 1 | -1, side: 'L' | 'R') => Part[]): Part[] => [...make(1, 'L'), ...make(-1, 'R')]

const torsoPull = (sh: number): Weigh => (x, y) => {
  const hips = 1 - ramp(0.96, 1.09, y), chest = ramp(1.1, 1.24, y), arm = 0.55 * ramp(sh - 0.05, sh + 0.015, Math.abs(x)) * ramp(1.22, 1.34, y), neck = ramp(1.45, 1.5, y), rest = (1 - arm) * (1 - neck)
  return [['hips', hips * rest], ['spine', Math.max(0, 1 - hips - chest) * rest], ['chest', chest * rest], [x > 0 ? 'upperL' : 'upperR', arm * (1 - neck)], ['neck', neck]] as Pull
}
/** A skirt follows both legs, the left side more the left one. */
const skirtPull: Weigh = (x, y) => {
  const legs = 0.98 * ramp(0.97, 0.84, y), left = ramp(-0.075, 0.075, x), low = 0.8 * ramp(0.6, 0.25, y)
  return [['hips', 1 - legs], ['thighL', legs * left * (1 - low)], ['thighR', legs * (1 - left) * (1 - low)], ['shinL', legs * left * low], ['shinR', legs * (1 - left) * low]] as Pull
}
const armPull = (side: 'L' | 'R'): Weigh => (_, y) => { const top = 0.5 * ramp(1.37, 1.44, y), low = ramp(1.165, 1.075, y); return [['chest', top], [`upper${side}`, (1 - top) * (1 - low)], [`fore${side}`, low]] as Pull }
const legPull = (side: 'L' | 'R'): Weigh => (_, y) => { const top = ramp(0.8, 0.95, y), low = ramp(0.54, 0.42, y), foot = ramp(0.14, 0.08, y); return [['hips', top], [`thigh${side}`, (1 - top) * (1 - low)], [`shin${side}`, low * (1 - foot)], [`foot${side}`, foot]] as Pull }

interface Build { sh: number; chest: number; bust: number; waist: number; hip: number; belly: number; arm: number; leg: number }
const levels = (b: Build): Level[] => [
  [0.82, 0.12 * b.hip, 0.09, 0.105], [0.91, 0.157 * b.hip, 0.108 + b.belly * 0.3, 0.128 * b.hip], [1, 0.15 * lerp(b.hip, b.waist, 0.5), 0.106 + b.belly * 0.8, 0.108], [1.08, 0.134 * b.waist, 0.103 + b.belly, 0.094 + b.belly * 0.2],
  [1.18, 0.147 * lerp(b.waist, b.chest, 0.55), 0.116 + b.belly * 0.6 + b.bust * 0.3, 0.102], [1.275, 0.162 * b.chest, 0.121 + b.bust, 0.112 * b.chest], [1.35, b.sh * 0.955, 0.108 + b.bust * 0.35, 0.114], [1.405, b.sh * 0.86, 0.082, 0.098], [1.45, 0.092, 0.062, 0.076], [1.49, 0.062, 0.056, 0.062], [1.51, 0.056, 0.05, 0.058],
]
const skirt = (b: Build, hem: number, flare: number): Level[] => {
  const top = levels(b), at = (y: number) => top.find(l => l[0] >= y)!, w = at(1.08), h = at(0.91), more = (y: number) => flare * ((0.91 - y) / 0.8), out: Level[] = [[1.05, w[1] + 0.014, w[2] + 0.012, w[3] + 0.014], [0.91, h[1] + 0.02, h[2] + 0.018, h[3] + 0.016]]
  for (const y of [0.75, 0.55, 0.32, 0.06]) if (y > hem + 0.05) out.push([y, h[1] + 0.02 + more(y), h[2] + 0.022 + more(y) * 0.8, h[3] + 0.02 + more(y) * 0.85])
  out.push([hem, h[1] + 0.022 + more(hem), h[2] + 0.024 + more(hem) * 0.8, h[3] + 0.022 + more(hem) * 0.85])
  return out.reverse()
}

interface Dressed { b: Build; skin: string; top: string; sleeve: string; cuff: string; legs: string; boots: string; hem: number; flare: number; rolled?: boolean; belt?: boolean; collar?: string; trim?: string; wide?: boolean; steel?: boolean; covered?: boolean }
function bodyOf(d: Dressed): Part[] {
  const { b } = d, tuck = d.covered ? 0.82 : 1, body = levels(b).map(([y, x, f, k]): Level => { const t = lerp(1, d.covered ? 0.93 : 1, ramp(1.27, 1.33, y) * ramp(1.47, 1.43, y)); return [y, x * t, f * t, k * t] }), out: Part[] = [], pull = torsoPull(b.sh), folds = (_x: number, y: number) => 1 - 0.05 * ramp(1.3, 1.0, y)
  out.push([weigh(shade(loft(body.filter(l => l[0] <= 1.45).concat([[1.462, 0.07, 0.05, 0.062]]), 22, 16), folds), pull), d.top, [0, 0, 0]])
  out.push([weigh(loft([[1.4, 0.06, 0.05, 0.062], [1.47, 0.054, 0.05, 0.058], [1.54, 0.05, 0.05, 0.06], [1.575, 0.05, 0.045, 0.062]], 14, 5), (_, y) => { const h = ramp(1.49, 1.56, y); return [['neck', 1 - h], ['head', h]] }), d.skin, [0, 0, 0]])
  if (d.collar) out.push([weigh(wrap([[1.425, 0.112, 0.08, 0.094], [1.455, 0.085, 0.07, 0.078], [1.485, 0.072, 0.066, 0.071]], 1.425, 1.485, 0.003, -Math.PI, Math.PI, 18, 4), pull), d.collar, [0, 0, 0]])
  if (d.hem < 0.86) {
    const s = skirt(b, d.hem, d.flare)
    // Folds deepen towards the hem.
    const g = wrap(s, d.hem, 1.05, (y, a) => 0.007 * Math.sin(a * 9 + 0.6) * ramp(0.95, d.hem, y), -Math.PI, Math.PI, 30, d.hem < 0.4 ? 9 : 6)
    out.push([weigh(shade(g, (x, y, z) => 1 - 0.16 * (0.5 - 0.5 * Math.sin(Math.atan2(x, z) * 9 + 0.6)) * ramp(1, d.hem, y)), skirtPull), d.top, [0, 0, 0]])
    const e = s[0]
    out.push([weigh(loft([[d.hem + 0.012, e[1] * 0.97, e[2] * 0.97, e[3] * 0.97], [d.hem + 0.02, e[1] * 0.94, e[2] * 0.94, e[3] * 0.94]], 18, 1), skirtPull), DARK, [0, 0, 0]])
    if (d.trim) out.push([weigh(wrap(s, d.hem, d.hem + 0.035, (y, a) => 0.004 + 0.007 * Math.sin(a * 9 + 0.6) * ramp(0.95, d.hem, y), -Math.PI, Math.PI, 30, 1), skirtPull), d.trim, [0, 0, 0]])
  }
  if (d.belt !== false) {
    out.push([weigh(wrap(d.hem < 0.86 ? skirt(b, d.hem, d.flare).slice(0, -1).concat([[1.05, body[3][1] + 0.014, body[3][2] + 0.012, body[3][3] + 0.014]]) : body, 0.985, 1.025, 0.006, -Math.PI, Math.PI, 22, 2), pull), LEATHER, [0, 0, 0]])
    out.push(...stiff('hips', [[box(0.05, 0.05, 0.014), GOLD, [0, 1.005, 0.128 + b.belly * 0.85]], [box(0.028, 0.028, 0.017), LEATHER, [0, 1.005, 0.128 + b.belly * 0.85]]]))
  }
  out.push(...both((i, side) => {
    const x = i * b.sh, k = b.arm, arm = armPull(side), leg = legPull(side), lx = i * HUMAN.hipX, m = b.leg, rim = d.wide ? 0.05 : 0
    const parts: Part[] = [
      [weigh(shade(loft([[d.rolled ? 1.1 : 0.885, 0.036 * k + rim, 0.036 * k + rim, 0.036 * k + rim * 1.5, x], ...(d.rolled ? [] : [[0.97, 0.04 * k + rim * 0.55, 0.041 * k + rim * 0.5, 0.041 * k + rim * 0.8, x]] as Level[]), [1.12, 0.046 * k, 0.049 * k, 0.05 * k, x], [1.24, 0.051 * k, 0.057 * k, 0.057 * k, x], [1.34, 0.057 * k * tuck, 0.067 * k * tuck, 0.067 * k * tuck, x - i * 0.002], [d.covered ? 1.385 : 1.4, 0.051 * k * tuck, 0.062 * k * tuck, 0.064 * k * tuck, x - i * 0.01], [d.covered ? 1.41 : 1.437, 0.026, 0.036, 0.04, x - i * 0.032]], 13, 13), (_, y) => 1 - 0.1 * Math.exp(-(((y - 1.12) / 0.035) ** 2))), arm), d.sleeve, [0, 0, 0]],
      // Trousers, then boots with a turned top and a sole.
      // Under a dress to the ground only the shoe is there: the rest would come through the cloth.
      ...(d.hem < 0.3 ? [] : [[weigh(loft([[0.33, 0.05 * m, 0.052 * m, 0.054 * m, lx], [0.46, 0.056 * m, 0.06 * m, 0.058 * m, lx], [0.62, 0.066 * m, 0.072 * m, 0.072 * m, lx], [0.8, 0.079 * m, 0.086 * m, 0.09 * m, lx], [0.93, 0.07 * m, 0.08, 0.09, lx]], 13, 10), leg), d.steel ? '#4a4f56' : d.legs, [0, 0, 0]],
        [weigh(loft([[0.33, 0.064 * m, 0.066 * m, 0.067 * m, lx], [0.345, 0.07 * m, 0.072 * m, 0.073 * m, lx], [0.38, 0.069 * m, 0.071 * m, 0.072 * m, lx], [0.392, 0.06 * m, 0.062 * m, 0.063 * m, lx]], 13, 5), leg), d.steel ? GOLD : LEATHER, [0, 0, 0]]] as Part[]),
      [weigh(loft(d.hem < 0.3 ? [[0.07, 0.036, 0.05, 0.045, lx], [0.13, 0.041, 0.046, 0.047, lx], [0.15, 0.03, 0.03, 0.03, lx]] : [[0.07, 0.036, 0.05, 0.045, lx], [0.13, 0.041, 0.046, 0.047, lx], [0.24, 0.052 * m, 0.05 * m, 0.059 * m, lx], [0.355, 0.061 * m, 0.063 * m, 0.064 * m, lx]], 13, 7), leg), d.steel ? STEEL : d.boots, [0, 0, 0]],
      ...stiff(`foot${side}`, [
        [loft([[0.014, 0.041, 0.158, 0.058, lx + i * 0.004], [0.035, 0.045, 0.166, 0.063, lx + i * 0.004], [0.062, 0.042, 0.142, 0.06, lx + i * 0.002], [0.09, 0.039, 0.085, 0.055, lx], [0.135, 0.036, 0.045, 0.046, lx]], 15, 7), d.steel ? STEEL : d.boots, [0, 0, 0]],
        [loft([[0, 0.043, 0.166, 0.063, lx + i * 0.004], [0.017, 0.046, 0.171, 0.066, lx + i * 0.004]], 15, 1), SOLE, [0, 0, 0]],
      ]),
    ]
    if (d.wide) parts.push([weigh(loft([[0.892, 0.074, 0.074, 0.098, x], [0.9, 0.06, 0.06, 0.08, x]], 12, 1), arm), DARK, [0, 0, 0]])
    if (d.rolled || d.wide) parts.push([weigh(loft([[0.872, 0.026, 0.03, 0.03, x], [0.96, 0.033 * k, 0.036 * k, 0.036 * k, x], [1.06, 0.04 * k, 0.043 * k, 0.044 * k, x], [1.14, 0.039 * k, 0.043 * k, 0.043 * k, x]], 11, 6), arm), d.skin, [0, 0, 0]])
    const cuff = d.rolled ? 1.095 : 0.878, r = d.rolled ? 0.05 * k : 0.041 * k
    if (!d.wide) parts.push([weigh(loft([[cuff, r - 0.004, r - 0.002, r - 0.002, x], [cuff + 0.008, r + 0.003, r + 0.005, r + 0.005, x], [cuff + 0.042, r + 0.003, r + 0.005, r + 0.005, x], [cuff + 0.05, r - 0.005, r - 0.004, r - 0.004, x]], 13, 4), arm), d.steel ? GOLD : d.cuff, [0, 0, 0]])
    return [...parts, ...handOf(i, side, x, d.steel ? LEATHER : d.skin)]
  }))
  return out
}
/** A palm, a thumb and four fingers. The palm looks at the body. */
function handOf(i: number, side: 'L' | 'R', x: number, skin: string): Part[] {
  const y = HUMAN.shY - HUMAN.upper - HUMAN.fore
  return [
    ...stiff(`hand${side}`, [
      [loft([[y - 0.088, 0.013, 0.036, 0.034, x], [y - 0.06, 0.0165, 0.041, 0.039, x], [y - 0.025, 0.018, 0.035, 0.034, x], [y + 0.012, 0.022, 0.027, 0.027, x]], 11, 6), skin, [0, 0, 0]],
      [loft([[-0.062, 0.006, 0.006, 0.006], [-0.05, 0.0105, 0.0105, 0.0105], [-0.02, 0.0115, 0.0125, 0.0125], [0.012, 0.012, 0.015, 0.015]], 8, 5), skin, [x - i * 0.012, y - 0.034, 0.036], [-0.55, 0, i * -0.35]],
    ]),
    ...stiff(`fingers${side}`, [-1.5, -0.5, 0.5, 1.5].map((k): Part => [loft([[-0.082 + Math.abs(k - 0.3) * 0.009, 0.004, 0.004, 0.004], [-0.072 + Math.abs(k - 0.3) * 0.009, 0.0085, 0.0088, 0.0088], [-0.035, 0.0095, 0.0098, 0.0098], [0.008, 0.011, 0.011, 0.011]], 7, 5), skin, [x, y - 0.078, k * 0.0195], [k * -0.05, 0, i * -0.14]])),
  ]
}
const apron = (b: Build, colour: string, trim: string, flare = 0.06): Part[] => {
  const body = levels(b), pull = torsoPull(b.sh), low = skirt(b, 0.6, flare)
  return [
    [weigh(wrap(body, 1.04, 1.32, y => 0.013 + 0.01 * ramp(1.14, 1.06, y), -0.85, 0.85, 10, 5), pull), colour, [0, 0, 0]], [weigh(wrap(low, 0.62, 1.05, 0.017, -1.05, 1.05, 14, 6), skirtPull), colour, [0, 0, 0]],
    [weigh(wrap(low, 0.75, 0.9, 0.022, -0.45, 0.45, 8, 2), skirtPull), trim, [0, 0, 0]], [weigh(wrap(low, 1.005, 1.048, 0.023, -Math.PI, Math.PI, 22, 1), pull), trim, [0, 0, 0]],
    ...both(i => [[weigh(wrap(body, 1.3, 1.45, 0.012, i > 0 ? 0.62 : -0.86, i > 0 ? 0.86 : -0.62, 2, 5), pull), trim, [0, 0, 0]], [weigh(wrap(body, 1.03, 1.45, 0.01, Math.PI - 0.42 * i - 0.09, Math.PI - 0.42 * i + 0.09, 2, 7), pull), trim, [0, 0, 0]]]),
    ...stiff('hips', [[box(0.05, 0.15, 0.008), trim, [0.03, 0.92, -0.152], [0.16, 0, 0.18]], [box(0.05, 0.13, 0.008), trim, [-0.025, 0.93, -0.152], [0.16, 0, -0.2]], [oval(0.034, 0.022, 0.014, 8), trim, [0, 1.01, -0.14]]]),
  ]
}
/** Cloth over the shoulders. */
const mantle = (b: Build, colour: string, low = 1.27): Part[] => [[weigh(wrap(levels(b).map(l => [l[0], l[1] + ramp(1.18, 1.3, l[0]) * ramp(1.5, 1.4, l[0]) * 0.056, l[2] + 0.014 + ramp(1.46, 1.38, l[0]) * 0.012, l[3] + 0.014 + ramp(1.46, 1.38, l[0]) * 0.012]), low, 1.475, (y, a) => 0.016 + 0.02 * ramp(1.42, low, y) + 0.003 * Math.sin(a * 8), -Math.PI, Math.PI, 24, 6), torsoPull(b.sh)), colour, [0, 0, 0]]]
const cloak = (b: Build, colour: string, hem: number, lining: string): Part[] => {
  const shape: Level[] = [[hem, b.sh * 1.45, 0.1, 0.27], [0.9, b.sh * 1.25, 0.1, 0.215], [1.25, b.sh * 1.18, 0.1, 0.16], [1.38, b.sh * 1.05, 0.1, 0.135], [1.47, 0.09, 0.07, 0.09]], pull: Weigh = (_, y) => { const c = ramp(1.44, 1.2, y); return [['cape', c], ['chest', 1 - c]] }
  const make = (off: number) => wrap(shape, hem, 1.47, (y, a) => off + 0.014 * Math.sin(a * 8) * ramp(1.35, hem, y), 1.35, Math.PI * 2 - 1.35, 26, 8), inner = make(-0.004)
  // The inside is the same cloth seen from the other way.
  const at = inner.index!.array as Uint16Array | Uint32Array
  for (let i = 0; i < at.length; i += 3) [at[i], at[i + 1]] = [at[i + 1], at[i]]
  inner.computeVertexNormals()
  return [[weigh(shade(make(0.004), (x, _y, z) => 1 - 0.18 * (0.5 - 0.5 * Math.sin(((Math.atan2(x, z) + Math.PI * 2) % (Math.PI * 2)) * 8))), pull), colour, [0, 0, 0]], [weigh(inner, pull), lining, [0, 0, 0]]]
}
const plate = (b: Build, trim: string): Part[] => [
  [weigh(wrap(levels(b), 1.03, 1.41, (y, a) => 0.014 + 0.012 * Math.max(0, Math.cos(a)) * ramp(1.05, 1.22, y) * ramp(1.42, 1.25, y), -Math.PI, Math.PI, 24, 9), torsoPull(b.sh)), STEEL, [0, 0, 0]],
  [weigh(wrap(levels(b), 1.028, 1.05, 0.021, -Math.PI, Math.PI, 24, 1), torsoPull(b.sh)), trim, [0, 0, 0]], [weigh(wrap(levels(b), 1.395, 1.42, 0.02, -Math.PI, Math.PI, 24, 1), torsoPull(b.sh)), trim, [0, 0, 0]],
  ...both((i, side) => [...stiff(`upper${side}`, [
    [oval(0.082, 0.066, 0.092), STEEL, [i * (b.sh + 0.006), 1.402, 0], [0, 0, i * -0.25]], [turned([[0.082, -0.02], [0.088, -0.012], [0.08, 0.004]], 14, 1.1), trim, [i * (b.sh + 0.012), 1.385, 0], [0, 0, i * -0.3]], [oval(0.066, 0.045, 0.076), STEEL, [i * (b.sh + 0.012), 1.345, 0], [0, 0, i * -0.2]],
  ]), ...stiff(`fore${side}`, [[turned([[0.043, 0.9], [0.05, 0.905], [0.056, 1.04], [0.05, 1.05]], 12), STEEL, [i * b.sh, 0, 0]]])]),
]
const sword = (long: number): Part[] => stiff('hips', [[box(0.042, long, 0.02), LEATHER, [0.205, 0.97 - long / 2, -0.06], [0.3, 0, 0.06]], [box(0.05, 0.05, 0.026), GOLD, [0.205 + long * 0.028, 1.0 - long, -0.06 - long * 0.17], [0.3, 0, 0.06]], [box(0.035, 0.026, 0.17), GOLD, [0.2, 0.975, 0.082], [0.3, 0, 0.06]], [tube(0.014, 0.014, 0.13, 8), '#5a3f28', [0.196, 1.04, 0.102], [0.3, 0, 0.06]], [ball(0.021, 8), GOLD, [0.192, 1.11, 0.123]]])
const pouch = (x: number): Part[] => stiff('hips', [[loft([[0.87, 0.02, 0.014, 0.014], [0.89, 0.042, 0.028, 0.024], [0.94, 0.036, 0.026, 0.022], [0.965, 0.018, 0.014, 0.012], [0.985, 0.026, 0.018, 0.016]], 10, 7), '#6e5231', [x, 0, 0.125], [0, x * 3, 0]]])

/** Everything about one human figure. `soft` is for those with softer faces, who never grow a beard and more often wear a dress. */
function human(look: number, kind: 'customer' | 'keeper' | 'hero', trade: ClassId, soft: boolean): Look {
  const r = dice(look), keeper = kind === 'keeper', hero = kind === 'hero', one = <T>(list: readonly T[], n: number) => list[Math.floor(r(n) * list.length)], tall = keeper ? 1 : 0.94 + r(1) * 0.1, old = !keeper && !hero && r(2) < 0.2, stout = keeper ? 0.35 : hero ? 0 : r(3) ** 2
  const b: Build = soft
    ? { sh: 0.163 + stout * 0.012, chest: 0.93 + stout * 0.12, bust: 0.022 + r(4) * 0.014, waist: 0.86 + stout * 0.34, hip: 1.03 + stout * 0.14, belly: stout * 0.035, arm: 0.84 + stout * 0.22, leg: 0.95 + stout * 0.12 }
    : { sh: 0.182 + r(4) * 0.012 + (hero || trade === 'fighter' ? 0.012 : 0), chest: 1.0 + stout * 0.1 + (hero ? 0.05 : 0), bust: 0.004, waist: 0.98 + stout * 0.34, hip: 0.96 + stout * 0.13, belly: stout * 0.065, arm: 0.98 + stout * 0.14 + (trade === 'fighter' || trade === 'artisan' || hero ? 0.1 : 0), leg: 1 + stout * 0.1 }
  const skin = keeper ? '#d39d76' : one(SKIN, 5), hair = keeper ? '#43281a' : old ? one(GREY, 6) : one(HAIR, 6), at = HUMAN.faceY
  const f: Face = keeper ? { w: 0.112, h: 0.156, d: 0.13, jaw: 0.8, chin: 1, cheek: 1.1, brow: 1.1, nose: 1.1, noseWide: 1.15, hook: 0, lips: 1, eyes: 1.08, old: false }
    : { w: (soft ? 0.104 : 0.108) + r(7) * 0.007 + stout * 0.007, h: 0.148 + r(8) * 0.012, d: 0.126 + r(9) * 0.007, jaw: (soft ? 0.54 : 0.68) + r(10) * 0.26 + stout * 0.14, chin: 0.5 + r(11), cheek: 0.6 + r(12) * 0.9, brow: (soft ? 0.55 : 0.85) + r(13) * 0.45, nose: (soft ? 0.72 : 0.88) + r(14) * 0.5, noseWide: 0.8 + r(15) * 0.55, hook: r(16), lips: (soft ? 1.15 : 0.8) + r(17) * 0.45, eyes: (soft ? 1.16 : 1.06) + r(18) * 0.1, old }
  const bearded = !soft && (keeper || (!hero && trade !== 'rogue' && r(19) < (old ? 0.75 : 0.5))), green = skin === '#7ea06a', dark = skin === '#80533a' || skin === '#5f3b28'
  const parts: Part[] = headOf(f, at, { skin, hair, iris: one(IRIS, 20), lips: green ? '#5c7a4a' : dark ? '#6a382c' : soft ? '#b0655a' : '#a5644f', stubble: soft || bearded || old ? 0 : r(21) * 0.3 })
  const cut: Hairstyle = keeper ? 'short' : soft ? one(['long', 'bun', 'braid', 'tail', 'buns', 'bob', 'curls', 'long'] as const, 22) : old && r(23) < 0.5 ? 'crown' : one(['short', 'swept', 'curls', 'crop', 'short', 'swept', 'tail', 'long', 'crown'] as const, 22)
  const wear = (style: Hairstyle, hat = false) => parts.push(...hairOf(style, f, at, hair, hat)), under: Hairstyle = soft ? cut : cut === 'crown' ? 'crown' : cut === 'long' ? 'long' : 'short'
  if (bearded) parts.push(...beardOf(keeper ? 'full' : one(trade === 'mage' ? ['long', 'long', 'full'] as Beard[] : ['full', 'short', 'moustache', 'goatee', 'short', old ? 'long' : 'full'] as Beard[], 24), f, at, hair))
  const cloth = keeper ? '#742c28' : hero ? '#3f3b38' : one(DRESS[trade], 25), other = one(CLOTH, 26), linen = one(LINEN, 27), boots = one([BOOT, '#33241a', '#3f2c1c', '#241a18'], 28)
  const d: Dressed = { b, skin, top: cloth, sleeve: cloth, cuff: other, legs: one(TROUSERS, 29), boots, hem: 0.62, flare: 0.07, collar: other }
  /** Cloth over the shoulders, which are drawn in below it. */
  const cover = (colour: string, low?: number) => { d.covered = true; return mantle(b, colour, low) }
  const dress = () => { d.hem = 0.1; d.flare = 0.13; d.trim = r(30) < 0.6 ? other : undefined }
  const buttons = (y0: number, y1: number, n: number, off = 0.004): void => { for (let i = 0; i < n; i++) { const y = lerp(y0, y1, i / (n - 1)), l = levels(b); let k = 0; while (l[k + 1][0] < y) k++; const z = lerp(l[k][2], l[k + 1][2], (y - l[k][0]) / (l[k + 1][0] - l[k][0])); parts.push(...stiff(y < 1.09 ? 'hips' : y < 1.17 ? 'spine' : 'chest', [[ball(0.0085, 7), GOLD, [0, y, z + off]]])) } }

  if (keeper) {
    d.sleeve = '#742c28'; d.cuff = d.collar = '#d8cbaa'; d.rolled = true; d.legs = '#372c25'
    wear('short')
    parts.push(...apron(b, '#bdae8b', '#9c8b67', d.flare))
    d.belt = false
  } else if (hero) {
    const cape = ['#7a2828', '#2a4a6b', '#3b5f3a'][look % 3]
    Object.assign(d, { hem: 0.72, flare: 0.05, steel: true, sleeve: '#4a4f56', collar: undefined })
    parts.push(...helmetOf(f, at, STEEL, GOLD, cape), ...hairOf('short', f, at, hair, true), ...plate(b, GOLD), ...cloak(b, cape, 0.32, '#2a1c1a'))
    parts.push(...stiff('chest', [[box(0.05, 0.82, 0.022), LEATHER, [0.02, 1.14, -0.235], [0.05, 0, 0.6]], [box(0.2, 0.03, 0.03), GOLD, [-0.225, 1.495, -0.215], [0.05, 0, 0.6]], [tube(0.014, 0.014, 0.16, 8), '#5a3f28', [-0.278, 1.57, -0.212], [0.05, 0, 0.6]], [ball(0.024, 8), GOLD, [-0.327, 1.643, -0.208]]]))
  } else if (trade === 'fighter') {
    Object.assign(d, { hem: 0.7, flare: 0.05 })
    parts.push(...plate(b, '#6f787f'), ...sword(0.66 + r(31) * 0.12))
    if (r(32) < 0.5) parts.push(...helmetOf(f, at, STEEL, '#6f787f'), ...hairOf(under, f, at, hair, true))
    else wear(cut)
  } else if (trade === 'ranger') {
    Object.assign(d, { hem: 0.68, flare: 0.05, sleeve: linen, cuff: LEATHER })
    parts.push(...hoodOf(f, at, cloth), ...cover( cloth, 1.24), ...hairOf('short', f, at, hair, true), ...cloak(b, cloth, 0.55, '#262a1c'))
    parts.push(...stiff('chest', [
      [tube(0.05, 0.04, 0.44, 12), '#5a3f28', [-0.09, 1.23, -0.235], [0, 0, 0.35]], [turned([[0.048, 0], [0.055, 0.008], [0.05, 0.03]], 12), LEATHER, [-0.16, 1.41, -0.235], [0, 0, 0.35]],
      ...[-0.022, 0.004, 0.028].map((x, i): Part => [box(0.011, 0.11, 0.028), i % 2 ? '#a8402f' : '#d8cfb8', [-0.18 + x, 1.475, -0.235 + i * 0.01], [0, i, 0.35]]),
      ...[-1, 1].map((i): Part => [loft([[-0.28, 0.007, 0.007, 0.007, i * 0.05], [-0.1, 0.011, 0.011, 0.011, 0.012], [0.1, 0.012, 0.012, 0.012, -0.012], [0.28, 0.014, 0.014, 0.014, 0]], 7, 9).rotateZ(i > 0 ? Math.PI : 0), '#7a5a34', [0.06, 1.17 + i * 0.27, -0.285], [0, 0, -0.2]]),
    ]), ...pouch(-0.12))
  } else if (trade === 'mage') {
    Object.assign(d, { hem: 0.07, flare: 0.13, trim: GOLD, wide: true, collar: GOLD, boots: '#2b2433' })
    wear(soft ? cut : r(33) < 0.6 ? 'long' : 'short', true)
    parts.push(...hatOf(at, [[0.112, 0.05], [0.24, 0.036], [0.246, 0.046], [0.127, 0.074], [0.1, 0.19], [0.056, 0.33], [0.018, 0.44], [0.001, 0.455]], cloth, [-0.16, 0, r(34) * 0.16 - 0.08]), ...hatOf(at, [[0.128, 0.074], [0.133, 0.086], [0.121, 0.114]], GOLD, [-0.16, 0, 0]))
    parts.push(...cover( cloth, 1.29), ...stiff('chest', [[ball(0.021, 10), '#8fd8e8', [0, 1.265, 0.158 + b.bust]], [turned([[0.02, -0.004], [0.027, 0], [0.02, 0.004]], 12), GOLD, [0, 1.265, 0.154 + b.bust], [1.57, 0, 0]]]))
    parts.push(...stiff('hips', [[box(0.11, 0.15, 0.045), '#6b2a2a', [-0.185, 0.9, 0.03], [0, 1.4, 0]], [box(0.1, 0.136, 0.05), '#e2d6b4', [-0.188, 0.9, 0.03], [0, 1.4, 0]]]))
  } else if (trade === 'artisan') {
    Object.assign(d, { hem: soft ? 0.14 : 0.84, flare: 0.11, top: soft ? cloth : linen, sleeve: linen, cuff: linen, rolled: true, belt: false })
    if (soft) d.legs = cloth
    parts.push(...apron(b, '#4d3320', '#6a4a30', d.flare))
    if (r(35) < 0.6) { wear(under, true); parts.push(...hatOf(at, [[0.122, 0.05], [0.131, 0.056], [0.134, 0.09], [0.112, 0.145], [0.05, 0.17], [0.001, 0.173]], '#6e5231', [-0.12, 0, 0.05])) } else wear(cut)
    parts.push(...stiff('hips', [[tube(0.011, 0.011, 0.24, 7), '#8a6a42', [0.2, 0.86, 0.03], [0, 0, 0.06]], [box(0.04, 0.045, 0.1), '#7d858b', [0.193, 0.99, 0.03], [0, 0, 0.06]]]))
  } else if (trade === 'noble') {
    if (soft) dress()
    Object.assign(d, { hem: soft ? 0.08 : 0.42, flare: soft ? 0.15 : 0.09, trim: GOLD, cuff: '#e6dcc8', collar: '#e6dcc8', sleeve: cloth })
    parts.push(...cover( '#e6dcc8', 1.33))
    if (soft && r(36) < 0.5) { wear(cut); parts.push(...stiff('head', [[turned([[0.126, 0], [0.131, 0.004], [0.126, 0.022]], 22, 1.12), GOLD, [0, at + 0.088, -0.01], [-0.3, 0, 0]], ...[-2, -1, 0, 1, 2].map((k): Part => [cone(0.009, 0.035, 5), GOLD, [Math.sin(k * 0.4) * 0.127, at + 0.128 - Math.abs(k) * 0.002, Math.cos(k * 0.4) * 0.137 - 0.004], [-0.2, 0, 0]]), [ball(0.011, 8), '#b8324a', [0, at + 0.12, 0.143]]])) }
    else { wear(under, true); parts.push(...hatOf(at, [[0.115, 0.052], [0.178, 0.062], [0.184, 0.078], [0.15, 0.115], [0.1, 0.132], [0.001, 0.138]], cloth, [-0.12, 0, 0.14]), ...stiff('head', [[loft([[-0.1, 0.004, 0.012, 0.012], [-0.03, 0.007, 0.034, 0.03, 0, -0.01], [0.05, 0.006, 0.03, 0.03, 0, -0.03], [0.11, 0.002, 0.008, 0.008, 0, -0.06]], 7, 8), '#efe8d8', [0.152, at + 0.18, -0.06], [-0.5, 0, -0.35]], [ball(0.016, 8), GOLD, [0.147, at + 0.096, 0.05]]])) }
    parts.push(...stiff('chest', [...[-1, 1].map((i): Part => [tube(0.0055, 0.0055, 0.17, 6), GOLD, [i * 0.04, 1.27, 0.14 + b.bust], [0, 0, i * -0.4]]), [ball(0.02, 10), '#b8324a', [0, 1.185, 0.137 + b.bust * 0.7]]]))
    if (!soft) buttons(1.05, 1.15, 3)
  } else if (trade === 'rogue') {
    Object.assign(d, { hem: 0.7, flare: 0.05, cuff: LEATHER, legs: '#25242a' })
    parts.push(...hoodOf(f, at, cloth), ...cover( cloth, 1.26), ...hairOf('short', f, at, hair, true), ...cloak(b, cloth, 0.62, '#17161a'))
    // A scarf over the nose.
    parts.push([weigh(wrap([[at - 0.165, 0.094, 0.112, 0.1], [at - 0.1, 0.1, 0.133, 0.11], [at - 0.033, f.w + 0.006, 0.153, 0.11]], at - 0.165, at - 0.03, 0.004, -1.5, 1.5, 14, 5), (_, y) => { const j = 0.4 * ramp(at - 0.05, at - 0.1, y); return [['head', 1 - j], ['jaw', j]] }), '#5a262b', [0, 0, 0]])
    parts.push([weigh(wrap(levels(b), 1.04, 1.42, 0.012, -0.1, 0.12, 3, 8), torsoPull(b.sh)), LEATHER, [0, 0, 0]])
    parts.push(...both((i): Part[] => stiff('hips', [[box(0.024, 0.18, 0.014), '#4a3524', [i * 0.183, 0.89, 0.07], [0.15, 0, i * 0.1]], [box(0.055, 0.014, 0.024), GOLD, [i * 0.175, 0.985, 0.085], [0.15, 0, i * 0.1]], [tube(0.009, 0.009, 0.07, 6), '#17110d', [i * 0.172, 1.025, 0.09], [0.15, 0, i * 0.1]]])), ...pouch(0.1))
  } else {
    const style = r(37)
    if (soft && style < 0.6) {
      // A dress, often with an apron or a shawl.
      dress()
      if (r(38) < 0.4) { d.sleeve = linen; d.cuff = linen; d.collar = linen }
      if (r(39) < 0.35) parts.push(...apron(b, linen, '#a89c86', d.flare))
      else if (r(39) < 0.65) parts.push(...cover( other, 1.24))
    } else if (style < 0.45 || soft) {
      if (r(38) < 0.5) buttons(1.09, 1.4, 5)
      if (r(39) < 0.4) d.trim = other
    } else if (style < 0.78) {
      // Shirt and waistcoat.
      Object.assign(d, { top: linen, sleeve: linen, cuff: linen, collar: linen, hem: 0.83, flare: 0.04 })
      parts.push([weigh(wrap(levels(b), 1.02, 1.425, 0.009, 0.32, Math.PI * 2 - 0.32, 24, 9), torsoPull(b.sh)), cloth, [0, 0, 0]])
      for (const [k, y] of [1.07, 1.14, 1.21].entries()) parts.push(...stiff(k ? 'spine' : 'hips', [[tube(0.003, 0.003, 0.075, 5), LEATHER, [0, y, 0.126 + b.belly * 0.85], [0, 0, 1.57 + (k % 2 ? 0.3 : -0.3)]]]))
    } else {
      // A long coat with a turned collar.
      Object.assign(d, { hem: 0.4, flare: 0.1, collar: cloth })
      buttons(1.09, 1.36, 4)
      parts.push(...both((i): Part[] => [[weigh(wrap(levels(b), 1.27, 1.455, 0.013, i > 0 ? 0.12 : -0.6, i > 0 ? 0.6 : -0.12, 4, 4), torsoPull(b.sh)), other, [0, 0, 0]]]))
    }
    const top = r(40)
    if (top < 0.13) parts.push(...hoodOf(f, at, other), ...cover( other, 1.27), ...hairOf('short', f, at, hair, true))
    else if (top < 0.27) { wear(under, true); parts.push(...hatOf(at, [[0.115, 0.05], [0.225, 0.045], [0.23, 0.056], [0.128, 0.075], [0.118, 0.15], [0.09, 0.172], [0.001, 0.168]], '#4a3826', [-0.12, 0, 0.04]), ...hatOf(at, [[0.127, 0.076], [0.131, 0.086], [0.125, 0.105]], '#7a3b2a', [-0.12, 0, 0.04])) }
    else if (top < 0.37) { wear(under, true); parts.push(...hatOf(at, [[0.122, 0.045], [0.134, 0.052], [0.136, 0.085], [0.118, 0.14], [0.06, 0.168], [0.001, 0.172]], other, [-0.14, 0, 0.06])) }
    else wear(cut)
    if (r(41) < 0.3) parts.push(...pouch(r(42) < 0.5 ? 0.11 : -0.11))
    if (r(43) < 0.16) parts.push(...stiff('chest', [[loft([[1.02, 0.12, 0.05, 0.06], [1.06, 0.14, 0.06, 0.08], [1.25, 0.135, 0.06, 0.075], [1.36, 0.09, 0.05, 0.05]], 14, 7), '#5e4629', [0, 0, -0.175]], [box(0.2, 0.09, 0.03), '#6e5231', [0, 1.11, -0.25]], [tube(0.045, 0.045, 0.3, 12), '#7a6d50', [0, 1.4, -0.17], [0, 0, 1.57]], [tube(0.047, 0.047, 0.025, 12), LEATHER, [0.08, 1.4, -0.17], [0, 0, 1.57]], [tube(0.047, 0.047, 0.025, 12), LEATHER, [-0.08, 1.4, -0.17], [0, 0, 1.57]]]),
      ...both((i): Part[] => [[weigh(wrap(levels(b), 1.1, 1.45, 0.012, i > 0 ? 0.75 : -0.93, i > 0 ? 0.93 : -0.75, 2, 7), torsoPull(b.sh)), LEATHER, [0, 0, 0]]]))
  }
  parts.push(...bodyOf(d))
  return { parts, frame: { ...HUMAN, shX: b.sh, face: features(f, at) }, scale: tall, palm: 0.022, front: 0.125 + b.belly, long: d.hem < 0.3 }
}

const V = new Vector3()
/** Refits clothes made for a human onto a smaller frame, limb by limb. */
function refit(parts: Part[], from: Frame, to: Frame, wide: number, deep: number, limb: number): Part[] {
  const heights: [number, number][] = [[0, 0], [from.ankle, to.ankle], [from.hipY - from.thigh, to.hipY - to.thigh], [from.hipY, to.hipY], [from.spineY, to.spineY], [from.chestY, to.chestY], [from.shY, to.shY], [from.neckY, to.neckY], [from.headY, to.headY], [2, to.headY + 0.3]]
  const up = (y: number) => { let i = 0; while (i < heights.length - 2 && heights[i + 1][0] < y) i++; const [a, b] = [heights[i], heights[i + 1]]; return lerp(a[1], b[1], (y - a[0]) / (b[0] - a[0])) }, arm = (to.upper + to.fore) / (from.upper + from.fore)
  return parts.map(([g, colour, at, turn = [0, 0, 0], own]) => {
    g.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(1, 1, 1)))
    const p = g.getAttribute('position'), index = g.getAttribute('skinIndex')
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i)
      const bone: BoneName = BONES[index.getX(i)], s = V.x > 0 ? 1 : -1
      if (/^(upper|fore|hand|fingers)/.test(bone)) V.set(s * to.shX + (V.x - s * from.shX) * limb, to.shY + (V.y - from.shY) * arm, V.z * limb)
      else if (/^(shin|foot)/.test(bone)) V.set(s * to.hipX + (V.x - s * from.hipX) * limb, up(V.y), V.z * limb * 1.05)
      else V.set(V.x * wide, up(V.y), V.z * deep)
      p.setXYZ(i, V.x, V.y, V.z)
    }
    if (g.index) g.computeVertexNormals()
    return [g, colour, [0, 0, 0], undefined, own] as Part
  })
}
function goblin(look: number): Look {
  const r = dice(look), skin = ['#6d8a42', '#7c964b', '#5b8050', '#878f45'][look % 4], cloth = ['#6b4c30', '#5c3b50', '#3c5359', '#743f38', '#67603a'][Math.floor(look / 5) % 5], patch = ['#8a7845', '#5e5a55', '#785432'][Math.floor(look / 3) % 3], dark = '#2a1d17'
  const b: Build = { sh: 0.17, chest: 1.02, bust: 0.004, waist: 1.12 + r(1) * 0.14, hip: 1.04, belly: 0.025 + r(2) * 0.03, arm: 1, leg: 1 }, from: Frame = { ...HUMAN, shX: b.sh, face: {} as never }
  const f: Face = { w: 0.142 + r(3) * 0.014, h: 0.117 + r(4) * 0.01, d: 0.134, jaw: 0.62 + r(5) * 0.2, chin: 0.9 + r(6) * 0.9, cheek: 1.6, brow: 1.9, nose: 0.85 + r(7) * 0.5, noseWide: 0.95 + r(8) * 0.4, hook: 0, lips: 0.7, eyes: 1.42 + r(9) * 0.25, old: false, goblin: true }, at = 0.922
  const to: Frame = { hipX: 0.075, hipY: 0.42, thigh: 0.185, shin: 0.17, ankle: 0.065, spineY: 0.51, chestY: 0.6, shX: 0.15, shY: 0.745, upper: 0.19, fore: 0.18, neckY: 0.78, headY: 0.82, faceY: at, face: features(f, at) }
  const clothes = [...bodyOf({ b, skin, top: cloth, sleeve: cloth, cuff: patch, legs: '#4a3a2a', boots: '#3d2b1d', hem: 0.66, flare: 0.06, rolled: true, covered: true, trim: r(10) < 0.5 ? patch : undefined }), ...mantle(b, patch, 1.3), ...pouch(r(11) < 0.5 ? 0.12 : -0.12), ...stiff('chest', [[box(0.085, 0.07, 0.008), patch, [0.07, 1.2, 0.135 + b.belly * 0.5], [0, 0.35, 0.15]]])]
  const parts = [...refit(clothes, from, to, 0.93, 0.98, 0.84), ...headOf(f, at, { skin, hair: dark, iris: '#ffe07a', lips: '#4c5f2e', stubble: 0 })]
  if (look % 3) {
    const lean = 0.1 + r(12) * 0.12
    parts.push(...hatOf(at, [[0.15, 0.045], [0.158, 0.055], [0.15, 0.09], [0.1, 0.18], [0.045, 0.27], [0.012, 0.33], [0.001, 0.335]], cloth, [-0.3, 0, lean], -0.01, 1), ...hatOf(at, [[0.156, 0.042], [0.169, 0.05], [0.165, 0.08], [0.15, 0.084]], patch, [-0.3, 0, lean], -0.01, 1))
  } else parts.push(...hairOf('crop', f, at, dark))
  return { parts, frame: to, scale: 0.95 + r(13) * 0.09, palm: 0.018, front: 0.13 }
}
/** Three stone figures on the same joints: a porter with a frame on its back, a sooty smith with a fire in its chest, and a taller guardian in steel. */
function golem(look: number, body: Body): Look {
  const smith = body === 'smith', guard = body === 'guardian', ember = '#ffb347', moss = '#4b5a33', ink = '#17110d', iron = '#7d858b', steel = '#9aa4ab', wood = '#7a5230', rope = '#a88c5a', hide = '#5a3520', red = '#6e2226', gold = '#d9a441'
  const stone = (smith ? ['#474340', '#42434a', '#4b4038'] : guard ? ['#7b7f88', '#83807a', '#747d84'] : ['#746e64', '#686b70', '#7a6853'])[look % 3], dark = smith ? '#262220' : '#474441', pair = (make: (i: number) => Part[]) => [-1, 1].flatMap(make)
  // The guardian's legs are longer, and everything above them stands that much higher.
  const up = guard ? 0.14 : 0, wide = guard ? 0.88 : smith ? 1 : 1.1, sh = guard ? 0.47 : smith ? 0.54 : 0.55, fist = smith ? 1.32 : 1
  const frame: Frame = { hipX: 0.19, hipY: 0.76 + up, thigh: 0.33 + up / 2, shin: 0.31 + up / 2, ankle: 0.12, spineY: 0.94 + up, chestY: 1.06 + up, shX: sh, shY: 1.57 + up, upper: 0.4, fore: 0.42, neckY: 1.68 + up, headY: 1.72 + up, faceY: 1.86 + up, face: { eyeX: 0.095, eyeY: 1.895 + up, eyeZ: 0.2, mouthY: 1.775 + up, mouthZ: 0.2, browY: 1.94 + up } }
  const raise = (parts: Part[]): Part[] => parts.map(([g, c, [x, y, z], ...rest]) => [g, c, [x, y + up, z], ...rest] as Part)
  const core: Part[] = smith ? [
    // An open firebox behind bars.
    [box(0.5, 0.34, 0.04), ink, [0, 1.42, 0.262]], [box(0.42, 0.26, 0.03), ember, [0, 1.42, 0.272]], ...[-0.14, 0, 0.14].map((x): Part => [box(0.035, 0.3, 0.03), '#2d2f33', [x, 1.42, 0.298]]), ...[1.265, 1.575].map((y): Part => [box(0.54, 0.05, 0.06), iron, [0, y, 0.285]]),
    ...pair(i => [[tube(0.075, 0.1, 0.46, 9), '#2d2f33', [i * 0.2, 1.84, -0.24], [0, 0, i * -0.08]], [tube(0.095, 0.095, 0.05, 9), iron, [i * 0.22, 2.05, -0.24]], [ball(0.06, 7), ember, [i * 0.22, 2.05, -0.24]]]),
  ] : guard ? [
    [box(0.74, 0.44, 0.06), steel, [0, 1.42, 0.25]], [box(0.05, 0.46, 0.08), gold, [0, 1.42, 0.255]], [box(0.76, 0.05, 0.08), gold, [0, 1.63, 0.25]], [rock(0.075), ember, [0, 1.45, 0.3]], [box(0.72, 0.5, 0.05), steel, [0, 1.4, -0.27]],
    // Its halberd stands on its back, over the right shoulder.
    [tube(0.028, 0.028, 2.15, 8), wood, [-0.3, 1.5, -0.35], [0, 0, 0.09]], [cone(0.05, 0.34, 6), steel, [-0.41, 2.68, -0.35], [0, 0, 0.09]], [box(0.3, 0.3, 0.025), steel, [-0.56, 2.42, -0.35], [0, 0, 0.09]], [box(0.07, 0.42, 0.03), steel, [-0.7, 2.42, -0.35], [0, 0, 0.09]], [cone(0.05, 0.22, 4), steel, [-0.27, 2.44, -0.35], [0, 0, -1.48]], [tube(0.045, 0.045, 0.16, 8), gold, [-0.375, 2.32, -0.35], [0, 0, 0.09]],
  ] : [
    [rock(0.115), ember, [0, 1.37, 0.23]], [tube(0.15, 0.15, 0.05, 8), iron, [0, 1.37, 0.255], [1.57, 0, 0]], [rock(0.095), ember, [0, 1.37, 0.27]], ...pair(i => [[box(0.022, 0.24, 0.02), ember, [i * 0.21, 1.22, 0.258], [0, 0, i * 0.5]]]),
    // A carrying frame with a basket, held by straps over the shoulders.
    ...pair(i => [[box(0.07, 1.5, 0.07), wood, [i * 0.36, 1.62, -0.36]], [box(0.09, 0.05, 0.62), hide, [i * 0.27, 1.71, 0.0]], [box(0.09, 0.52, 0.03), hide, [i * 0.27, 1.46, 0.272]], [box(0.05, 0.05, 0.46), wood, [i * 0.36, 1.08, -0.56]]]),
    ...[1.02, 1.62, 2.26].map((y): Part => [box(0.86, 0.07, 0.06), wood, [0, y, -0.36]]), [box(0.8, 0.05, 0.44), wood, [0, 1.12, -0.6]],
    [box(0.68, 0.5, 0.38), '#9a7743', [0, 1.4, -0.6]], ...[1.24, 1.42, 1.6].map((y): Part => [box(0.72, 0.045, 0.42), rope, [0, y, -0.6]]), ...pair(i => [[box(0.05, 0.54, 0.42), '#6d5030', [i * 0.25, 1.4, -0.601]]]),
    [tube(0.12, 0.12, 0.8, 9), '#8a7450', [0, 1.83, -0.56], [0, 0, 1.57]], ...pair(i => [[tube(0.128, 0.128, 0.05, 9), hide, [i * 0.22, 1.83, -0.56], [0, 0, 1.57]]]),
  ]
  const parts: Part[] = [
    ...stiff('hips', raise([[box(0.52 * wide, 0.22, 0.4), stone, [0, 0.84, 0]],
      ...(smith ? [[box(0.54, 0.4, 0.05), hide, [0, 0.72, 0.235], [-0.06, 0, 0]], [box(0.58, 0.06, 0.48), '#3a2216', [0, 0.92, 0]], [box(0.2, 0.14, 0.03), '#3a2216', [0.1, 0.76, 0.265], [-0.06, 0, 0]]] as Part[] : guard ? [[box(0.28, 0.46, 0.04), red, [0, 0.72, 0.225], [-0.05, 0, 0]], [box(0.28, 0.04, 0.05), gold, [0, 0.51, 0.236]], [box(0.5, 0.07, 0.44), gold, [0, 0.93, 0]], [box(0.3, 0.4, 0.04), red, [0, 0.74, -0.215], [0.05, 0, 0]]] as Part[] : [])])),
    ...stiff('spine', raise([[box(0.6 * wide, 0.2, 0.44), dark, [0, 1.0, 0]], ...(smith ? [[box(0.52, 0.2, 0.05), hide, [0, 1.02, 0.24]]] as Part[] : [])])),
    ...stiff('chest', raise([
      [box(0.8 * wide, 0.62, 0.52), stone, [0, 1.35, 0]], [box(0.62 * wide, 0.16, 0.44), dark, [0, 1.65, -0.02]], [box(0.5, 0.3, 0.12), dark, [0, 1.35, -0.25]], ...core,
      ...(smith ? [[box(0.54, 0.2, 0.04), hide, [0, 1.15, 0.268]], ...pair(i => [[box(0.07, 0.62, 0.03), hide, [i * 0.32, 1.39, 0.262], [0, 0, i * -0.1]]])] as Part[] : []),
      ...pair(i => [[rock(0.2), guard ? steel : dark, [i * (sh - 0.12), 1.6, -0.03], [0.4, i, 0]], ...(smith ? [] : guard ? [[box(0.3, 0.07, 0.34), gold, [i * (sh - 0.02), 1.69, 0], [0, 0, i * -0.35]], [box(0.3, 0.13, 0.32), steel, [i * (sh + 0.01), 1.63, 0], [0, 0, i * -0.35]]] : [[oval(0.13, 0.05, 0.12), moss, [i * (sh - 0.17), 1.745, 0.06]]]) as Part[]]),
    ])),
    ...stiff('head', raise(guard ? [
      [box(0.38, 0.3, 0.34), dark, [0, 1.86, 0.05]], [turned([[0.255, 0], [0.265, 0.05], [0.25, 0.16], [0.17, 0.27], [0.001, 0.32]], 12), steel, [0, 1.93, 0.05]], [tube(0.275, 0.275, 0.05, 12), gold, [0, 1.95, 0.05]],
      [box(0.05, 0.28, 0.07), steel, [0, 1.83, 0.25]], ...pair(i => [[box(0.13, 0.17, 0.05), steel, [i * 0.13, 1.76, 0.235], [0, i * 0.3, 0]], [box(0.04, 0.3, 0.3), steel, [i * 0.215, 1.83, 0.05]]]),
      [box(0.06, 0.15, 0.46), red, [0, 2.29, 0.02]], [box(0.07, 0.04, 0.48), gold, [0, 2.21, 0.02]],
    ] : [[box(0.4, 0.3, 0.36), stone, [0, 1.86, 0.05]], [box(0.46, 0.1, 0.42), dark, [0, 1.99, 0.05]], ...(smith ? [[box(0.42, 0.05, 0.03), '#2d2f33', [0, 1.965, 0.27]], ...pair(i => [[tube(0.06, 0.06, 0.04, 9), iron, [i * 0.1, 2.0, 0.275], [1.57, 0, 0]]])] : [[oval(0.17, 0.035, 0.14), moss, [0.05, 2.045, 0.02]]]) as Part[], [box(0.2, 0.02, 0.02), smith ? ember : ink, [0, 1.775, 0.228]]])), ...stiff('jaw', raise([[box(0.3, 0.1, 0.32), dark, [0, 1.71, 0.08]]])),
    ...both((i, side) => [
      ...stiff('head', raise([[box(0.09, 0.045, 0.03), ember, [i * 0.095, 1.895, 0.228]]])), ...(guard ? [] : stiff(`brow${side}`, [[box(0.13, 0.04, 0.05), dark, [i * 0.095, 1.94, 0.235], [0, 0, i * 0.18]]])),
      ...stiff(`thigh${side}`, [[box(0.25, 0.36 + up / 2, 0.29), stone, [i * 0.19, 0.62 + up * 0.75, 0]]]), ...stiff(`shin${side}`, [[rock(0.13), guard ? steel : dark, [i * 0.19, 0.43 + up / 2, 0.02]], [box(0.23, 0.27 + up / 2, 0.26), guard ? steel : dark, [i * 0.19, 0.28 + up / 4, 0]]]), ...stiff(`foot${side}`, [[box(0.31, 0.14, 0.42), stone, [i * 0.19, 0.07, 0.05]]]),
      ...stiff(`upper${side}`, raise([[box(0.22, 0.42, 0.25), stone, [i * sh, 1.39, 0]]])),
      ...stiff(`fore${side}`, raise([[rock(0.13), dark, [i * sh, 1.17, 0]], [box(0.27 * fist, 0.32, 0.29 * fist), guard ? steel : stone, [i * sh, 0.96, 0]], [box(0.03, 0.18, 0.02), ember, [i * (sh + 0.05), 0.96, 0.147 * fist]],
        ...(smith ? [[box(0.4, 0.06, 0.42), '#4a3a30', [i * sh, 1.09, 0]]] : []) as Part[],
        // A shield on the left arm, as tall as a goblin.
        ...(guard && i > 0 ? [[box(0.05, 0.78, 0.6), steel, [sh + 0.2, 1.02, 0.02]], [cone(0.3, 0.3, 4).rotateY(Math.PI / 4).rotateX(Math.PI).scale(0.118, 1, 1.41), steel, [sh + 0.2, 0.5, 0.02]], [box(0.06, 0.06, 0.64), gold, [sh + 0.2, 1.42, 0.02]], [box(0.055, 0.62, 0.36), red, [sh + 0.206, 1.03, 0.02]], [tube(0.12, 0.12, 0.04, 12), gold, [sh + 0.235, 1.05, 0.02], [0, 0, 1.57]], [ball(0.06, 8), ember, [sh + 0.24, 1.05, 0.02]], ...[-1, 1].map((k): Part => [box(0.06, 0.8, 0.04), gold, [sh + 0.2, 1.02, 0.02 + k * 0.3]])] : []) as Part[]])),
      ...stiff(`hand${side}`, raise([[box(0.26 * fist, 0.14 * fist, 0.28 * fist), dark, [i * sh, 0.7, 0]]])), ...stiff(`fingers${side}`, raise([-1, 0, 1].map((k): Part => [box(0.1 * fist, 0.12 * fist, 0.08 * fist), stone, [i * sh, 0.6 - (fist - 1) * 0.12, k * 0.095 * fist]]))),
    ]),
  ]
  return { parts, frame, scale: 1, palm: 0.13 * fist, front: smith ? 0.3 : 0.27 }
}

export const lookOfKind = (look: number, kind: Kind, trade: ClassId, soft: boolean, body: Body = 'porter'): Look => (kind === 'goblin' ? goblin(look) : kind === 'golem' ? golem(look, body) : human(look, kind, trade, soft))
