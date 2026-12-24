import { SphereGeometry } from 'three'
import { ball, box, cone, oval, type Part, turned } from './models'
import { type BoneName, clamp01, type Frame, lerp, loft, type P3, ramp, shade, sheet, stiff, weigh, type Weigh } from './rig'

export type Dice = (n: number) => number
const EYE = '#ece6da', INK = '#17110d'
const bump = (x: number, y: number, cx: number, cy: number, wide: number, high = wide) => Math.exp(-(((x - cx) / wide) ** 2) - ((y - cy) / high) ** 2)

/** What makes one face differ from the next. Sizes in metres, the rest around 1. */
export interface Face { w: number; h: number; d: number; jaw: number; chin: number; cheek: number; brow: number; nose: number; noseWide: number; hook: number; lips: number; eyes: number; old: boolean; goblin?: boolean }
/** A point on the skin, from a direction out of the middle of the head. */
export type Skull = (x: number, y: number, z: number) => P3
export function skull(f: Face, at: number): Skull {
  return (x, y, z) => {
    const low = Math.max(0, -y), front = ramp(0, 0.45, z), side = Math.abs(x)
    let X = x * f.w * (1 - (1 - f.jaw) * ramp(0.1, 0.95, low)) * (1 + 0.04 * bump(y, 0, 0.35, 0, 0.4)), Z = z * f.d
    const Y = y * f.h
    if (z < 0) Z *= 1.1 - 0.5 * ramp(0.1, 0.9, low)
    Z += front * (0.017 * f.chin * bump(x, y, 0, -0.84, 0.3, 0.2) - 0.015 * bump(side, y, 0.37, 0.06, 0.19, 0.15) + 0.006 * f.brow * bump(side, y, 0.33, 0.27, 0.26, 0.09)
      + 0.007 * f.cheek * bump(side, y, 0.52, -0.2, 0.2) + 0.007 * bump(x, y, 0, -0.5, 0.26, 0.16) + 0.008 * bump(x, y, 0, 0.06, 0.12, 0.16))
    X += Math.sign(x) * front * 0.005 * f.cheek * bump(side, y, 0.6, -0.18, 0.2)
    return [X, Y + at, Z]
  }
}
const front = (s: Skull, x: number, y: number) => s(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y)))
/** Where the parts of a face that move are. */
export function features(f: Face, at: number): Frame['face'] {
  const s = skull(f, at), eye = front(s, 0.37, 0.06), mouth = front(s, 0, -0.5)
  return { eyeX: eye[0], eyeY: eye[1], eyeZ: eye[2] - (f.goblin ? 0.006 : 0.011), mouthY: mouth[1], mouthZ: mouth[2], browY: front(s, 0.35, f.goblin ? 0.34 : 0.29)[1] }
}
/** Turns a row and column of a globe into a direction. The front gets more of the columns, because faces are there. */
const globe = (rows: number, cols: number, dense: number) => (r: number, c: number): P3 => {
  const lat = -Math.PI / 2 + (Math.PI * r) / (rows - 1), u = (c / cols) * Math.PI * 2, a = u - dense * Math.sin(u)
  return [Math.cos(lat) * Math.sin(a), Math.sin(lat), Math.cos(lat) * Math.cos(a)]
}
const onHead = (f: Face, at: number): Weigh => (_, y, z) => { const j = ramp(-0.5, -0.68, (y - at) / f.h) * ramp(0, 0.04, z); return [['head', 1 - j], ['jaw', j]] }

export interface Colours { skin: string; hair: string; iris: string; lips: string; stubble: number }
export function headOf(f: Face, at: number, c: Colours): Part[] {
  const s = skull(f, at), on = onHead(f, at), q = features(f, at), way = globe(25, 34, 0.42), out: Part[] = [], add = (w: Weigh | BoneName, g: Part[0], colour: string, p: P3 = [0, 0, 0], turn?: P3, own?: number) => {
    if (typeof w === 'string') out.push(...stiff(w, [[g, colour, p, turn, own]]))
    else out.push([weigh(g, w), colour, p, turn, own])
  }
  // Warm cheeks and nose, dark around the eyes, and the shadow of a beard.
  add(on, shade(sheet(25, 34, true, (r, k) => s(...way(r, k))), (x, y, z) => {
    const u = x / f.w, v = (y - at) / f.h, fr = ramp(0, 0.05, z), red = 0.1 * fr * (bump(Math.abs(u), v, 0.5, -0.22, 0.24) + 0.7 * bump(u, v, 0, -0.15, 0.2)), dark = 1 - 0.14 * fr * bump(Math.abs(u), v, 0.36, 0.04, 0.2, 0.14) - c.stubble * ramp(-0.2, -0.45, v) * ramp(-0.04, 0.04, z)
    return [dark * (1 + red), dark * (1 - red * 0.7), dark * (1 - red * 0.7)]
  }), c.skin)
  if (f.goblin) {
    // A long hooked nose and ears like sails.
    const n = front(s, 0, 0.0)
    add('head', loft([[n[1] - 0.075, 0.012, 0.014, 0.004, 0, 0.125], [n[1] - 0.05, 0.022, 0.026, 0.014, 0, 0.095], [n[1] - 0.015, 0.026, 0.024, 0.04, 0, 0.058], [n[1] + 0.02, 0.018, 0.014, 0.03, 0, 0.02], [n[1] + 0.04, 0.01, 0.006, 0.02, 0, 0.005]].map(l => [l[0], l[1] * f.noseWide, l[2], l[3], 0, l[5] * f.nose + n[2]]), 10, 9), c.skin)
    for (const i of [-1, 1]) {
      const ear = (k: number, off: number) => sheet(7, 9, true, (r, m) => { const t = r / 6, a = (m / 9) * Math.PI * 2, wide = (0.052 * Math.sin(Math.PI * clamp01(0.18 + t * 0.82)) + 0.004) * k; return [i * (f.w * 0.86 + t * 0.23 * k), at + 0.012 + t * 0.075 + Math.sin(a) * i * wide, -0.012 - t * 0.075 + off + Math.cos(a) * wide * 0.2] })
      add('head', ear(1, 0), c.skin)
      add('head', ear(0.72, 0.008), '#a4705c')
    }
  } else {
    const top = front(s, 0, 0.14), mid = front(s, 0, -0.06), tip = front(s, 0, -0.24), n = f.nose, w = f.noseWide
    add('head', loft([[tip[1] - 0.004, 0.006 * w, 0.006 * n, 0.01, 0, tip[2]], [tip[1] + 0.004, 0.0125 * w, 0.022 * n - 0.003 * f.hook, 0.012, 0, tip[2]], [tip[1] + 0.013, 0.0125 * w, 0.0245 * n, 0.012, 0, tip[2]], [mid[1] + 0.004, 0.0088 * w, 0.0145 * n + 0.004 * f.hook, 0.01, 0, mid[2]], [top[1] - 0.004, 0.0075, 0.005, 0.01, 0, top[2] - 0.001], [top[1] + 0.012, 0.005, 0.001, 0.01, 0, top[2] - 0.004]], 10, 9), c.skin)
    for (const i of [-1, 1]) {
      add('head', oval(0.0072 * w, 0.0068, 0.0095, 8), c.skin, [i * 0.0115 * w, tip[1] + 0.004, tip[2] + 0.005])
      const e = s(i * 0.985, -0.02, -0.12)
      add('head', oval(0.012, 0.032, 0.02, 10), c.skin, [e[0], e[1], e[2]], [0.12, i * -0.35, i * -0.1])
      add('head', oval(0.006, 0.02, 0.0115, 8), '#8d5a45', [e[0] + i * 0.0085, e[1] + 0.003, e[2] + 0.004], [0.12, i * -0.35, i * -0.1])
    }
  }
  const r = 0.0205 * f.eyes, gob = f.goblin
  for (const i of [-1, 1]) {
    const p: P3 = [i * q.eyeX, q.eyeY, q.eyeZ]
    add('head', ball(r, 12), gob ? '#ffe07a' : EYE, p)
    add('gaze', oval(r * (gob ? 0.3 : 0.62), r * (gob ? 0.62 : 0.67), r * 0.24, 10), gob ? INK : c.iris, [p[0] * 0.985, p[1], p[2] + r * 0.86])
    if (!gob) add('gaze', oval(r * 0.29, r * 0.31, r * 0.2, 8), INK, [p[0] * 0.985, p[1], p[2] + r * 0.97])
    add('gaze', ball(r * 0.13, 5), '#ffffff', [p[0] * 0.985 + r * 0.2, p[1] + r * 0.24, p[2] + r * 1.08], undefined, 0.5)
    const lid = shade(new SphereGeometry(r * 1.13, 12, 6, 0, Math.PI * 2, 0, f.old ? 1.4 : 1.24), (_, y) => (y < r * 0.36 ? 0.42 : 0.96))
    add('lids', lid, c.skin, p)
    add('head', new SphereGeometry(r * 1.11, 12, 4, 0, Math.PI * 2, Math.PI - 0.95, 0.95), c.skin, p)
    const b = front(s, i * 0.36, gob ? 0.34 : 0.29)
    add(i > 0 ? 'browL' : 'browR', shade(loft([[-0.026, 0.0025, 0.002, 0.004], [-0.016, 0.0055 * f.brow, 0.004, 0.006], [0.006, 0.005 * f.brow, 0.004, 0.006], [0.026, 0.0015, 0.001, 0.004]], 7, 6).rotateZ(i * -Math.PI / 2), () => 0.85), gob ? '#46582a' : c.hair, [b[0], b[1], b[2] + 0.001], [0, i * 0.34, i * (f.old ? -0.05 : 0.015)])
  }
  // Two lips, with a dark gap that opens when the jaw drops.
  const wide = (gob ? 0.05 : 0.0265) * (0.9 + f.lips * 0.1), my = q.mouthY, lip = (up: number, fat: number, colour: string, jaw: boolean) => {
    const g = sheet(11, 7, true, (row, k) => {
      const t = -1 + row / 5, a = -(k / 7) * Math.PI * 2, thick = fat * Math.sqrt(Math.max(0, 1 - t * t)) + 0.0006, x = t * wide, z = front(s, clamp01(Math.abs(x / f.w)) * Math.sign(x), (my - at) / f.h)[2]
      return [x, my + 0.0022 * t * t + up * (1 - t * t) - (jaw ? 0 : 0.0012 * Math.exp(-((t * 5) ** 2))) + Math.sin(a) * thick, z + 0.001 + Math.cos(a) * thick * 0.9]
    })
    add(x => { const e = Math.abs(x) / wide; return [[jaw ? 'jaw' : 'head', 1 - e * e], [x > 0 ? 'cornerL' : 'cornerR', e * e]] }, g, colour)
  }
  add((x, y) => [[y > my ? 'head' : 'jaw', 1 - (Math.abs(x) / wide) ** 2 * 0.8], [x > 0 ? 'cornerL' : 'cornerR', (Math.abs(x) / wide) ** 2 * 0.8]], oval(wide * 0.86, 0.0016, 0.004, 10), '#3a1512', [0, my, front(s, 0, (my - at) / f.h)[2] + 0.0012])
  lip(0.0034, 0.0036 * f.lips, c.lips, false)
  lip(-0.0036, 0.0044 * f.lips, c.lips, true)
  if (gob) for (const i of [-1, 1]) add('head', cone(0.0065, 0.026, 6), '#efe6cc', [i * 0.026, my + 0.006, front(s, 0.18, (my - at) / f.h)[2] + 0.004], [0, 0, i * 0.12])
  return out
}

/** Something that follows the shape of the head: hair, a beard, a hood or a helmet. It shows wherever `where` is above zero. */
export function shell(f: Face, at: number, where: (x: number, y: number, z: number, a: number) => number, thick: (x: number, y: number, z: number, a: number, m: number) => number, tint: (a: number, y: number) => number, colour: string, weight?: Weigh, rows = 21, cols = 34): Part {
  const s = skull(f, at), way = globe(rows, cols, 0.15), mask = (p: P3) => where(...p, Math.atan2(p[0], p[2]))
  const step = 0.02, edge = 0.16
  const g = sheet(rows, cols, true, (r, c) => {
    let p = way(r, c)
    const m = mask(p)
    // Points just outside are pulled onto the edge, so that it runs smoothly and not in steps.
    if (m <= 0 && m > -edge) for (let i = 0; i < 3; i++) {
      const here = mask(p), d = [0, 1, 2].map(n => { const o: P3 = [...p]; o[n] += step; return (mask(o) - here) / step }), long = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
      if (long < 0.05) break
      const by = Math.max(-0.12, Math.min(0.12, -here / long)), o = p.map((x, n) => x + d[n] * by) as P3, size = Math.hypot(...o)
      p = o.map(x => x / size) as P3
    }
    const q = s(...p), k = m <= 0 && m > -edge ? 0.0005 : m > 0 ? 0.0035 + thick(...p, Math.atan2(p[0], p[2]), m) : -0.012
    return [q[0] + p[0] * k, q[1] + p[1] * k, q[2] + p[2] * k]
  }, (r, c) => mask(way(r, c)) > 0)
  shade(g, (x, y, z) => tint(Math.atan2(x, z), (y - at) / f.h))
  return [weigh(g, weight ?? (() => [['head', 1]])), colour, [0, 0, 0]]
}
/** The hairline, by how far round the head: brow, temple, ear and nape. */
const line = (a: number, brow: number, nape: number, ear = 0.02) => { const b = Math.abs(a); return b < 0.75 ? lerp(brow, brow - 0.04, ramp(0, 0.75, b)) : b < 1.25 ? lerp(brow - 0.04, ear, ramp(0.75, 1.25, b)) : b < 1.75 ? ear : lerp(ear, nape, ramp(1.75, 2.4, b)) }
const strands = (k: number, deep = 0.16) => (a: number, y: number) => 1 - deep * (0.5 + 0.5 * Math.sin(a * k + y * 5 + Math.sin(a * 7) * 1.4))
const smooth = (g: Part[0], w: Weigh, colour: string, dark: (x: number, y: number, z: number) => number): Part => [weigh(shade(g, dark), w), colour, [0, 0, 0]]

export const HAIRSTYLES = ['short', 'swept', 'curls', 'crop', 'crown', 'long', 'bun', 'braid', 'tail', 'buns', 'bob'] as const
export type Hairstyle = (typeof HAIRSTYLES)[number]
export function hairOf(style: Hairstyle, f: Face, at: number, colour: string, hat = false): Part[] {
  const head: Weigh = () => [['head', 1]], out: Part[] = [], flat = hat ? 0.35 : 1
  const cap = (brow: number, nape: number, thick: number, more: (x: number, y: number, z: number, a: number) => number = () => 0, ear = 0.02, k = 23) =>
    out.push(shell(f, at, (_x, y, _z, a) => y - line(a, brow, nape, ear), (x, y, z, a, m) => (thick * ramp(0, 0.3, m) + more(x, y, z, a) * ramp(0, 0.2, m) + 0.0022 * Math.sin(a * k + y * 5)) * (y > 0.35 ? flat : 1), strands(k), colour))
  const back = (low: number, wide: number, deep: number, bend = 0.25) => out.push(smooth(loft([[at - low, wide * 0.55, 0.008, 0.028, 0, -0.085], [at - low * 0.8, wide * 0.92, 0.014, deep * 0.8, 0, -0.078], [at - low * 0.4, wide, 0.02, deep, 0, -0.07], [at, f.w * 1.02, 0.03, f.d * 0.62, 0, -0.055], [at + 0.06, f.w * 0.9, 0.03, f.d * 0.55, 0, -0.045]], 18, 10), (_, y) => { const b = bend * ramp(at - 0.12, at - low, y); return [['head', 1 - b], ['chest', b]] }, colour, (x, y) => 1 - 0.17 * (0.5 + 0.5 * Math.sin(x * 210 + y * 24))))
  const lock = (i: number, low: number, fat: number) => out.push(smooth(loft([[at - low, 0.006, 0.006, 0.006, i * f.w * 0.92, 0.022], [at - low * 0.6, fat, fat * 1.3, fat * 1.3, i * f.w * 1.0, 0.014], [at - 0.01, fat * 1.05, fat * 1.6, fat * 1.8, i * f.w * 1.0, 0.0], [at + 0.05, 0.008, 0.02, 0.03, i * f.w * 0.92, 0.0]], 9, 8), head, colour, (x, y) => 1 - 0.13 * (0.5 + 0.5 * Math.sin(x * 300 + y * 60))))
  const knot = (r: number, x: number, y: number, z: number) => out.push(smooth(ball(r, 12).translate(x, at + y, z), head, colour, (a, b, c) => 1 - 0.2 * (0.5 + 0.5 * Math.sin((Math.atan2(b - at - y, a - x) + (c - z) * 40) * 6))))
  if (style === 'short') cap(0.6, -0.55, 0.014, (x, y, z) => 0.012 * bump(x, z, 0.25, 0.75, 0.5) * ramp(0.4, 0.7, y))
  else if (style === 'swept') cap(0.56, -0.5, 0.015, (x, y, z) => 0.02 * ramp(-0.5, 0.5, x) * ramp(0.35, 0.75, y) * ramp(-0.4, 0.4, z))
  else if (style === 'curls') cap(0.55, -0.5, 0.027, (x, y, z) => 0.009 * Math.sin(x * 11) * Math.sin(y * 12 + z * 3) * Math.sin(z * 11 + 1), -0.12, 9)
  else if (style === 'crop') { cap(0.62, -0.35, 0.005, () => 0, 0.12, 30); if (!hat) out.push(shell(f, at, (x, y, z) => Math.min(0.42 - Math.abs(x), y - 0.5 + (z < 0 ? 0.35 : 0)), (_x, _y, z, _a, m) => 0.036 * ramp(0, 0.3, m) * (0.75 + 0.35 * z), strands(17), colour)) }
  else if (style === 'crown') out.push(shell(f, at, (_x, y, _z, a) => Math.min(y - line(a, 1.2, -0.55, 0.0), 0.42 - y), (_x, _y, _z, a, m) => 0.013 * ramp(0, 0.2, m) + 0.002 * Math.sin(a * 23), strands(23), colour))
  else if (style === 'bob') { cap(0.52, -0.6, 0.017, (x, _y, z) => 0.008 * bump(x, z, 0, 0.8, 0.6), -0.1); back(0.13, f.w * 1.16, 0.075, 0); for (const i of [-1, 1]) lock(i, 0.125, 0.02) }
  else if (style === 'long') { cap(0.58, -0.55, 0.014, x => -0.007 * Math.exp(-((x * 9) ** 2))); back(0.31, f.w * 1.22, 0.06); for (const i of [-1, 1]) lock(i, 0.2, 0.017) }
  else if (style === 'bun') { cap(0.6, -0.55, 0.011); if (!hat) knot(0.05, 0, 0.115, -0.085); else knot(0.045, 0, -0.03, -0.14) }
  else if (style === 'buns') { cap(0.58, -0.55, 0.012, x => -0.006 * Math.exp(-((x * 9) ** 2))); for (const i of [-1, 1]) knot(0.043, i * 0.092, hat ? -0.03 : 0.1, -0.055) }
  else if (style === 'braid') { cap(0.57, -0.55, 0.014); for (let i = 0; i < 6; i++) knot(0.03 - i * 0.0025, 0.055 + Math.min(i, 3) * 0.022, -0.09 - i * 0.043, -0.085 + Math.min(i, 4) * 0.034); out.push(...stiff('head', [[turned([[0.012, 0], [0.018, 0.006], [0.012, 0.014]], 8), '#9c3a2c', [0.121, at - 0.345, 0.05]]])) }
  else if (style === 'tail') { cap(0.6, -0.55, 0.012); if (!hat) knot(0.026, 0, 0.06, -0.142); out.push(smooth(loft([[at - 0.24, 0.006, 0.006, 0.006, 0, -0.13], [at - 0.16, 0.026, 0.02, 0.024, 0, -0.145], [at - 0.03, 0.034, 0.022, 0.03, 0, -0.165], [at + 0.055, 0.022, 0.02, 0.02, 0, -0.155]], 10, 9), (_, y) => { const b = 0.35 * ramp(at - 0.05, at - 0.24, y); return [['head', 1 - b], ['chest', b]] }, colour, (x, y) => 1 - 0.17 * (0.5 + 0.5 * Math.sin(x * 260 + y * 20)))) }
  return out
}

export type Beard = 'full' | 'short' | 'moustache' | 'goatee' | 'long'
export function beardOf(kind: Beard, f: Face, at: number, colour: string): Part[] {
  const out: Part[] = [], on = onHead(f, at), q = features(f, at), s = skull(f, at)
  if (kind !== 'moustache') {
    const thick = kind === 'short' ? 0.007 : kind === 'goatee' ? 0.016 : 0.018
    out.push(shell(f, at, (x, y, z, a) => {
      const b = Math.abs(a), mouth = 0.4 * bump(x, y, 0, -0.47, 0.26, 0.12) * ramp(0, 0.3, z)
      if (kind === 'goatee') return Math.min(-0.42 - y, 0.42 - Math.abs(x)) * (z > 0 ? 1 : -1) - mouth
      return Math.min(lerp(-0.3, 0.16, ramp(0.35, 1.25, b)) - y, 1.55 - b) - mouth
    }, (_x, y, z, a, m) => (thick * ramp(0, 0.3, m) + (kind === 'short' ? 0 : 0.012 * ramp(-0.6, -0.95, y) * ramp(-0.1, 0.3, z)) + 0.0018 * Math.sin(a * 26 + y * 8)), strands(26, 0.2), colour, on, 24, 36))
  }
  if (kind === 'long') out.push([weigh(shade(loft([[at - f.h - 0.16, 0.008, 0.006, 0.006, 0, 0.1], [at - f.h - 0.1, 0.036, 0.022, 0.02, 0, 0.098], [at - f.h - 0.02, 0.055, 0.03, 0.035, 0, 0.085], [at - f.h + 0.05, 0.05, 0.03, 0.03, 0, 0.07]], 12, 9), (x, y) => 1 - 0.2 * (0.5 + 0.5 * Math.sin(x * 260 + y * 30))), (_, y) => { const j = 0.6 + 0.4 * ramp(at - f.h - 0.16, at - f.h, y); return [['jaw', j], ['head', 1 - j]] }), colour, [0, 0, 0]])
  if (kind !== 'goatee' || f.hook > 0.5) for (const i of [-1, 1]) {
    const p = front(s, i * 0.13, (q.mouthY - at) / f.h + 0.1)
    out.push(...stiff('head', [[loft([[-0.021, 0.002, 0.002, 0.003, 0.004], [-0.009, 0.0065, 0.006, 0.006], [0.006, 0.0075, 0.007, 0.007], [0.016, 0.003, 0.003, 0.004]], 8, 7), colour, [p[0] + i * 0.004, p[1] - 0.0015, p[2] + 0.003], [0, i * 0.3, i * (kind === 'moustache' ? 1.25 : 1.05)]]]))
  }
  return out
}

/** A hood, down to the shoulders, with the face in its opening. */
export const hoodOf = (f: Face, at: number, colour: string): Part[] => [
  shell(f, at, (x, y, z) => Math.hypot(x / 0.72, (y + 0.1) / 0.86) - (z > 0 ? 1 - z * 0.12 : 0) - (z > 0 ? 0 : -1), (_x, y, z, _a, m) => 0.02 + 0.012 * ramp(0, 0.15, m) + 0.055 * ramp(0.2, 0.85, y) * ramp(0.35, -0.6, z), (a, y) => 1 - 0.1 * (0.5 + 0.5 * Math.sin(a * 6 + y * 9)), colour, (_, y) => { const b = 0.7 * ramp(at - 0.07, at - 0.17, y); return [['head', 1 - b], ['chest', b]] }, 22, 32),
]
export const helmetOf = (f: Face, at: number, colour: string, trim: string, crest?: string): Part[] => {
  const s = skull(f, at), nose = front(s, 0, 0.2)
  const out = [shell(f, at, (_x, y, _z, a) => y - line(a, 0.32, -0.55, -0.1), (_x, _y, _z, _a, m) => 0.017 + 0.006 * ramp(0.3, 0, m), () => 1, colour, undefined, 22, 32)]
  out.push(...stiff('head', [[box(0.018, 0.085, 0.012), trim, [0, nose[1] - 0.004, nose[2] + 0.024], [-0.05, 0, 0]], [turned([[f.w + 0.018, 0], [f.w + 0.027, 0.006], [f.w + 0.021, 0.018]], 20, (f.d + 0.03) / (f.w + 0.022)), trim, [0, at + f.h * 0.33, -0.004]]]))
  if (crest) out.push([weigh(sheet(9, 7, true, (r, c) => { const t = (r / 8) * 2.5 - 0.75, a = (c / 7) * Math.PI * 2, tall = 0.05 * Math.sin(Math.PI * clamp01(0.12 + (r / 8) * 0.85)), len = f.h + 0.03 + tall * (0.5 + 0.5 * Math.cos(a)); return [Math.sin(a) * 0.012, at + Math.cos(t) * len, -Math.sin(t) * (len - 0.01) - 0.01] }), () => [['head', 1]]), crest, [0, 0, 0]])
  return out
}
/** Hats are turned on a wheel. Radii and heights are from the middle of the head. */
export const hatOf = (at: number, points: [number, number][], colour: string, tilt: P3 = [-0.1, 0, 0], z = -0.012, wide = 1.13): Part[] => stiff('head', [[turned(points.map(([r, y]) => [r * wide, y * wide]), 22, 1.12), colour, [0, at, z], tilt]])
