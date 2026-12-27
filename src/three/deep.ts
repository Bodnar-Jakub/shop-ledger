import { Color, Group, Mesh, type MeshPhysicalMaterial, Vector3 } from 'three'
import { baked, eye, skin } from './hides'
import { nodes, plainly } from './crew'
import { surfaces } from './models'

if (typeof document !== 'undefined') baked('deep')
interface Eye { root: Group; ball: Mesh; up: Mesh; low: Mesh; open: number }
interface Pair { eyes: Eye[]; shy: boolean; next: number; open: boolean }
/** Middle and size of each pair and half the way between them, as in tools/gfx/crew_deep.py. */
const PAIRS = [[0.02, -0.4, -0.2, 0.12, 0.215], [-0.4, -0.6, -0.34, 0.036, 0.066], [0.44, -0.52, -0.3, 0.042, 0.074], [0.27, -0.62, -0.4, 0.03, 0.054]]
const TILT = -0.85, TO = new Vector3(), TIME = { value: 0 }
export interface Mood { mad: boolean; glad: boolean; /** Eaten its fill. */ full: boolean; near: boolean }

/** What lives in the cellar: it breathes, blinks, and never takes its eyes off you. */
export class Deep {
  readonly root = new Group()
  private readonly bulk = new Group()
  private readonly pairs: Pair[]
  private readonly clear: MeshPhysicalMaterial
  private readonly tone = new Color('#ff9f1c')
  private wide = 0.4
  private yaw = 0
  private tip = 0
  constructor() {
    const hide = this.living(skin('deep', '#8d868e', { wet: 1, blood: '#ff3b24', deep: 0.35 })), take = (n: string) => nodes('crew-deep', n)[0].geometry
    this.clear = eye('#ff9f1c', { slit: 1, white: '#a8894e', glow: 0.75 })
    const add = (m: Mesh, on: Group) => { m.receiveShadow = true; on.add(m); return m }
    add(new Mesh(take('body'), hide), this.bulk)
    add(new Mesh(plainly('crew-deep', 'teeth'), surfaces(0.1)), this.bulk)
    add(new Mesh(take('feelers'), hide), this.root).frustumCulled = false
    this.pairs = PAIRS.map(([x, y, z, size, gap], i) => ({ shy: i > 0, next: i ? 0.4 + i * 0.3 : 3, open: i === 0, eyes: [-1, 1].map((k): Eye => {
      const root = new Group(), ball = new Mesh(take('ball'), this.clear), [up, low] = ['lidUp', 'lidLow'].map(n => new Mesh(take(n), hide))
      root.position.set(x + k * gap, y, z); root.rotation.x = TILT; root.scale.setScalar(size); root.add(ball, up, low)
      this.bulk.add(root)
      return { root, ball, up, low, open: i ? 0 : 1 }
    }) }))
    this.root.add(this.bulk)
  }
  /** Slow swelling all over, and feelers that sway more towards their ends. */
  private living(m: MeshPhysicalMaterial): MeshPhysicalMaterial {
    // The skin is shared by all that look alike, so it is only taught to move once.
    if (m.userData.time) return m
    m.userData.time = TIME
    const before = m.onBeforeCompile.bind(m)
    m.onBeforeCompile = (s, r) => {
      before(s, r)
      s.uniforms.time = TIME
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv1; uniform float time;').replace('#include <begin_vertex>', `#include <begin_vertex>
float along = uv1.x, own = uv1.y * 2.1;
if (along > 0.0) { float k = along * along; transformed += k * vec3(sin(time * 0.55 + along * 4.0 + own) * 0.10, sin(time * 0.4 + own * 1.7) * 0.05, cos(time * 0.47 + along * 3.4 + own) * 0.09); }
else transformed += normal * (sin(time * 0.9 + position.y * 5.0 + position.x * 3.0) * 0.006 + sin(time * 0.37 + position.z * 9.0) * 0.004);`)
    }
    m.customProgramCacheKey = () => 'deep'
    return m
  }
  /** x and z are where the one who looks stands, from the middle of the hatch. */
  update(dt: number, t: number, x: number, z: number, { mad, glad, full, near }: Mood): void {
    const slow = (rate: number) => 1 - Math.exp(-dt * rate), far = Math.hypot(x, z)
    TIME.value = t
    // It leans after you, late.
    this.yaw += (Math.max(-0.2, Math.min(0.2, x * 0.12)) - this.yaw) * slow(1.2)
    this.tip += ((near ? 0.05 : -0.03) - this.tip) * slow(0.9)
    this.bulk.rotation.set(-this.tip * 0.6 + Math.sin(t * 0.31) * 0.012, this.yaw * 0.6, Math.sin(t * 0.23) * 0.02 - this.yaw * 0.25)
    this.bulk.position.set(Math.sin(t * 0.4) * 0.015, Math.sin(t * 0.9) * 0.016 + (near ? 0.02 : -0.06) + this.tip * 0.4, Math.cos(t * 0.33) * 0.012)
    this.tone.lerp(TONE.set(mad ? '#ff3a1a' : glad ? '#ffe27a' : '#ff9f1c'), slow(4))
    this.wide += ((mad ? 0.18 : glad ? 0.62 : near ? 0.46 : 0.3) + Math.sin(t * 0.7) * 0.03 - this.wide) * slow(3)
    this.clear.userData.wide.value = this.wide
    this.clear.userData.iris.value.copy(this.tone)
    this.pairs.forEach((p, i) => {
      p.next -= dt
      if (p.next < 0) { p.open = p.shy ? !(p.open || full) : !p.open; p.next = p.shy ? 2 + Math.random() * 5 : p.open ? 2 + Math.random() * 4.5 : 0.16 }
      const want = p.open ? (full && !p.shy ? 0.62 : mad ? 0.66 : glad ? 1.2 : 0.9) : 0
      p.eyes.forEach((e, k) => {
        e.open += (want - e.open) * slow(want < e.open ? 22 : 7)
        // Lids meet a little below the middle, and slant when it is cross.
        e.up.rotation.x = 0.16 - e.open * 0.86; e.low.rotation.x = 0.16 + e.open * 0.50
        e.up.rotation.z = e.low.rotation.z = (mad ? 0.32 : glad ? -0.14 : 0.05) * (k ? 1 : -1)
        TO.set(x, 1.45, z).sub(e.root.position).applyAxisAngle(X, -TILT)
        const jump = Math.sin(Math.floor(t * 0.8 + i * 1.7) * 37.7) * 0.05, look = Math.min(1, far * 2)
        e.ball.rotation.y += (Math.atan2(TO.x, TO.z) * 0.8 * look + jump - e.ball.rotation.y) * slow(9)
        e.ball.rotation.x += (Math.atan2(-TO.y, Math.hypot(TO.x, TO.z)) * 0.8 * look + jump * 0.6 - e.ball.rotation.x) * slow(9)
      })
    })
  }
}
const X = new Vector3(1, 0, 0), TONE = new Color()
