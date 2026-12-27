import { BufferAttribute, BufferGeometry, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, Matrix3, Matrix4, Quaternion, RepeatWrapping, RGBAFormat, SRGBColorSpace, Texture, Vector3 } from 'three'
import index from './gfx-index.json'

// The surfaces and models made in Blender and from scans, all in public/gfx. `loadGfx` fetches them before anything is drawn;
// tests read models straight from the disk when they are first asked for.

export type MatName = keyof typeof index.mats
export const MATS = Object.keys(index.mats) as MatName[]
const place = new Map<string, number>(MATS.map((n, i) => [n, i]))
/** Which layer of the shared texture array a surface is. */
export const layerOf = (name: string): number => { const i = place.get(name); if (i === undefined) throw new Error(`No surface called ${name}`); return i }
/** How many metres one repeat covers, and its average colour in linear light. */
export const matOf = (name: string): { metres: number; mean: number[] } => index.mats[name as MatName]

const BASE = './gfx/'
const files = new Map<string, ArrayBuffer>()
const pictures = new Map<string, Texture>()
type Disk = { readFileSync(p: string): Uint8Array }
const disk = (): Disk | undefined => (globalThis as { process?: { getBuiltinModule?(n: string): Disk } }).process?.getBuiltinModule?.('node:fs')

const blank = (srgb: boolean) => {
  const t = new DataArrayTexture(new Uint8Array(4 * MATS.length).fill(128), 1, 1, MATS.length)
  t.format = RGBAFormat
  t.wrapS = t.wrapT = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  if (srgb) t.colorSpace = SRGBColorSpace
  return t
}
/** Every surface, one per layer: colour with corner shade in alpha; and relief x, relief y, roughness, metal. */
export const SKINS = blank(true), BUMPS = blank(false)
let fine = 0

async function pixels(url: string, size: number, high = size): Promise<Uint8ClampedArray> {
  const got = await fetch(url)
  if (!got.ok && got.status) throw new Error(`${url}: ${got.status}`)
  const bitmap = await createImageBitmap(await got.blob(), { resizeWidth: size, resizeHeight: high, resizeQuality: 'high', colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' })
  const g = new OffscreenCanvas(size, high).getContext('2d', { willReadFrequently: true })!
  g.drawImage(bitmap, 0, 0)
  bitmap.close()
  return g.getImageData(0, 0, size, high).data
}
/** Loads the surfaces at a size. Asking for no more than is there does nothing, so quality can be raised at any time. */
export async function sharpen(size: number, progress: (part: number) => void = () => {}): Promise<void> {
  if (size <= fine) return
  fine = size
  const layer = size * size * 4, skin = new Uint8Array(layer * MATS.length), bump = new Uint8Array(layer * MATS.length)
  let done = 0
  await Promise.all(MATS.map(async (name, i) => {
    const [c, d, m] = await Promise.all(['c', 'd', 'm'].map(k => pixels(`${BASE}mat/${name}.${k}.webp`, size)))
    for (let p = 0, to = i * layer; p < layer; p += 4, to += 4) {
      skin[to] = c[p]; skin[to + 1] = c[p + 1]; skin[to + 2] = c[p + 2]; skin[to + 3] = m[p]
      bump[to] = d[p]; bump[to + 1] = d[p + 1]; bump[to + 2] = d[p + 2]; bump[to + 3] = m[p + 2]
    }
    progress(++done / MATS.length)
  }))
  if (size !== fine) return
  await Promise.all(others.map(f => f(size)))
  for (const [t, data] of [[SKINS, skin], [BUMPS, bump]] as const) { t.dispose(); t.image = { data, width: size, height: size, depth: MATS.length }; t.needsUpdate = true }
}

const others: ((size: number) => Promise<void>)[] = []
/** Pictures of someone's own that come in the same sizes: `load` is called whenever sharper ones are wanted, and `pictured` waits for it. */
export function alongside(load: (size: number) => Promise<void>): void { others.push(load); if (fine) waiting.add(load(fine).catch(e => console.warn(e))) }
/** The pixels of one picture, the lowest row first. */
export async function pixelsOf(path: string, w: number, h: number): Promise<Uint8ClampedArray> { return pixels(BASE + path, w, h) }

/** How light bounces about, from tools/gfx/light.ts. Without it there is only an even glimmer. */
export let bounced: ArrayBuffer | null = null
/** Fetches every model, the surfaces, and the single pictures in `also` (paths under public/gfx). */
export async function loadGfx(size: number, progress: (part: number) => void = () => {}): Promise<void> {
  let models = 0, mats = 0
  const tell = () => progress(models * 0.5 + mats * 0.5)
  await Promise.all([
    ...index.models.map(async n => { files.set(n, await (await fetch(`${BASE}models/${n}.glb`)).arrayBuffer()); models += 1 / index.models.length; tell() }),
    sharpen(size, p => { mats = p; tell() }),
    fetch(`${BASE}light.bin`).then(async r => { if (r.ok || !r.status) bounced = await r.arrayBuffer() }).catch(() => {}),
  ])
  // Opened now, one at a time so that the bar keeps moving, or the first goblin of the day would stall the picture.
  for (const n of index.models) { pieces(n); await new Promise(r => setTimeout(r)) }
}
/** A single picture from public/gfx, for things that need one of their own. It fills in once it has been fetched. */
export function picture(path: string, srgb = false): Texture {
  const key = `${path} ${srgb}`
  let t = pictures.get(key)
  if (!t) {
    const made = (t = new Texture())
    made.wrapS = made.wrapT = RepeatWrapping
    made.anisotropy = 8
    if (srgb) made.colorSpace = SRGBColorSpace
    if (typeof document !== 'undefined') { const im = new Image(); im.onload = () => { made.image = im; made.needsUpdate = true }; im.src = BASE + path; waiting.add(im.decode().catch(() => {})) }
    pictures.set(key, made)
  }
  return t
}
const waiting = new Set<Promise<unknown>>()
/** Resolves once every picture asked for so far is there. */
export const pictured = async (): Promise<void> => { await Promise.all(waiting) }

interface Node { name?: string; mesh?: number; children?: number[]; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; skin?: number }
interface Gltf { nodes: Node[]; meshes: { primitives: { attributes: Record<string, number>; indices?: number; material?: number }[] }[]; materials?: { name: string }[]; skins?: { joints: number[] }[]; accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean }[]; bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[]; scenes: { nodes: number[] }[] }
/** One piece of a model: a shape with one material, in the place it has in its file. */
export interface Piece { node: string; material: string; geometry: BufferGeometry; /** Names of the bones that `skinIndex` counts, for a shape with bones. */ joints?: string[] }
const opened = new Map<string, Piece[]>()
const WIDE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
const AS: Record<number, [new (b: ArrayBuffer) => ArrayLike<number>, number, number]> = { 5120: [Int8Array, 1, 127], 5121: [Uint8Array, 1, 255], 5122: [Int16Array, 2, 32767], 5123: [Uint16Array, 2, 65535], 5125: [Uint32Array, 4, 1], 5126: [Float32Array, 4, 1] }
const NAMED: Record<string, string> = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', TEXCOORD_1: 'uv1', COLOR_0: 'color', JOINTS_0: 'skinIndex', WEIGHTS_0: 'skinWeight' }

/** Opens a plain GLB, as Blender writes it: no compression, no pictures. */
function parse(file: ArrayBuffer): Piece[] {
  const v = new DataView(file), long = v.getUint32(12, true), g = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, long))) as Gltf, bin = 28 + long, out: Piece[] = []
  const read = (n: number): { array: Float32Array | Uint32Array; size: number } => {
    const a = g.accessors[n], b = g.bufferViews[a.bufferView], size = WIDE[a.type], [Kind, bytes, top] = AS[a.componentType], step = b.byteStride ?? size * bytes, from = bin + (b.byteOffset ?? 0) + (a.byteOffset ?? 0)
    const array = a.componentType === 5126 || a.normalized ? new Float32Array(a.count * size) : new Uint32Array(a.count * size)
    const raw = new Kind(file.slice(from, from + (a.count - 1) * step + size * bytes)), hop = step / bytes
    for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) array[i * size + k] = a.normalized ? Math.max(-1, raw[i * hop + k] / top) : raw[i * hop + k]
    return { array, size }
  }
  const walk = (i: number, above: Matrix4) => {
    const n = g.nodes[i], m = new Matrix4()
    if (n.matrix) m.fromArray(n.matrix)
    else m.compose(new Vector3(...(n.translation ?? [0, 0, 0])), new Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new Vector3(...(n.scale ?? [1, 1, 1])))
    m.premultiply(above)
    if (n.mesh !== undefined) for (const p of g.meshes[n.mesh].primitives) {
      const geometry = new BufferGeometry()
      for (const [from, to] of Object.entries(NAMED)) if (p.attributes[from] !== undefined) { const { array, size } = read(p.attributes[from]); if (to.startsWith('uv')) for (let k = 1; k < array.length; k += 2) array[k] = 1 - array[k]; geometry.setAttribute(to, new BufferAttribute(to === 'skinIndex' ? new Uint16Array(array) : array, size)) }
      if (p.indices !== undefined) geometry.setIndex(new BufferAttribute(read(p.indices).array as Uint32Array, 1))
      if (n.skin === undefined) { geometry.applyMatrix4(m); if (new Matrix3().setFromMatrix4(m).determinant() < 0) { const at = geometry.index!; for (let k = 0; k < at.count; k += 3) { const q = at.getX(k); at.setX(k, at.getX(k + 1)); at.setX(k + 1, q) } } }
      out.push({ node: n.name ?? '', material: g.materials?.[p.material ?? 0]?.name.replace(/\.\d+$/, '') ?? 'plain', geometry, joints: n.skin === undefined ? undefined : g.skins![n.skin].joints.map(j => g.nodes[j].name ?? '') })
    }
    for (const c of n.children ?? []) walk(c, m)
  }
  for (const i of g.scenes[0].nodes) walk(i, new Matrix4())
  return out
}
/** Everything in one model file, by node and material. */
export function pieces(file: string): Piece[] {
  let all = opened.get(file)
  if (!all) {
    let data = files.get(file)
    if (!data) { const raw = disk()?.readFileSync(`public/gfx/models/${file}.glb`); if (!raw) throw new Error(`Model ${file} was not loaded`); data = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer }
    opened.set(file, (all = parse(data)))
    files.delete(file)
  }
  return all
}
