import { BufferAttribute, BufferGeometry, Color, type Material, MeshBasicMaterial, type MeshStandardMaterial } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Body } from '../sim/helpers'
import { layerOf, type Piece, pieces } from './gfx'
import { baked, eye, skin } from './hides'
import type { Look } from './looks'
import { detail, surfaces } from './models'
import type { Frame } from './rig'

// Goblins and golems. They are sculpted by tools/gfx/crew_*.py; here a number picks a face, a build, a trade and colours.
// Everyone alike shares shapes and materials, so making one takes no time.

/** The same number always gives the same one, but every question its own answer. */
const dice = (look: number) => (n: number): number => { let h = Math.imul(look + 1, 2654435761) ^ Math.imul(n + 11, 1597334677); h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const one = <T>(list: readonly T[], x: number): T => list[Math.floor(x * list.length)]

type Skins = NonNullable<Look['skins']>
/** All pieces of a model file by node, the way the game asks for them. */
const files = new Map<string, Map<string, Piece[]>>()
export function nodes(file: string, name: string, low = detail.rough): Piece[] {
  let by = files.get(file)
  if (!by) { files.set(file, (by = new Map())); for (const p of pieces(file)) { const l = by.get(p.node); if (l) l.push(p); else by.set(p.node, [p]) } }
  return (low && by.get(name + '@low')) || by.get(name) || (() => { throw new Error(`No ${name} in ${file}`) })()
}
const DYES = ['a', 'b', 'h']
/** Gives shapes what `surfaces` needs, and says which of three dyes colours each point. They must stay shared, so each is made ready once. */
function ready(p: Piece): BufferGeometry {
  const g = p.geometry
  if (g.getAttribute('layer')) return g
  const [name, ...rest] = p.material.split(' '), opt = Object.fromEntries(rest.map(x => x.split('='))) as Record<string, string>, n = g.getAttribute('position').count, fill = (v: number[]) => { const a = new Float32Array(n * v.length); for (let i = 0; i < n; i++) a.set(v, i * v.length); return new BufferAttribute(a, v.length) }
  g.setAttribute('surf', fill([opt.wet ? -Number(opt.wet) : Number(opt.polish ?? 0), Number(opt.glow ?? 0)]))
  g.setAttribute('layer', fill([layerOf(name)]))
  g.setAttribute('dye', fill(DYES.map(d => Number(opt.dye === d))))
  return g
}
/** One solid node by itself, ready for `surfaces`. */
export const plainly = (file: string, node: string): BufferGeometry => joined(file, [[node, [0, 0, 0]]])
const moved = new Map<string, BufferGeometry>()
/** The solid pieces of some nodes as one shape, each node shifted to where it belongs on this build. */
export function joined(file: string, parts: [node: string, at: [number, number, number]][]): BufferGeometry {
  const key = `${detail.rough} ${file} ${parts.map(p => p.join()).join(' ')}`
  let g = moved.get(key)
  if (!g) moved.set(key, (g = mergeGeometries(parts.flatMap(([n, at]) => nodes(file, n).filter(p => !/^(skin|eye)/.test(p.material)).map(p => shifted(ready(p), at))))))
  return g
}
/** The same shape somewhere else, sharing everything but its points. */
function shifted(g: BufferGeometry, [x, y, z]: [number, number, number]): BufferGeometry {
  if (!x && !y && !z) return g
  const o = new BufferGeometry(), p = g.getAttribute('position').clone() as BufferAttribute
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z)
  for (const [k, a] of Object.entries(g.attributes)) o.setAttribute(k, k === 'position' ? p : a)
  o.setIndex(g.index)
  return o
}
function placed(file: string, node: string, at: [number, number, number]): BufferGeometry {
  const key = `${detail.rough} ${file} ${node} ${at.join()} skin`
  let g = moved.get(key)
  if (!g) { const all = nodes(file, node).filter(p => /^(skin|eye)/.test(p.material)).map(p => shifted(p.geometry, at)); moved.set(key, (g = all.length > 1 ? mergeGeometries(all) : all[0])) }
  return g
}

/** Never seen, only its shadow is. Every lamp draws its shadows anew, so they are cast by one rough shape in place of all the fine ones. */
export const SHADE = new MeshBasicMaterial({ colorWrite: false, depthWrite: false })
const bright = <M extends Material>(m: M): M => { m.userData.bright = true; return m }
const casts = new Map<string, BufferGeometry>()
export function cast(file: string, parts: [node: string, at: [number, number, number]][]): BufferGeometry {
  const key = `${file} ${parts.map(p => p.join()).join(' ')}`
  let g = casts.get(key)
  if (!g) casts.set(key, (g = mergeGeometries(parts.flatMap(([n, at]) => nodes(file, n, true).map(p => { const s = shifted(p.geometry, at), o = new BufferGeometry(); for (const a of ['position', 'normal', 'skinIndex', 'skinWeight']) o.setAttribute(a, s.getAttribute(a)); return o.setIndex(s.index) })))))
  return g
}

const cloths = new Map<string, MeshStandardMaterial>()
/** `surfaces` with three dyes. */
export function dyed(a: string, b: string, h: string): MeshStandardMaterial {
  const key = [a, b, h].join()
  let m = cloths.get(key)
  if (m) return m
  cloths.set(key, (m = bright(surfaces(0.08))))
  const before = m.onBeforeCompile.bind(m)
  m.onBeforeCompile = (s, r) => {
    before(s, r)
    s.uniforms.dyes = { value: [a, b, h].map(c => new Color(c)) }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 dye; uniform vec3 dyes[3]; varying vec3 vDye;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDye = dye.x + dye.y + dye.z > 0.0 ? dyes[0] * dye.x + dyes[1] * dye.y + dyes[2] * dye.z : vec3(1.0);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDye;').replace('#include <emissivemap_fragment>', '').replace('diffuseColor.rgb *= skinAt.rgb;', 'diffuseColor.rgb *= skinAt.rgb * vDye;')
  }
  m.customProgramCacheKey = () => 'dyed'
  return m
}

const FORE = 0.03
interface Shape extends Frame { front: number }
const face = (faceY: number, [eyeX, eyeY, eyeZ]: readonly number[], mouthY: number): Frame['face'] => ({ eyeX, eyeY: faceY + eyeY, eyeZ: eyeZ + FORE, mouthY: faceY + mouthY, mouthZ: 0.08 + FORE, browY: faceY + eyeY + 0.04 })
/** The same measures as in tools/gfx/crew_goblins.py. */
const BUILDS: Record<string, Omit<Shape, 'face'>> = {
  plain: { hipX: 0.075, hipY: 0.42, thigh: 0.185, shin: 0.17, ankle: 0.065, spineY: 0.51, chestY: 0.6, shX: 0.15, shY: 0.745, upper: 0.19, fore: 0.18, neckY: 0.78, headY: 0.82, faceY: 0.922, front: 0.135 },
  stout: { hipX: 0.084, hipY: 0.41, thigh: 0.18, shin: 0.165, ankle: 0.065, spineY: 0.495, chestY: 0.59, shX: 0.172, shY: 0.735, upper: 0.185, fore: 0.18, neckY: 0.775, headY: 0.815, faceY: 0.915, front: 0.175 },
  lean: { hipX: 0.068, hipY: 0.475, thigh: 0.215, shin: 0.195, ankle: 0.065, spineY: 0.57, chestY: 0.665, shX: 0.138, shY: 0.815, upper: 0.215, fore: 0.205, neckY: 0.85, headY: 0.89, faceY: 0.99, front: 0.12 },
}
/** Eyes and mouth of each face, as in tools/gfx/crew_heads.py. */
const FACES: Record<string, { eye: readonly number[]; mouth: number }> = {
  nib: { eye: [0.043, 0.006, 0.079], mouth: -0.062 }, snub: { eye: [0.046, 0.008, 0.08], mouth: -0.062 }, elder: { eye: [0.042, 0.004, 0.076], mouth: -0.062 }, brute: { eye: [0.047, 0.008, 0.08], mouth: -0.066 },
  lass: { eye: [0.044, 0.006, 0.08], mouth: -0.062 }, lank: { eye: [0.04, 0.014, 0.077], mouth: -0.074 }, imp: { eye: [0.046, 0.002, 0.079], mouth: -0.066 },
}
const HIDES = ['#7d9a4a', '#a3a052', '#6a8f5c', '#b09358', '#8d9c7c', '#8aa860', '#a8885e', '#7f9688']
const IRIS = ['#e0a92e', '#d8c23a', '#c9702a', '#a9c24a', '#e8b860', '#b8552a']
const MAIN = ['#6b4a2e', '#5a3a4c', '#3a5258', '#74382f', '#6a6238', '#465236', '#3f4560', '#83592e'], SECOND = ['#a08a50', '#7c4a2c', '#8c8478', '#4c5a44', '#8a3f34', '#b39a6c', '#55606c'], HAIR = ['#2b1e17', '#5a3520', '#8a8278', '#8d4a22', '#1b1716', '#c2b69c']
const TRADES = ['porter', 'smith', 'tinker', 'clerk'] as const
/** What suits each trade on the head, and the hair without a hat. */
const HATS: Record<(typeof TRADES)[number], string[]> = { porter: ['peak', 'hood', 'straw', 'peak'], smith: ['goggles', 'scarf', 'goggles', 'pot'], tinker: ['hood', 'pot', 'peak', 'scarf'], clerk: ['peak', 'scarf', 'straw', 'peak'] }
const CUTS: Record<string, string[]> = { nib: ['crest', 'knot', 'fringe'], snub: ['mop', 'knot'], elder: ['fringe'], brute: ['crest', 'knot'], lass: ['bob', 'mop'], lank: ['fringe', 'bob'], imp: ['mop', 'crest'] }

if (typeof document !== 'undefined') for (const n of ['goblin_limbs', ...Object.keys(FACES).map(f => 'face_' + f)]) baked(n)

/** A small, big-eared helper. Faces and trades go round, so that a crew of a few shows most of them. */
export function goblin(look: number): Look {
  const r = dice(look), who = Object.keys(FACES)[(look * 3 + (look >> 3)) % 7], trade = TRADES[(look + (look >> 2)) % 4], shape = who === 'brute' || (who === 'snub' && r(1) < 0.6) ? 'stout' : who === 'lank' || who === 'imp' && r(1) < 0.4 ? 'lean' : one(['plain', 'plain', 'stout', 'lean'], r(2)), b = BUILDS[shape], f = FACES[who], F = 'crew-goblins'
  const head: [number, number, number] = [0, b.faceY, FORE], hat = look % 3 ? one(HATS[trade], r(3)) : '', hide = one(HIDES, r(4)), cloth = dyed(one(MAIN, r(5)), one(SECOND, r(6)), who === 'elder' ? one(['#a8a090', '#cfc8ba'], r(7)) : one(HAIR, r(7)))
  const wear: [string, [number, number, number]][] = [[`dress_${shape}_${trade}`, [0, 0, 0]], [`bits_${who}`, head], ...(hat ? [[`hat_${hat}`, head], ...(hat === 'hood' ? [] : [[who === 'lass' ? 'hair_bob' : 'hair_under', head]])] : [[`hair_${one(CUTS[who], r(8))}`, head]]) as [string, [number, number, number]][]]
  const wrist = b.shY - b.upper - b.fore, limbs = skin('goblin_limbs', hide), barefoot = trade === 'porter' || trade === 'clerk'
  const feet: typeof wear = barefoot ? [['footL', [b.hipX, b.ankle, 0]], ['footR', [-b.hipX, b.ankle, 0]]] : []
  const skins: Skins = [
    { geometry: joined(F, wear), material: cloth }, { geometry: placed(F, `face_${who}`, head), material: skin(`face_${who}`, hide) }, { geometry: placed(F, `eyes_${who}`, head), material: eye(one(IRIS, r(9))) },
    { geometry: limb(shape, b, wrist, barefoot), material: limbs },
    { geometry: cast(F, [...wear.filter(w => !/^(bits|hair)/.test(w[0])), [`face_${who}`, head], ['handL', [b.shX, wrist, 0]], ['handR', [-b.shX, wrist, 0]], ...feet]), material: SHADE },
  ]
  return { parts: [], skins, frame: { ...b, face: face(b.faceY, f.eye, f.mouth) }, scale: 0.95 + r(13) * 0.09, palm: 0.02, front: b.front }
}
const limbsOf = new Map<string, BufferGeometry>()
function limb(shape: string, b: Omit<Shape, 'face'>, wrist: number, barefoot: boolean): BufferGeometry {
  const key = `${detail.rough} ${shape} ${barefoot}`
  let g = limbsOf.get(key)
  if (!g) limbsOf.set(key, (g = mergeGeometries([[1, 'L'], [-1, 'R']].flatMap(([i, s]) => [placed('crew-goblins', `hand${s}`, [+i * b.shX, wrist, 0]), ...(barefoot ? [placed('crew-goblins', `foot${s}`, [+i * b.hipX, b.ankle, 0])] : [])]))))
  return g
}

/** The same measures as in tools/gfx/crew_golems.py: a porter with a frame on its back, a sooty smith with a fire in its chest, and a taller guardian in steel. */
export function golem(look: number, body: Body): Look {
  const smith = body === 'smith', guard = body === 'guardian', up = guard ? 0.14 : 0, stones = smith ? ['#5a5450', '#53545d', '#5d5046'] : guard ? ['#a3a5aa', '#aaa392', '#98a3a8'] : ['#8c8576', '#82868a', '#94836a']
  const frame: Frame = { hipX: 0.19, hipY: 0.76 + up, thigh: 0.33 + up / 2, shin: 0.31 + up / 2, ankle: 0.12, spineY: 0.94 + up, chestY: 1.06 + up, shX: guard ? 0.47 : smith ? 0.54 : 0.55, shY: 1.57 + up, upper: 0.4, fore: 0.42, neckY: 1.68 + up, headY: 1.72 + up, faceY: 1.86 + up, face: { eyeX: 0.095, eyeY: 1.895 + up, eyeZ: 0.2, mouthY: 1.775 + up, mouthZ: 0.2, browY: 1.94 + up } }
  return { parts: [], skins: [{ geometry: joined('crew-golems', [[body, [0, 0, 0]]]), material: dyed(stones[look % 3], '#ffffff', '#ffffff') }, { geometry: cast('crew-golems', [[body, [0, 0, 0]]]), material: SHADE }], frame, scale: 1, palm: smith ? 0.17 : 0.13, front: smith ? 0.33 : guard ? 0.31 : 0.32 }
}
