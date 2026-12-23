import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three'

function noise(seed: number) { return () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff } }

/** Paints a repeating texture in memory, so the game ships no image files. */
function paint(size: number, draw: (g: CanvasRenderingContext2D, r: () => number) => void, seed = 7): Texture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d')!, noise(seed))
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}
const shade = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`

export const planks = (h = 26, s = 34, l = 27, rows = 6) => paint(512, (g, r) => {
  const w = 512 / rows
  for (let i = 0; i < rows; i++) {
    g.fillStyle = shade(h + r() * 6, s, l + r() * 7 - 3)
    g.fillRect(i * w, 0, w, 512)
    for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.09})`; g.fillRect(i * w + r() * w, 0, 1 + r() * 2, 512) }
    g.fillStyle = 'rgba(0,0,0,.65)'
    g.fillRect(i * w, 0, 3, 512)
    g.fillRect(i * w, Math.floor(r() * 500), w, 3)
  }
})
export const stones = (h = 28, s = 9, l = 33, rows = 7) => paint(512, (g, r) => {
  g.fillStyle = shade(h, s, l * 0.45)
  g.fillRect(0, 0, 512, 512)
  const q = 512 / rows
  for (let y = 0; y < rows; y++) for (let x = -1; x < 5; x++) {
    const w = 512 / 4, ox = (y % 2) * w * 0.5
    g.fillStyle = shade(h + r() * 14, s, l + r() * 12 - 6)
    g.beginPath()
    g.roundRect(x * w + ox + 4, y * q + 4, w - 8, q - 8, 12)
    g.fill()
  }
  for (let k = 0; k < 2600; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.14})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 4, 1 + r() * 4) }
})
export const plaster = () => paint(512, (g, r) => {
  g.fillStyle = shade(32, 17, 43)
  g.fillRect(0, 0, 512, 512)
  for (let k = 0; k < 5000; k++) { g.fillStyle = `rgba(${r() > 0.5 ? '20,12,6' : '255,230,190'},${r() * 0.05})`; const q = 3 + r() * 26; g.fillRect(r() * 512, r() * 512, q, q) }
})
export const ground = () => paint(512, (g, r) => {
  g.fillStyle = shade(30, 18, 21)
  g.fillRect(0, 0, 512, 512)
  for (let k = 0; k < 5000; k++) { g.fillStyle = shade(26 + r() * 22, 16, 14 + r() * 16); g.globalAlpha = 0.35; g.beginPath(); g.arc(r() * 512, r() * 512, 1 + r() * 6, 0, 7); g.fill() }
})
export const glow = () => paint(128, g => {
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  f.addColorStop(0, 'rgba(255,214,150,1)'); f.addColorStop(0.25, 'rgba(255,170,80,.45)'); f.addColorStop(1, 'rgba(255,140,40,0)')
  g.fillStyle = f
  g.fillRect(0, 0, 128, 128)
})
