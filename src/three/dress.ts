import { Color } from 'three'
import type { ClassId } from '../sim/classes'
import fit from './people-fit.json'
import { type Frame, lerp } from './rig'
import { dice, type Look } from './looks'
import { shape, type Worn } from './wardrobe'

const HAIR = ['#2b1c13', '#4a2e1a', '#7a5230', '#5a4630', '#6e3018', '#a88350', '#17120f', '#8f7a5a', '#3a241a', '#5f3d24'], GREY = ['#8a867e', '#b5afa3', '#6f6b65']
const FACES = Object.keys(fit.faces) as (keyof typeof fit.faces)[]
/** Irises in the picture: brown, dark brown, blue, grey, green, hazel, deep blue, sea green. */
const PALE = [0, 2, 3, 4, 5, 7, 1], DARK = [1, 1, 0, 5]
const paint = (hex: string, w = 0): number[] => { const c = new Color(hex); return [c.r, c.g, c.b, w] }

export function human(look: number, kind: 'customer' | 'keeper' | 'hero', trade: ClassId, soft: boolean): Look {
  const r = dice(look), keeper = kind === 'keeper', one = <T>(list: readonly T[], n: number) => list[Math.floor(r(n) * list.length)], sex = soft ? 'f' : 'm'
  const id = keeper ? 'm00' : one(FACES.filter(f => f[0] === sex && f !== 'm00'), 44), face = fit.faces[id], old = /m03|m08|f03/.test(id), dark = /m04|f04|f08|m07/.test(id)
  const body = `${sex}0` as 'm0', frame = { ...fit.bodies[body], face: face.face } as Frame
  const hair = keeper ? '#3a2417' : old ? one(GREY, 6) : dark ? one(['#17120f', '#1e1612'], 6) : one(HAIR, 6), tone = 0.92 + r(5) * 0.13, skin = one(face.skins, 45)
  const style = keeper ? 'short02' : one(face.hair, 22), beard = keeper ? 'full' : (face.beards as string[]).length && r(19) < 0.6 ? one(face.beards as string[], 24) : ''
  const dress = (low: boolean): Worn[] => [shape('people', `head/${id}`, low), shape('people', `eyes/${id}`, low), shape('people', `fuzz/${id}`, low), shape('people', `hair/${id}/${style}`, low), beard ? shape('people', `beard/${id}/${beard}`, low) : null, shape('people', `hands/${sex}`, low)].filter(x => x !== null)
  const dyes = [[tone, tone * lerp(0.98, 1.01, r(7)), tone, skin], paint(hair), [one(dark ? DARK : PALE, 20), 0, 0, 0], [soft ? 0 : beard ? 0.5 : r(21), 0, 0, 0]]
  return { parts: [], dress, dyes, frame, scale: keeper ? 1 : 0.94 + r(1) * 0.1, palm: 0.022, front: 0.13, long: false }
}
