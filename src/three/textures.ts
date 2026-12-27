import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three'

function noise(seed: number) { return () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff } }
const shade = (h: number, s: number, l: number, a = 1) => `hsl(${h} ${s}% ${l}% / ${a})`
const grey = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`
const canvas = (size: number) => { const c = document.createElement('canvas'); c.width = c.height = size; return c.getContext('2d', { willReadFrequently: true })! }
function texture(g: CanvasRenderingContext2D, colour = false): Texture {
  const t = new CanvasTexture(g.canvas)
  t.wrapS = t.wrapT = RepeatWrapping
  if (colour) t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}
/** Colour, relief and shine of one material. */
export interface Surface { map: Texture; normalMap: Texture; roughnessMap: Texture }
interface Brush { /** Colour. */ g: CanvasRenderingContext2D; /** Height: white is raised. */ h: CanvasRenderingContext2D; r(): number; /** Draws again on the far side of an edge, so the pattern repeats without a seam. */ wrap(x: number, y: number, reach: number, draw: () => void): void }

const SIZE = 1024
/** Paints a repeating surface in memory, so the game ships no image files. */
function paint(deep: number, rough: [number, number], draw: (b: Brush) => void, seed = 7): Surface {
  const g = canvas(SIZE), h = canvas(SIZE), n = canvas(SIZE), q = canvas(SIZE)
  h.fillStyle = grey(128)
  h.fillRect(0, 0, SIZE, SIZE)
  const wrap: Brush['wrap'] = (x, y, reach, one) => {
    for (const dx of [0, x < reach ? SIZE : x > SIZE - reach ? -SIZE : 0]) for (const dy of [0, y < reach ? SIZE : y > SIZE - reach ? -SIZE : 0]) {
      for (const c of [g, h]) { c.save(); c.translate(dx, dy) }
      one()
      for (const c of [g, h]) c.restore()
      if (x >= reach && x <= SIZE - reach && y >= reach && y <= SIZE - reach) return
    }
  }
  draw({ g, h, r: noise(seed), wrap })
  const from = h.getImageData(0, 0, SIZE, SIZE).data, up = new Uint8ClampedArray(SIZE * SIZE)
  for (let i = 0; i < up.length; i++) up[i] = from[i * 4]
  const normal = n.createImageData(SIZE, SIZE), shine = q.createImageData(SIZE, SIZE), nd = normal.data, sd = shine.data, m = SIZE - 1
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = y * SIZE + x, dx = (up[y * SIZE + ((x + 1) & m)] - up[y * SIZE + ((x - 1) & m)]) * deep, dy = (up[((y + 1) & m) * SIZE + x] - up[((y - 1) & m) * SIZE + x]) * deep
    const k = 127 / Math.sqrt(dx * dx + dy * dy + 65025), o = i * 4
    nd[o] = 128 - dx * k; nd[o + 1] = 128 + dy * k; nd[o + 2] = 128 + 255 * k; nd[o + 3] = 255
    const v = 255 * (rough[0] + (rough[1] - rough[0]) * (1 - up[i] / 255))
    sd[o] = sd[o + 1] = sd[o + 2] = v; sd[o + 3] = 255
  }
  n.putImageData(normal, 0, 0)
  q.putImageData(shine, 0, 0)
  return { map: texture(g, true), normalMap: texture(n), roughnessMap: texture(q) }
}
/** Soft dark and light patches, so large walls and floors never look flat. */
function mottle({ g, r, wrap }: Brush, n: number, big: number, strength: number, dark = '18,11,6', light = '255,226,180'): void {
  for (let k = 0; k < n; k++) {
    const x = r() * SIZE, y = r() * SIZE, q = big * (0.35 + r()), warm = r() > 0.62, c = warm ? light : dark, a = strength * r() * (warm ? 0.22 : 0.75)
    wrap(x, y, q, () => { const f = g.createRadialGradient(x, y, 0, x, y, q); f.addColorStop(0, `rgba(${c},${a})`); f.addColorStop(1, `rgba(${c},0)`); g.fillStyle = f; g.fillRect(x - q, y - q, q * 2, q * 2) })
  }
}

/** Boards running along v, with grain, knots, worn edges and nails. */
export const planks = (hue = 26, s = 36, l = 25, rows = 6, wear = 1) => paint(2.2, [0.42, 0.95], b => {
  const { g, h, r } = b, w = SIZE / rows
  for (let i = 0; i < rows; i++) {
    const cut = Math.floor(r() * SIZE)
    // Two boards end to end in each row.
    for (const [from, to] of [[cut, cut + SIZE * (0.4 + r() * 0.2)], [0, 0]].map(([a, z], k, all) => (k ? [all[0][1], all[0][0] + SIZE] : [a, z]))) for (const shift of [0, -SIZE]) {
      const y0 = from + shift, long = to - from, x0 = i * w
      if (y0 > SIZE || y0 + long < 0) continue
      const seed = noise(Math.floor(from * 13 + i * 977 + 5)), tone = l + seed() * 9 - 4.5, tint = hue + seed() * 7 - 2
      g.save(); g.beginPath(); g.rect(x0, y0, w, long); g.clip()
      g.fillStyle = shade(tint, s, tone); g.fillRect(x0, y0, w, long)
      h.fillStyle = grey(168 + seed() * 26); h.fillRect(x0 + 2, y0 + 2, w - 4, long - 4)
      const kx = x0 + w * (0.25 + seed() * 0.5), ky = y0 + long * (0.15 + seed() * 0.7), knot = seed() > 0.45
      for (let k = 0; k < 46; k++) {
        const x = x0 + seed() * w, dark = seed() > 0.3, a = 0.05 + seed() * 0.16, wide = 0.6 + seed() * 1.9, bend = (seed() - 0.5) * 12
        for (const [c, colour] of [[g, dark ? `rgba(16,8,3,${a})` : `rgba(255,205,140,${a * 0.45})`], [h, grey(dark ? 70 : 210, a)]] as const) {
          c.strokeStyle = colour; c.lineWidth = wide; c.beginPath(); c.moveTo(x, y0)
          for (let y = 0; y <= long; y += 32) { const near = knot ? Math.exp(-(((y0 + y - ky) / 46) ** 2)) * Math.sign(x - kx || 1) * Math.max(0, 26 - Math.abs(x - kx) * 0.45) : 0; c.lineTo(x + Math.sin(y * 0.009 + k) * bend * 0.3 + near, y0 + y) }
          c.stroke()
        }
      }
      if (knot) for (let k = 5; k > 0; k--) { g.fillStyle = `rgba(22,10,4,${0.12 + (5 - k) * 0.07})`; g.beginPath(); g.ellipse(kx, ky, k * 2.6, k * 4.4, 0, 0, 7); g.fill() }
      // Edges are worn darker, and catch a little light on one side.
      g.fillStyle = 'rgba(8,4,2,.55)'; g.fillRect(x0, y0, 4, long); g.fillRect(x0, y0, w, 4)
      g.fillStyle = 'rgba(255,210,150,.10)'; g.fillRect(x0 + 5, y0, 3, long)
      h.fillStyle = grey(16); h.fillRect(x0, y0, 5, long); h.fillRect(x0, y0, w, 5)
      for (const x of [x0 + w * 0.2, x0 + w * 0.8]) for (const y of [y0 + 22, y0 + long - 20]) { g.fillStyle = '#120c08'; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); g.fillStyle = 'rgba(190,170,150,.35)'; g.beginPath(); g.arc(x - 1, y - 1, 1.6, 0, 7); g.fill(); h.fillStyle = grey(105); h.beginPath(); h.arc(x, y, 5, 0, 7); h.fill() }
      g.restore()
    }
  }
  mottle(b, 40 * wear, 170, 0.3)
}, Math.round(hue * 31 + rows))

/** Rough blocks in rows, no two alike. */
export const stones = (hue = 28, s = 9, l = 30, rows = 7, across = 4) => paint(3, [0.62, 1], b => {
  const { g, h, r, wrap } = b, q = SIZE / rows
  g.fillStyle = shade(hue, s, l * 0.34); g.fillRect(0, 0, SIZE, SIZE)
  for (let k = 0; k < 5000; k++) { g.fillStyle = grey(r() * 90, 0.2); g.fillRect(r() * SIZE, r() * SIZE, 3, 3) }
  h.fillStyle = grey(22); h.fillRect(0, 0, SIZE, SIZE)
  for (let y = 0; y < rows; y++) {
    // Widths differ from stone to stone but always fill the row.
    const parts = Array.from({ length: across }, () => 0.65 + r() * 0.8), sum = parts.reduce((a, x) => a + x, 0)
    let x = r() * SIZE
    for (const p of parts) {
      const w = (p / sum) * SIZE, cx = (x + w / 2) % SIZE, cy = y * q + q / 2, gap = 6 + r() * 4, tone = l + r() * 13 - 6.5, tint = hue + r() * 16 - 5
      const edge = Array.from({ length: 16 }, (_, k): [number, number] => {
        const a = (k / 16) * Math.PI * 2, c = Math.cos(a), t = Math.sin(a), m = 1 / Math.max(Math.abs(c), Math.abs(t)) ** 0.86
        return [c * m * (w / 2 - gap) * (0.95 + r() * 0.05), t * m * (q / 2 - gap) * (0.93 + r() * 0.07)]
      })
      const trace = (c: CanvasRenderingContext2D, k: number) => { c.beginPath(); edge.forEach(([ex, ey], i) => { const [nx, ny] = edge[(i + 1) % 16]; const mx = cx + ((ex + nx) / 2) * k, my = cy + ((ey + ny) / 2) * k; if (i) c.quadraticCurveTo(cx + ex * k, cy + ey * k, mx, my); else c.moveTo(mx, my) }); c.quadraticCurveTo(cx + edge[0][0] * k, cy + edge[0][1] * k, cx + ((edge[0][0] + edge[1][0]) / 2) * k, cy + ((edge[0][1] + edge[1][1]) / 2) * k); c.closePath() }
      const top = 150 + r() * 70, chips = Array.from({ length: 26 }, () => [r() - 0.5, r() - 0.5, r(), r()])
      wrap(cx, cy, Math.max(w, q), () => {
        trace(g, 1); g.fillStyle = shade(tint, s, tone); g.fill()
        g.save(); g.clip()
        const f = g.createLinearGradient(cx, cy - q / 2, cx, cy + q / 2); f.addColorStop(0, 'rgba(255,235,205,.13)'); f.addColorStop(0.45, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = f; g.fillRect(cx - w / 2, cy - q / 2, w, q)
        for (const [a, c, d, e] of chips) { g.fillStyle = e > 0.5 ? `rgba(0,0,0,${d * 0.22})` : `rgba(255,240,215,${d * 0.09})`; g.beginPath(); g.ellipse(cx + a * w, cy + c * q, 3 + d * 20, 2 + e * 11, d * 6, 0, 7); g.fill() }
        g.restore()
        for (let k = 0; k < 6; k++) { trace(h, 1 - k * 0.035); h.fillStyle = grey(22 + ((top - 22) * (k + 1)) / 6); h.fill() }
        h.save(); h.clip()
        for (const [a, c, d, e] of chips) { h.fillStyle = e > 0.5 ? grey(60, d * 0.35) : grey(240, d * 0.25); h.beginPath(); h.ellipse(cx + a * w, cy + c * q, 3 + d * 20, 2 + e * 11, d * 6, 0, 7); h.fill() }
        h.restore()
      })
      x += w
    }
  }
  mottle(b, 34, 200, 0.26)
  for (let k = 0; k < 9000; k++) { g.fillStyle = grey(r() > 0.6 ? 220 : 0, r() * 0.12); g.fillRect(r() * SIZE, r() * SIZE, 1 + r() * 2.5, 1 + r() * 2.5) }
}, Math.round(hue * 13 + rows * across))

export const plaster = (hue = 33, s = 24, l = 37) => paint(1.5, [0.78, 1], b => {
  const { g, h, r, wrap } = b
  g.fillStyle = shade(hue, s, l); g.fillRect(0, 0, SIZE, SIZE)
  mottle(b, 130, 190, 0.2)
  // Strokes of the trowel.
  for (let k = 0; k < 900; k++) { const x = r() * SIZE, y = r() * SIZE, a = r() * 6.3, n = 18 + r() * 60, v = r() > 0.5; wrap(x, y, 80, () => { for (const [c, colour] of [[g, v ? 'rgba(255,232,195,.028)' : 'rgba(20,12,6,.05)'], [h, grey(v ? 200 : 70, 0.09)]] as const) { c.strokeStyle = colour; c.lineWidth = 9; c.beginPath(); c.arc(x, y, n, a, a + 0.9); c.stroke() } }) }
  for (let k = 0; k < 9; k++) {
    let x = r() * SIZE, y = r() * SIZE, a = r() * 6.3
    for (let i = 0; i < 16; i++) { const nx = x + Math.cos(a) * 15, ny = y + Math.sin(a) * 15; for (const [c, colour] of [[g, 'rgba(12,7,4,.5)'], [h, grey(10, 0.75)]] as const) { c.strokeStyle = colour; c.lineWidth = 2.2 - i * 0.12; c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke() } x = nx; y = ny; a += (r() - 0.5) * 1.2 }
  }
  for (let k = 0; k < 14000; k++) { g.fillStyle = grey(r() > 0.5 ? 255 : 0, r() * 0.05); g.fillRect(r() * SIZE, r() * SIZE, 2, 2) }
}, 19)

export const ground = () => paint(2.4, [0.7, 1], b => {
  const { g, h, r, wrap } = b
  g.fillStyle = shade(29, 24, 15); g.fillRect(0, 0, SIZE, SIZE)
  mottle(b, 120, 150, 0.35)
  for (let k = 0; k < 1500; k++) {
    const x = r() * SIZE, y = r() * SIZE, q = 1.5 + r() ** 3 * 15, turn = r() * 3, tone = shade(24 + r() * 16, 14, 15 + r() * 8)
    wrap(x, y, 20, () => {
      g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(x + 1, y + 1.5, q, q * 0.75, turn, 0, 7); g.fill()
      g.fillStyle = tone; g.beginPath(); g.ellipse(x, y, q, q * 0.72, turn, 0, 7); g.fill()
      for (const j of [1, 0.75, 0.5]) { h.fillStyle = grey(150 + (1 - j) * 180, 0.75); h.beginPath(); h.ellipse(x, y, q * j, q * 0.72 * j, turn, 0, 7); h.fill() }
    })
  }
}, 5)

/** Overlapping shingles for the roofs. */
export const shingles = () => paint(0.5, [0.95, 1], b => {
  const { g, h, r } = b, rows = 8, q = SIZE / rows
  g.fillStyle = '#07080c'; g.fillRect(0, 0, SIZE, SIZE)
  for (let y = rows; y >= 0; y--) for (let x = -1; x < 9; x++) {
    const w = SIZE / 8, x0 = x * w + (y % 2 ? w / 2 : 0), seed = noise(((x + 8) % 8) * 71 + (y % rows) * 131 + 3)
    g.fillStyle = shade(218 + seed() * 14, 13, 15 + seed() * 9); g.fillRect(x0, y * q - q, w - 3, q + 8 + seed() * 10)
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x0, y * q + 5, w, 7)
    const f = h.createLinearGradient(0, y * q - q, 0, y * q + 8); f.addColorStop(0, grey(40)); f.addColorStop(1, grey(215)); h.fillStyle = f; h.fillRect(x0 + 2, y * q - q, w - 6, q + 8)
  }
  void r
  mottle(b, 40, 120, 0.3)
}, 3)

function flat(size: number, draw: (g: CanvasRenderingContext2D) => void): Texture { const g = canvas(size); draw(g); const t = texture(g, true); return t }
export const glow = () => flat(128, g => {
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  f.addColorStop(0, 'rgba(255,224,176,1)'); f.addColorStop(0.12, 'rgba(255,196,124,.5)'); f.addColorStop(0.3, 'rgba(255,176,96,.2)'); f.addColorStop(0.6, 'rgba(255,160,76,.05)'); f.addColorStop(1, 'rgba(255,150,64,0)')
  g.fillStyle = f
  g.fillRect(0, 0, 128, 128)
})
/** Moonlight falling in: bright at the window, gone before it lands. */
export const beam = () => flat(128, g => {
  const f = g.createLinearGradient(0, 0, 0, 128)
  f.addColorStop(0, 'rgba(255,255,255,.75)'); f.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = f; g.fillRect(0, 0, 128, 128)
  g.globalCompositeOperation = 'destination-in'
  const e = g.createLinearGradient(0, 0, 128, 0)
  e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(0.3, 'rgba(0,0,0,1)'); e.addColorStop(0.7, 'rgba(0,0,0,1)'); e.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = e; g.fillRect(0, 0, 128, 128)
})
/** Old leaded glass, lit from behind. */
export const pane = (warm: boolean) => flat(256, g => {
  const r = noise(warm ? 3 : 9)
  g.fillStyle = warm ? '#8a5520' : '#1a2c4c'; g.fillRect(0, 0, 256, 256)
  const f = g.createRadialGradient(128, 150, 10, 128, 128, 190)
  f.addColorStop(0, warm ? 'rgba(255,214,130,.95)' : 'rgba(140,175,235,.55)'); f.addColorStop(1, 'rgba(0,0,0,.25)')
  g.fillStyle = f; g.fillRect(0, 0, 256, 256)
  g.lineWidth = 5
  for (let y = -1; y < 5; y++) for (let x = -1; x < 5; x++) { const cx = x * 64 + 32, cy = y * 64 + 32; g.fillStyle = `rgba(${warm ? '255,225,160' : '170,200,255'},${r() * 0.16})`; g.beginPath(); g.moveTo(cx, cy - 32); g.lineTo(cx + 32, cy); g.lineTo(cx, cy + 32); g.lineTo(cx - 32, cy); g.closePath(); g.fill(); g.strokeStyle = '#0b0a0c'; g.stroke() }
})
/** A worn rug with a woven border. */
export const rug = () => flat(512, g => {
  const r = noise(21)
  g.fillStyle = '#4b1f22'; g.fillRect(0, 0, 512, 512)
  for (const [at, wide, c] of [[14, 10, '#b08a48'], [34, 26, '#23303e'], [70, 6, '#b08a48']] as const) { g.strokeStyle = c; g.lineWidth = wide; g.strokeRect(at, at, 512 - at * 2, 512 - at * 2) }
  g.fillStyle = '#b08a48'
  for (let i = 0; i < 14; i++) for (const [x, y] of [[34, 48 + i * 32], [478, 48 + i * 32], [48 + i * 32, 34], [48 + i * 32, 478]]) { g.save(); g.translate(x, y); g.rotate(0.785); g.fillRect(-5, -5, 10, 10); g.restore() }
  for (const [q, c] of [[120, '#b08a48'], [108, '#23303e'], [70, '#7a2f2a'], [36, '#b08a48']] as const) { g.save(); g.translate(256, 256); g.rotate(0.785); g.fillStyle = c; g.fillRect(-q, -q, q * 2, q * 2); g.restore() }
  for (let k = 0; k < 9000; k++) { g.fillStyle = `rgba(${r() > 0.5 ? '0,0,0' : '255,220,170'},${r() * 0.13})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 5, 1) }
})
