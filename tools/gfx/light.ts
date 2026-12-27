// Works out how light bounces about the shop, the yard, the street and the market, and writes public/gfx/light.bin:
//   npx tsx tools/gfx/light.ts
// Needed again after walls, lamps' places or big furniture move (src/sim/layout.ts, src/three/lamps.ts). Strength and colour of lamps can change without it.
// Rays go out from every point of a grid and hit the plain boxes of the layout; what they hit is lit by one lamp at a time, over four bounces.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BARRELS, BENCH, BOARD, COOP, COUNTER, EAST, FENCES, FLOOR, FORGE, FRONT, MARKET_FENCES, RACK, type Rect, RIVAL_COUNTER, RIVAL_FRONT, RIVAL_SHOP, RIVAL_WALLS, SHELVES, shelfRect, STOREROOM, WALLS, WORKSHOP } from '../../src/sim/layout'
import { FIRE_LAMP, GRID, LAMPS, MOON_WAY, OFF, REACH, SOURCES } from '../../src/three/lamps'

const HIGH = 3.4, RAYS = 160, BOUNCES = 4
type Rgb = [number, number, number]
const BOARDS: Rgb = [0.22, 0.14, 0.085], WALL: Rgb = [0.42, 0.35, 0.26], STONE: Rgb = [0.27, 0.235, 0.195], CEILING: Rgb = [0.13, 0.085, 0.052], EARTH: Rgb = [0.13, 0.105, 0.08], COBBLE: Rgb = [0.19, 0.175, 0.16], WOOD: Rgb = [0.24, 0.145, 0.08], ROOF: Rgb = [0.09, 0.075, 0.07]
const boxes: number[] = [], paint: number[] = []
const put = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: Rgb) => { boxes.push(x0, y0, z0, x1, y1, z1); paint.push(...c) }
const stand = (r: Rect, y0: number, y1: number, c: Rgb) => put(r.x0, r.x1, y0, y1, r.z0, r.z1, c)
// Ground, ceilings and roofs.
put(-30, 52, -0.6, -0.02, FRONT, 30, COBBLE); put(-30, 52, -0.6, -0.02, -30, FRONT, EARTH)
stand(FLOOR, -0.02, 0, BOARDS); stand(STOREROOM, -0.02, 0, STONE); stand(WORKSHOP, -0.02, 0, STONE); stand(RIVAL_SHOP, -0.02, 0, BOARDS)
for (const r of [FLOOR, STOREROOM, WORKSHOP, RIVAL_SHOP]) { stand(r, HIGH, HIGH + 0.25, CEILING); put(r.x0 - 0.6, r.x1 + 0.6, HIGH + 0.25, HIGH + 0.9, r.z0 - 0.6, r.z1 + 0.6, ROOF); put(r.x0 - 0.4, r.x1 + 0.4, HIGH + 0.9, HIGH + 2.2, (r.z0 + r.z1) / 2 - 1.5, (r.z0 + r.z1) / 2 + 1.5, ROOF) }
for (const r of WALLS) stand(r, 0, HIGH, r.z1 < -4.2 || r.z0 < -8 || r.x0 < -6.05 ? STONE : WALL)
for (const r of RIVAL_WALLS) stand(r, 0, HIGH, WALL)
// Over the doorways.
for (const [x0, x1, z] of [[-2.8, -1.2, FRONT], [-1, 0.4, -4], [5.9, 7.3, -4]]) put(x0, x1, 2.3, HIGH, z - 0.15, z + 0.15, WOOD)
for (const [x, z0, z1] of [[1, -7.2, -5.8], [-6, -7.1, -5.7]]) put(x - 0.15, x + 0.15, 2.3, HIGH, z0, z1, WOOD)
put(RIVAL_FRONT[0], RIVAL_FRONT[1], 2.6, HIGH, FRONT - 0.15, FRONT + 0.15, WOOD)
for (const r of [...FENCES, ...MARKET_FENCES]) stand(r, 0, r.z0 > FRONT + 3 ? 0.55 : 1.55, r.z0 > FRONT + 3 ? STONE : WOOD)
// Furniture.
const boards = (r: Rect, heights: number[], back: 'x0' | 'x1' | 'z0' | 'z1', sides = true) => {
  const top = heights.at(-1)!, wide = back[0] === 'z'
  for (const y of heights) stand(r, y - 0.04, y, WOOD)
  const t = 0.04, far = back[1] === '0' ? r[back] : r[back] - t
  if (wide) put(r.x0, r.x1, 0, top, far, far + t, WOOD); else put(far, far + t, 0, top, r.z0, r.z1, WOOD)
  if (sides) for (const s of [0, 1]) { if (wide) { const x = s ? r.x1 - t : r.x0; put(x, x + t, 0, top, r.z0, r.z1, WOOD) } else { const z = s ? r.z1 - t : r.z0; put(r.x0, r.x1, 0, top, z, z + t, WOOD) } }
}
for (const p of SHELVES) boards(shelfRect(p), [0.3, 0.96, 1.62, 2.25], p.dx ? (p.dx > 0 ? 'x0' : 'x1') : p.dz > 0 ? 'z0' : 'z1')
boards(RACK, [0.3, 1, 1.7], 'z0', false)
stand(COUNTER, 0, 1, WOOD); stand(FORGE, 0, 0.95, STONE); stand(BENCH, 0.82, 0.92, WOOD); stand(COOP, 0, 0.9, WOOD); stand(RIVAL_COUNTER, 0, 1, WOOD); stand(BOARD, 1, 2.1, WOOD)
for (const [x, z] of BARRELS) put(x - 0.26, x + 0.26, 0, 0.85, z - 0.26, z + 0.26, WOOD)
// The houses across the street, as town.ts places them.
for (let i = 0; i < 12; i++) { const h = 3.7 + ((i * 37) % 5) * 0.55, w = 4.6 + ((i * 13) % 3) * 0.5, x = -20 + i * 5.9, z = FRONT + 7.4 + (i % 3) * 0.5; put(x - w / 2, x + w / 2, 0, h, z, z + 4.5, WALL); put(x - w / 2, x + w / 2, h, h + 1.6, z + 1, z + 3.5, ROOF) }
const B = new Float64Array(boxes), N = B.length / 6

let hitBox = -1, hitFace = 0
/** The nearest box along a ray, its distance, and the side it was hit on: 0-5 for -x +x -y +y -z +z. */
function cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, limit: number): number {
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz
  let best = limit
  hitBox = -1
  for (let i = 0, k = 0; i < N; i++, k += 6) {
    let a = (B[k] - ox) * ix, b = (B[k + 3] - ox) * ix, f = dx > 0 ? 0 : 1
    let near = a < b ? a : b, far = a < b ? b : a
    a = (B[k + 1] - oy) * iy; b = (B[k + 4] - oy) * iy
    if (a > b) { const t = a; a = b; b = t }
    if (a > near) { near = a; f = dy > 0 ? 2 : 3 }
    if (b < far) far = b
    if (near > far) continue
    a = (B[k + 2] - oz) * iz; b = (B[k + 5] - oz) * iz
    if (a > b) { const t = a; a = b; b = t }
    if (a > near) { near = a; f = dz > 0 ? 4 : 5 }
    if (b < far) far = b
    if (near > far || near < 1e-4 || near >= best) continue
    best = near; hitBox = i; hitFace = f
  }
  return best
}
const blocked = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number) => cast(ox, oy, oz, dx, dy, dz, far) < far

const [nx, ny, nz] = GRID.count, [sx, sy, sz] = GRID.step, P = nx * ny * nz
const dead = new Uint8Array(P), hits = P * RAYS
const hx = new Float32Array(hits), hy = new Float32Array(hits), hz = new Float32Array(hits), hf = new Int8Array(hits).fill(-1), hb = new Int16Array(hits), way = new Float32Array(RAYS * 3)
for (let i = 0; i < RAYS; i++) { const y = 1 - (2 * (i + 0.5)) / RAYS, r = Math.sqrt(1 - y * y), a = i * 2.399963; way.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3) }
const spot = (p: number) => [GRID.x + (p % nx) * sx, GRID.y + (Math.floor(p / nx) % ny) * sy, GRID.z + Math.floor(p / (nx * ny)) * sz]
/** Each point turns the rays its own way, about its height. */
const turned = new Float32Array(P)
let from = Date.now()
for (let p = 0; p < P; p++) {
  const [x, y, z] = spot(p), a = (turned[p] = ((p * 0.61803) % 1) * 6.2832), c = Math.cos(a), s = Math.sin(a)
  for (let k = 0; k < B.length; k += 6) if (x > B[k] && x < B[k + 3] && y > B[k + 1] && y < B[k + 4] && z > B[k + 2] && z < B[k + 5]) dead[p] = 1
  if (dead[p]) continue
  for (let i = 0; i < RAYS; i++) {
    const dx = way[i * 3] * c - way[i * 3 + 2] * s, dy = way[i * 3 + 1], dz = way[i * 3] * s + way[i * 3 + 2] * c, t = cast(x, y, z, dx, dy, dz, 60), h = p * RAYS + i
    if (hitBox < 0) continue
    hx[h] = x + dx * t; hy[h] = y + dy * t; hz[h] = z + dz * t; hf[h] = hitFace; hb[h] = hitBox
  }
}
console.log('rays', Date.now() - from)

const DIR = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]]
const eight = new Float32Array(12)
/** Bounced light known so far, looked up as the game does: between eight points, a little off the surface. */
function look(v: Float32Array, x: number, y: number, z: number, f: number, out: number[]): void {
  const d = DIR[f], q = [(x + d[0] * OFF - GRID.x) / sx, (y + d[1] * OFF - GRID.y) / sy, (z + d[2] * OFF - GRID.z) / sz], top = [nx - 1, ny - 1, nz - 1]
  const i = q.map((a, k) => Math.min(top[k] - 1, Math.max(0, Math.floor(a)))), w = q.map((a, k) => Math.min(1, Math.max(0, a - i[k])))
  eight.fill(0)
  for (let k = 0; k < 8; k++) {
    const a = k & 1, b = (k >> 1) & 1, c = k >> 2, m = (a ? w[0] : 1 - w[0]) * (b ? w[1] : 1 - w[1]) * (c ? w[2] : 1 - w[2]), at = (i[0] + a + nx * (i[1] + b + ny * (i[2] + c))) * 12
    if (m) for (let n = 0; n < 12; n++) eight[n] += v[at + n] * m
  }
  for (let n = 0; n < 3; n++) out[n] = Math.max(0, eight[n] + eight[3 + n] * d[0] + eight[6 + n] * d[1] + eight[9 + n] * d[2])
}
/** Points inside walls take after their neighbours, so that nothing dark bleeds out of the walls. */
function heal(v: Float32Array): void {
  const known = dead.map(d => (d ? 0 : 1))
  for (let round = 0; round < 3; round++) {
    const now = known.slice()
    for (let p = 0; p < P; p++) {
      if (known[p]) continue
      const x = p % nx, y = Math.floor(p / nx) % ny, z = Math.floor(p / (nx * ny)), sum = new Float32Array(12)
      let n = 0
      for (const [a, b, c] of DIR) { const X = x + a, Y = y + b, Z = z + c, q = X + nx * (Y + ny * Z); if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz || !known[q]) continue; n++; for (let k = 0; k < 12; k++) sum[k] += v[q * 12 + k] }
      if (n) { for (let k = 0; k < 12; k++) v[p * 12 + k] = sum[k] / n; now[p] = 1 }
    }
    known.set(now)
  }
}
const fade = (d: number) => (1 / Math.max(d * d, 0.01)) * Math.max(0, 1 - (d / REACH) ** 4) ** 2
const PANES: [x0: number, x1: number, z0: number, z1: number][] = [...[1.2, 4, 6.8].map((x): [number, number, number, number] => [x - 0.62, x + 0.62, FRONT, FRONT]), ...[0.9, 4.4].map((z): [number, number, number, number] => [EAST, EAST, z - 0.62, z + 0.62])]
const pane = (h: number, inside: boolean) => hy[h] > 1.42 && hy[h] < 2.5 && PANES.some(([x0, x1, z0, z1]) => (z0 === z1 ? hx[h] > x0 && hx[h] < x1 && Math.abs(hz[h] - (FRONT + (inside ? -0.15 : 0.15))) < 0.02 && hf[h] === (inside ? 4 : 5) : hz[h] > z0 && hz[h] < z1 && Math.abs(hx[h] - (EAST + (inside ? -0.15 : 0.15))) < 0.02 && hf[h] === (inside ? 0 : 1)))

/** Light of one source of strength one, white, everywhere: for each point three colours level, then along x, y and z. */
function bake(source: string | number): Float32Array {
  const lit = new Float32Array(hits), glow = new Float32Array(hits), lamp = typeof source === 'number' ? LAMPS[source].at : source === 'fire' ? FIRE_LAMP : null
  for (let h = 0; h < hits; h++) {
    const f = hf[h]
    if (f < 0) { if (source === 'sky' && !dead[(h / RAYS) | 0]) glow[h] = 1; continue }
    const n = DIR[f], x = hx[h] + n[0] * 0.004, y = hy[h] + n[1] * 0.004, z = hz[h] + n[2] * 0.004
    if (lamp) {
      const a = lamp[0] - x, b = lamp[1] - y, c = lamp[2] - z, d = Math.hypot(a, b, c), cos = (a * n[0] + b * n[1] + c * n[2]) / d
      if (cos > 0 && d < REACH && !blocked(x, y, z, a / d, b / d, c / d, d - 0.05)) lit[h] = fade(d) * cos
    } else if (source === 'moon') {
      const cos = MOON_WAY[0] * n[0] + MOON_WAY[1] * n[1] + MOON_WAY[2] * n[2]
      if (cos > 0 && !blocked(x, y, z, MOON_WAY[0], MOON_WAY[1], MOON_WAY[2], 60)) lit[h] = cos
    } else if (source === 'cold' && pane(h, true)) glow[h] = 1
    else if (source === 'warm' && pane(h, false)) glow[h] = 1
  }
  let v = new Float32Array(P * 12)
  const e = [0, 0, 0]
  for (let round = 0; round < BOUNCES; round++) {
    const next = new Float32Array(P * 12)
    for (let p = 0; p < P; p++) {
      if (dead[p]) continue
      const a = turned[p], c = Math.cos(a), s = Math.sin(a), to = p * 12
      for (let i = 0; i < RAYS; i++) {
        const h = p * RAYS + i, f = hf[h]
        if (f < 0 && !glow[h]) continue
        if (f >= 0) { if (round) look(v, hx[h], hy[h], hz[h], f, e); else e[0] = e[1] = e[2] = 0 }
        const dx = way[i * 3] * c - way[i * 3 + 2] * s, dy = way[i * 3 + 1], dz = way[i * 3] * s + way[i * 3 + 2] * c
        for (let k = 0; k < 3; k++) {
          const L = glow[h] + (f < 0 ? 0 : ((lit[h] + e[k]) * paint[hb[h] * 3 + k]) / Math.PI), m = (L * 4 * Math.PI) / RAYS
          if (!L) continue
          next[to + k] += m * 0.25; next[to + 3 + k] += m * 0.5 * dx; next[to + 6 + k] += m * 0.5 * dy; next[to + 9 + k] += m * 0.5 * dz
        }
      }
    }
    heal(next)
    v = next
  }
  // The fire across the street has no lamp of its own, so what comes straight from it is in here too.
  if (source === 'fire') for (let p = 0; p < P; p++) {
    const [x, y, z] = spot(p), a = FIRE_LAMP[0] - x, b = FIRE_LAMP[1] - y, c = FIRE_LAMP[2] - z, d = Math.max(0.5, Math.hypot(a, b, c))
    if (dead[p] || blocked(x, y, z, a / d, b / d, c / d, d - 0.05)) continue
    const E = fade(d)
    for (let k = 0; k < 3; k++) { v[p * 12 + k] += E * 0.25; v[p * 12 + 3 + k] += (E * 0.5 * a) / d; v[p * 12 + 6 + k] += (E * 0.5 * b) / d; v[p * 12 + 9 + k] += (E * 0.5 * c) / d }
  }
  return v
}

// Kept as small numbers: only the part of the grid a source reaches, as bytes, each point against its own strength.
const parts: Buffer[] = [], list: { from: number[]; size: number[]; top: number }[] = []
for (const source of [...LAMPS.keys(), ...SOURCES]) {
  from = Date.now()
  const v = bake(source)
  let most = 0
  for (let p = 0; p < P; p++) for (let k = 0; k < 3; k++) most = Math.max(most, v[p * 12 + k])
  const lo = [nx, ny, nz], hi = [0, 0, 0]
  for (let p = 0; p < P; p++) if (Math.max(v[p * 12], v[p * 12 + 1], v[p * 12 + 2]) > most * 0.0008) [p % nx, Math.floor(p / nx) % ny, Math.floor(p / (nx * ny))].forEach((c, i) => { lo[i] = Math.min(lo[i], c); hi[i] = Math.max(hi[i], c) })
  const size = hi.map((h, i) => h - lo[i] + 1), data = Buffer.alloc(size[0] * size[1] * size[2] * 12)
  let to = 0
  for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) {
    const at = (x + nx * (y + ny * z)) * 12
    // Level light as its fourth root, slopes as a share of it.
    for (let k = 0; k < 3; k++) { data[to + k] = Math.round((v[at + k] / most) ** 0.25 * 255); for (let d = 1; d < 4; d++) data[to + d * 3 + k] = Math.round(Math.min(1, Math.max(-1, v[at + d * 3 + k] / (2 * v[at + k] + 1e-12))) * 127 + 128) }
    to += 12
  }
  list.push({ from: lo, size, top: most })
  parts.push(data)
  console.log(source, Date.now() - from, 'ms', size.join('x'), 'most', most.toFixed(3))
}
const head = Buffer.from(JSON.stringify(list)), pad = Buffer.alloc((4 - (head.length % 4)) % 4, 32), size = Buffer.alloc(4)
size.writeUInt32LE(head.length + pad.length)
const file = Buffer.concat([size, head, pad, ...parts])
writeFileSync(join(import.meta.dirname, '../../public/gfx/light.bin'), file)
console.log('light.bin', Math.round(file.length / 1024), 'KB')
