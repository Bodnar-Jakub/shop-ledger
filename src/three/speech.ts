import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace } from 'three'
import { BODY } from './lettering'

const WIDE = 512, PAD = 26, LINE = 44, FONT = `700 38px ${BODY}`
/** Metres to a pixel of the drawing. */
const SCALE = 1.75 / WIDE

/** Parchment like the notes on screen: worn darker at the edges, with a few stains and fibres. */
function parchment(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#e8d6a8'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 46; i++) {
    const x = ((i * 0.618) % 1) * w, y = ((i * 0.377) % 1) * h
    g.fillStyle = i % 3 ? 'rgba(122,84,36,.13)' : 'rgba(255,246,214,.3)'
    g.fillRect(x, y, 5 + (i * 7) % 24, 1.5)
  }
  for (const [side, x0, y0, x1, y1] of [['l', 0, 0, 24, 0], ['r', w, 0, w - 24, 0], ['t', 0, 0, 0, 20], ['b', 0, h, 0, h - 34]] as const) {
    const f = g.createLinearGradient(x0, y0, x1, y1)
    f.addColorStop(0, side === 'b' ? 'rgba(124,78,28,.5)' : 'rgba(124,78,28,.38)'); f.addColorStop(1, 'rgba(124,78,28,0)')
    g.fillStyle = f; g.fillRect(0, 0, w, h)
  }
}

/** A parchment speech bubble, with its tail at the bottom. `bright` is for when the whole picture is graded afterwards, which would bleach the paper. */
export function bubble(text: string, bright = false): Sprite {
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  g.font = FONT
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word
    if (lines.length && g.measureText(longer).width <= WIDE - PAD * 2 - 8) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  const w = Math.ceil(Math.max(...lines.map(l => g.measureText(l).width))) + PAD * 2, h = lines.length * LINE + PAD * 1.3
  c.width = w + 8
  c.height = h + 30
  g.beginPath()
  g.roundRect(4, 4, w, h, 7)
  const mid = c.width / 2
  g.moveTo(mid - 15, h + 3); g.lineTo(mid, h + 26); g.lineTo(mid + 15, h + 3)
  g.strokeStyle = '#3a2716'; g.lineWidth = 5
  g.stroke()
  g.save(); g.clip(); parchment(g, c.width, c.height); g.restore()
  // Sizing a canvas forgets its font.
  g.font = FONT
  g.fillStyle = '#24170c'; g.textAlign = 'center'; g.textBaseline = 'middle'
  lines.forEach((l, i) => g.fillText(l, mid, 4 + PAD * 0.65 + LINE * (i + 0.5)))
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  const s = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false, opacity: 0.1 }))
  if (bright) s.material.color.setRGB(0.52, 0.45, 0.33)
  s.center.set(0.5, 0)
  s.position.y = 2.22
  s.scale.set(c.width * SCALE, c.height * SCALE, 1)
  s.renderOrder = 7
  return s
}
