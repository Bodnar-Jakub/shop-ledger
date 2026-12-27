import { Color } from 'three'
import type { ClassId } from '../sim/classes'
import fit from './people-fit.json'
import { type Frame, lerp } from './rig'
import { dice, type Look } from './looks'
import { outfit, shape, type Worn } from './wardrobe'

const HAIR = ['#2b1c13', '#4a2e1a', '#7a5230', '#5a4630', '#6e3018', '#8f6d3e', '#17120f', '#76623f', '#3a241a', '#5f3d24'], GREY = ['#7b776f', '#969085', '#625e58']
const FACES = Object.keys(fit.faces) as (keyof typeof fit.faces)[]
/** Irises in the picture: brown, dark brown, blue, grey, green, hazel, deep blue, sea green. */
const PALE = [0, 2, 3, 4, 5, 7, 1], DARK = [1, 1, 0, 5]
const paint = (hex: string, w = 0): number[] => { const c = new Color(hex); return [c.r, c.g, c.b, w] }

const CLOTH = ['#54384a', '#3a4e5a', '#634630', '#435235', '#693d37', '#3c3c55', '#6d5f3a', '#7a4a2e', '#2f5550', '#5c3f63', '#81683a', '#394a72', '#73323f', '#56613f', '#8a6f4e', '#4a5a66', '#7d5a52', '#5d6b52']
const LINEN = ['#cdbf9f', '#b9ab8d', '#d8cdb4', '#a89c86', '#c4b08a'], HOSE = ['#372c25', '#2f3036', '#43382b', '#3a3a2f', '#4a3a30', '#5a4a38', '#33393f'], BELTS = ['#3a2417', '#2a1a12', '#54351f', '#4a2a1c'], BOOTS = ['#3f2c1c', '#33241a', '#4d3322', '#241a18', '#5a3e28']
const DRESS: Record<ClassId, string[]> = {
  townsfolk: CLOTH, fighter: ['#5a2f2a', '#3f4753', '#5b4a34', '#6e3630'], ranger: ['#3c4f30', '#4a5230', '#4f4129', '#4c5a3a'], mage: ['#3b3470', '#5a2f66', '#26506a', '#5b2438', '#2c3d58'],
  artisan: ['#6b5a42', '#5a5f58', '#74543a', '#5d4a3f'], noble: ['#7a1f3a', '#1f4d6b', '#5b2a70', '#23503f', '#6d2a1e'], rogue: ['#2a2a34', '#35302a', '#2b3532', '#3a2c33'],
}
const CLOAKS = ['#4a3b2c', '#3a4438', '#3d3f4c', '#5a3a30', '#58503e', '#403244']

const CRIER = 77
/** What is worn, and its colours: cloth, trim, hose, belt, boots, apron or jerkin, cloak and hood, hat. */
interface Outfit { wear: string[]; hat: string; hair: boolean; dyes: string[]; long: boolean }
function clothes(kind: 'customer' | 'keeper' | 'hero', trade: ClassId, soft: boolean, look: number, one: <T>(list: readonly T[], n: number) => T, r: (n: number) => number): Outfit {
  const cloth = one(DRESS[trade], 25), other = one(CLOTH, 26), linen = one(LINEN, 27), hose = one(HOSE, 29), belt = one(BELTS, 30), boot = one(BOOTS, 28), cloak = one(CLOAKS, 31), hat = one(CLOTH, 32), maybe = (n: number, much: number, ...what: string[]) => (r(n) < much ? what : [])
  const make = (wear: string[], on: string, dyes: Partial<Record<'cloth' | 'trim' | 'hose' | 'belt' | 'boot' | 'over' | 'cloak' | 'hat', string>> = {}, long = false): Outfit => {
    // A bib lies on the shirt, never on a jerkin.
    if (wear.includes('apron')) wear = wear.filter(w => w !== 'vest')
    // And its own band is belt enough.
    if (wear.some(w => /apron/.test(w))) wear = wear.filter(w => w !== 'belt')
    const c = { cloth, trim: other, hose, belt, boot, over: other, cloak, hat, ...dyes }
    return { wear, hat: on, hair: on !== '' && on !== 'circlet', dyes: [c.cloth, c.trim, c.hose, c.belt, c.boot, c.over, c.cloak, c.hat], long }
  }
  const high = ['legs', 'boots', 'belt'], low = ['legs', 'shoes', 'belt'], gown = ['shoes', 'belt']
  if (kind === 'keeper') return make(['rolled', 'short', ...high, 'apron'], '', { cloth: '#6c2b27', trim: '#c9bd9f', hose: '#3a3029', belt: '#3a2417', boot: '#4a3020', over: '#b5a67f' })
  if (kind === 'hero') { const red = ['#7e2626', '#2a4a6b', '#3b5f3a'][look % 3]; return make(['tunic', 'short', 'legs', 'shoes', 'belt', 'armour', 'cloak', 'greatsword'], look % 3 === 1 ? '' : 'helm', { cloth: red, trim: '#c9a55a', cloak: red, hose: '#2c2b2e', boot: '#33241a' }) }
  // The crier, who wears the town's colours.
  if (look === CRIER && trade === 'townsfolk') return make(['tunic', 'mid', ...high, 'chain', 'halfcloak'], 'feathercap', { cloth: '#7c2a26', trim: '#c49a45', cloak: '#2b3a5a', hat: '#2b3a5a', hose: '#2e2a30', over: '#c49a45' })
  const n = Math.floor(r(23) * 60)
  switch (trade) {
    case 'fighter': return make(['tunic', 'short', ...low, 'plates', 'sword', ...maybe(33, 0.35, 'halfcloak')], n % 5 < 3 ? 'helmet' : '', { trim: cloth, cloak: one(['#5a2f2a', '#3f4753', '#4a3b2c'], 34) })
    case 'ranger': return make(['tunic', 'short', ...high, 'vest', 'quiver', 'pouch', n % 3 ? 'hoodup' : 'hood'], '', { over: one(['#4a3826', '#54422e', '#3c3a28'], 35), trim: cloth, cloak: one(['#34472b', '#414a2c', '#4a4128'], 36) })
    case 'mage': return make(['wide', 'long', ...gown, 'tome', 'amulet', ...maybe(33, 0.5, 'cloak')], n % 4 ? 'magehat' : '', { trim: one(['#b8923f', '#a9adb5', '#c7a75c'], 37), cloak: cloth, hat: cloth, over: cloth }, true)
    case 'artisan': return make([n % 3 ? 'rolled' : 'tunic', soft && n % 2 ? 'mid' : 'short', ...high, 'apron', 'hammer', ...maybe(33, 0.4, 'pouch')], n % 4 === 0 ? '' : soft ? 'kerchief' : n % 2 ? 'flatcap' : 'coif', { trim: cloth, over: one(['#6b4a30', '#7a5636', '#59402c'], 38), hat: n % 4 === 2 || soft ? linen : hat })
    case 'noble': return make([n % 2 ? 'wide' : 'tunic', soft || n % 3 === 0 ? 'long' : 'mid', ...(soft || n % 3 === 0 ? gown : low), 'fur', 'chain', ...maybe(33, 0.45, 'cloak')], n % 3 === 1 ? 'circlet' : soft && n % 3 === 2 ? 'veil' : 'feathercap', { trim: one(['#c49a45', '#d3c7a6', '#b88a3a'], 39), over: one(['#5e4a3a', '#8f8273', '#3c2f28', '#75614e'], 40), cloak: cloth, hat: soft && n % 3 === 2 ? '#dcd3bf' : cloth, hose: '#2b2830' }, soft || n % 3 === 0)
    case 'rogue': return make(['tunic', 'short', ...high, 'vest', 'daggers', ...(n % 3 ? ['hoodup', 'halfcloak'] : ['scarf']), 'pouch'], '', { over: one(['#2a211c', '#231f22', '#33261f'], 35), trim: cloth, cloak: one(['#26262e', '#2c2723', '#2a2f2c', '#3a2226'], 36), boot: '#241a18', hose: '#26262a' })
    default: {
      const poor = n % 7 === 0, trim = r(41) < 0.4 ? linen : other
      if (soft) {
        const dress = n % 6 < 5, hats = ['', '', 'kerchief', 'coif', 'veil', 'straw', '', 'kerchief'], hatted = hats[Math.floor(r(42) * hats.length)]
        return make([n % 4 === 1 ? 'rolled' : 'tunic', dress ? 'long' : 'mid', ...(dress ? gown : low), ...maybe(33, 0.38, n % 2 ? 'apron' : 'halfapron'), ...maybe(43, 0.3, 'vest'), ...maybe(44, 0.35, 'pouch'), ...maybe(45, 0.16, 'halfcloak')], hatted, { cloth: n % 4 === 1 ? linen : cloth, trim: n % 4 === 1 ? cloth : trim, hat: hatted === 'straw' ? hat : linen, over: r(33) < 0.38 ? linen : other }, dress)
      }
      const hats = ['', '', 'flatcap', 'felt', 'straw', 'coif', '', 'flatcap'], hood = r(46) < 0.18, long = n % 6 === 0, hatted = hood ? '' : hats[Math.floor(r(42) * hats.length)], sleeves = n % 4 === 1
      return make([sleeves ? 'rolled' : 'tunic', long ? 'mid' : 'short', ...(poor || n % 2 ? low : high), ...maybe(43, 0.4, 'vest'), ...maybe(44, 0.45, 'pouch'), ...maybe(33, 0.14, 'halfapron'), ...(hood ? ['hood'] : maybe(47, 0.12, 'scarf')), ...maybe(48, 0.12, 'backpack'), ...maybe(45, 0.12, 'halfcloak')], hatted, { cloth: sleeves ? linen : cloth, trim: sleeves ? (r(49) < 0.5 ? linen : cloth) : trim, hat: hatted === 'coif' ? linen : hat, over: r(33) < 0.14 ? linen : other })
    }
  }
}

export function human(look: number, kind: 'customer' | 'keeper' | 'hero', trade: ClassId, soft: boolean): Look {
  const r = dice(look), keeper = kind === 'keeper', one = <T>(list: readonly T[], n: number) => list[Math.floor(r(n) * list.length)], sex = soft ? 'f' : 'm'
  const id = keeper ? 'm00' : one(FACES.filter(f => f[0] === sex && f !== 'm00'), 44), face = fit.faces[id], old = /m03|m08|f03/.test(id), dark = /m04|f04|f08|m07/.test(id), stout = /m02|f02|f08/.test(id)
  // Strong arms for those who live by them, and a stout face on a stout body.
  const build = keeper ? '0' : stout ? '2' : kind === 'hero' || (/fighter|artisan/.test(trade) && r(50) < 0.6) || r(50) < 0.25 ? '1' : '0', body = `${sex}${build}` as 'm0', frame = { ...fit.bodies[body], face: face.face } as Frame
  const o = clothes(kind, trade, soft, look, one, r), hood = o.wear.includes('hoodup')
  const hair = keeper ? '#3a2417' : old ? one(GREY, 6) : dark ? one(['#17120f', '#1e1612'], 6) : one(HAIR, 6), tone = 0.92 + r(5) * 0.13, skin = one(face.skins, 45)
  const styles = (face.hair as string[]).filter(h => (soft || h !== 'bangs') && !(o.wear.some(w => /cloak|hood|scarf|backpack|quiver|greatsword|fur|plates/.test(w)) && /long01|ponytail|braid|double|french/.test(h))), behind = o.wear.some(w => /cloak|hood|scarf|backpack|quiver|greatsword|fur|plates/.test(w)), under = soft ? [behind ? 'bun' : 'long01', 'bun'] : ['short02', behind ? 'short02' : 'long01'], flat = o.hair || hood
  const style = keeper ? 'short02' : flat ? (styles.includes('bald') && r(22) < 0.4 ? 'bald' : hood || o.hat === 'coif' || o.hat === 'kerchief' ? under[soft ? 1 : 0] : under[r(22) < (soft ? 0.7 : 0.88) ? 0 : 1]) + '/hat' : styles.length ? one(styles, 22) : under[1]
  // Long beards do not go with what lies thick around the neck.
  const beards = (face.beards as string[]).filter(b => b !== 'long' || !o.wear.some(w => /hood|scarf|fur/.test(w)))
  const beard = keeper ? 'full' : beards.length && r(19) < 0.6 ? one(beards, 24) : ''
  const dress = (low: boolean): Worn[] => [
    shape('people', `head/${id}`, low), shape('people', `eyes/${id}`, low), outfit('people', [`fuzz/${id}`, `hair/${id}/${style}`, ...(beard ? [`beard/${id}/${beard}`] : [])], low), shape('people', `${o.wear.includes('rolled') ? 'hands' : 'wrists'}/${body}`, low),
    outfit('people-wear', [...o.wear.map(w => `${body}/${w}`), ...(o.hat ? [`${o.hat === 'veil' ? body : sex}/${o.hat}`] : [])], low),
  ].filter(x => x !== null)
  const dyes = [[tone, tone * lerp(0.98, 1.01, r(7)), tone, skin], paint(hair), [one(dark ? DARK : PALE, 20), 0, 0, 0], [soft ? 0 : beard ? 0.5 : r(21), 0, 0, 0], ...o.dyes.map(d => paint(d))]
  return { parts: [], dress, dyes, frame, scale: keeper ? 1 : 0.94 + r(1) * 0.1, palm: 0.022, front: build === '2' ? 0.21 : 0.15, long: o.long }
}
