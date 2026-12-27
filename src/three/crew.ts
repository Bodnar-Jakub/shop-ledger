import { hairOf, hatOf, headOf } from './heads'
import { HUMAN, bodyOf, both, mantle, pouch } from './looks'
import { oval, rock, turned } from './models'
import { stiff } from './rig'
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import type { Body } from '../sim/helpers'
import { ball, box, cone, type Part, tube } from './models'
import { type Face, features } from './heads'
import { BONES, type BoneName, type Frame, lerp } from './rig'
import { type Build, type Look, dice } from './looks'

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
export function goblin(look: number): Look {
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
export function golem(look: number, body: Body): Look {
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
