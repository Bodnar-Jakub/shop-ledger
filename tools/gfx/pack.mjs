// Stores the models in fewer bytes: directions, shades and weights as 16-bit numbers instead of 32, indexes in 16 bits wherever they fit.
//   node tools/gfx/pack.mjs [file.glb ...]    Without names: every model. Running it again changes nothing.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const DIR = 'public/gfx/models/', WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
const AS = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 1], 5126: [Float32Array, 1] }
const names = process.argv.slice(2)
let before = 0, after = 0
for (const name of names.length ? names : readdirSync(DIR).filter(n => n.endsWith('.glb'))) {
  const file = readFileSync(DIR + name), long = file.readUInt32LE(12), g = JSON.parse(file.subarray(20, 20 + long).toString()), from = 28 + long
  const role = new Map()
  for (const m of g.meshes) for (const p of m.primitives) { for (const [k, a] of Object.entries(p.attributes)) role.set(a, k); if (p.indices !== undefined) role.set(p.indices, 'INDEX') }
  const parts = [], views = []
  let at = 0
  g.accessors.forEach((a, i) => {
    const v = g.bufferViews[a.bufferView], n = WIDE[a.type], [Kind, top] = AS[a.componentType], b = Kind.BYTES_PER_ELEMENT, step = (v.byteStride ?? n * b) / b, k = role.get(i) ?? ''
    const start = from + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), raw = new Kind(file.buffer.slice(file.byteOffset + start, file.byteOffset + start + ((a.count - 1) * step + n) * b))
    let to = a.componentType
    const most = () => { let hi = 0, lo = 0; for (let j = 0; j < a.count; j++) for (let c = 0; c < n; c++) { const x = raw[j * step + c]; if (x > hi) hi = x; if (x < lo) lo = x } return [lo, hi] }
    if (to === 5126 && k === 'NORMAL') to = 5122
    else if (to === 5126 && (k.startsWith('COLOR') || k.startsWith('WEIGHTS'))) { const [lo, hi] = most(); if (lo >= 0 && hi <= 1) to = 5123 }
    else if (to === 5125 && k === 'INDEX' && most()[1] < 65535) to = 5123
    const [Out, full] = AS[to], o = Out.BYTES_PER_ELEMENT, row = k === 'INDEX' ? n * o : Math.ceil((n * o) / 4) * 4, out = new Out((a.count * row) / o), changed = to !== a.componentType
    for (let j = 0; j < a.count; j++) for (let c = 0; c < n; c++) { const x = raw[j * step + c]; out[j * (row / o) + c] = changed && k !== 'INDEX' ? Math.round(Math.max(-1, Math.min(1, x)) * full) : x }
    if (changed) { a.componentType = to; if (k !== 'INDEX') a.normalized = true; delete a.min; delete a.max }
    delete a.byteOffset
    a.bufferView = views.length
    views.push({ buffer: 0, byteOffset: at, byteLength: out.byteLength, ...(k && k !== 'INDEX' ? { byteStride: row } : {}) })
    const bytes = Buffer.from(out.buffer), pad = (4 - (bytes.length % 4)) % 4
    parts.push(bytes, Buffer.alloc(pad)); at += bytes.length + pad
  })
  if (g.images?.length) throw new Error(`${name} holds pictures, which this would lose`)
  g.bufferViews = views; g.buffers = [{ byteLength: at }]
  let json = Buffer.from(JSON.stringify(g)); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)])
  const head = Buffer.alloc(20), mid = Buffer.alloc(8), all = 28 + json.length + at
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(all, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16)
  mid.writeUInt32LE(at, 0); mid.write('BIN\0', 4)
  before += file.length; after += Math.min(all, file.length)
  if (all >= file.length) { console.log(name, 'is as small as it gets'); continue }
  writeFileSync(DIR + name, Buffer.concat([head, json, mid, ...parts]))
  console.log(name, (file.length / 1e6).toFixed(1), '->', (all / 1e6).toFixed(1), 'MB')
}
console.log('all', (before / 1e6).toFixed(0), '->', (after / 1e6).toFixed(0), 'MB')
