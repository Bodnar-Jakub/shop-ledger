import { BufferGeometry, type Material } from 'three'
import type { ClassId } from '../sim/classes'
import type { Body } from '../sim/helpers'
import { box, type Part } from './models'
import type { Dice } from './heads'
import { golem, goblin } from './crew'
import { human } from './dress'
import { type Frame, lerp, type Level, loft, type Pull, ramp, shade, stiff, weigh, type Weigh, wrap } from './rig'

const LEATHER = '#3a291d', SOLE = '#17100b', GOLD = '#d9a441', STEEL = '#9aa4ab', DARK = '#120d0a'

export type Kind = 'customer' | 'keeper' | 'goblin' | 'golem' | 'hero'
export interface Look { parts: Part[]; frame: Frame; scale: number; /** Half the thickness of a hand, and how far the belly sticks out. */ palm: number; front: number; /** In a dress to the ground, which asks for shorter steps. */ long?: boolean; /** A finished figure instead of `parts`: shapes whose `skinIndex` counts BONES, each with its own material. */ skins?: { geometry: BufferGeometry; material: Material | Material[] }[]; /** The same, made as good as graphics allow. The shapes are shared and stay. */ dress?: (low: boolean) => { geometry: BufferGeometry; material: Material | Material[] }[]; /** This figure's own colours, for `Rig.dye`. */ dyes?: number[][] }

/** The same number always gives the same person, but every question about them its own answer. */
export const dice = (look: number): Dice => n => { let h = Math.imul(look + 1, 2654435761) ^ Math.imul(n + 11, 1597334677); h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }

export const HUMAN = { hipX: 0.088, hipY: 0.9, thigh: 0.42, shin: 0.39, ankle: 0.09, spineY: 1.04, chestY: 1.18, shY: 1.395, upper: 0.275, fore: 0.245, neckY: 1.46, headY: 1.525, faceY: 1.632 }
export const both = (make: (i: 1 | -1, side: 'L' | 'R') => Part[]): Part[] => [...make(1, 'L'), ...make(-1, 'R')]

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

export interface Build { sh: number; chest: number; bust: number; waist: number; hip: number; belly: number; arm: number; leg: number }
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
export function bodyOf(d: Dressed): Part[] {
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
/** Cloth over the shoulders. */
export const mantle = (b: Build, colour: string, low = 1.27): Part[] => [[weigh(wrap(levels(b).map(l => [l[0], l[1] + ramp(1.18, 1.3, l[0]) * ramp(1.5, 1.4, l[0]) * 0.056, l[2] + 0.014 + ramp(1.46, 1.38, l[0]) * 0.012, l[3] + 0.014 + ramp(1.46, 1.38, l[0]) * 0.012]), low, 1.475, (y, a) => 0.016 + 0.02 * ramp(1.42, low, y) + 0.003 * Math.sin(a * 8), -Math.PI, Math.PI, 24, 6), torsoPull(b.sh)), colour, [0, 0, 0]]]
export const pouch = (x: number): Part[] => stiff('hips', [[loft([[0.87, 0.02, 0.014, 0.014], [0.89, 0.042, 0.028, 0.024], [0.94, 0.036, 0.026, 0.022], [0.965, 0.018, 0.014, 0.012], [0.985, 0.026, 0.018, 0.016]], 10, 7), '#6e5231', [x, 0, 0.125], [0, x * 3, 0]]])

export const lookOfKind = (look: number, kind: Kind, trade: ClassId, soft: boolean, body: Body = 'porter'): Look => (kind === 'goblin' ? goblin(look) : kind === 'golem' ? golem(look, body) : human(look, kind, trade, soft))
