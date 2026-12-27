import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DynamicDrawUsage, Mesh, NormalBlending, PlaneGeometry, Points, ShaderMaterial, Vector3, Vector4 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Smoke, breath, dust, sparks and flames: soft things made of nothing but light.

/** Four ragged puffs in one picture, or four soft sparks. */
function wisps(spark: boolean): CanvasTexture {
  const n = 256, half = n / 2, c = document.createElement('canvas'), g = c.getContext('2d')!, d = g.createImageData((c.width = n), (c.height = n))
  const hash = (x: number, y: number, k: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v) }
  const smooth = (x: number, y: number, k: number) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j, k) * (1 - u) + hash(i + 1, j, k) * u) * (1 - v) + (hash(i, j + 1, k) * (1 - u) + hash(i + 1, j + 1, k) * u) * v }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = (x < half ? 0 : 1) + (y < half ? 0 : 2), px = ((x % half) + 0.5) / half - 0.5, py = ((y % half) + 0.5) / half - 0.5, r = Math.hypot(px, py) * 2
    let a = Math.max(0, 1 - r)
    if (spark) a = a ** 2.5
    else {
      let cloud = 0
      for (let o = 0, f = 4, w = 0.5; o < 5; o++, f *= 2, w /= 2) cloud += smooth(px * f + 9, py * f + 5, k * 7 + o) * w
      a = Math.min(1, Math.max(0, a * 1.5 - 0.12 + (cloud - 0.5) * 1.5 * Math.min(1, a * 4))) * Math.min(1, a * 3)
      a = a * a * (3 - 2 * a)
    }
    d.data.set([255, 255, 255, a * 255], (y * n + x) * 4)
  }
  g.putImageData(d, 0, 0)
  return new CanvasTexture(c)
}
const pictures: { spark?: CanvasTexture; puff?: CanvasTexture } = {}

export interface Puff { /** Across, in metres, at first and at the end. */ from: number; to: number; /** Seconds. */ life: number; alpha: number; color: Color; /** Metres a second it is lifted. */ lift?: number; /** How soon it loses its push. */ drag?: number; /** How much air takes it along and about. */ drift?: number }
/** Puffs or sparks that rise, spread and fade: one draw, however many. */
export class Puffs {
  readonly points: Points<BufferGeometry, ShaderMaterial>
  private readonly live: { p: Vector3; v: Vector3; age: number; kind: Puff; seed: number }[] = []
  private next = 0
  constructor(private readonly most: number, private readonly sparks = false) {
    const g = new BufferGeometry(), many = (name: string, size: number) => { const a = new BufferAttribute(new Float32Array(most * size), size); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a) }
    many('position', 3); many('look', 4); many('tone', 3)
    const m = new ShaderMaterial({
      uniforms: { map: { value: (pictures[sparks ? 'spark' : 'puff'] ??= wisps(sparks)) }, high: { value: 720 }, haze: { value: 0.03 } }, transparent: true, depthWrite: false, blending: sparks ? AdditiveBlending : NormalBlending,
      vertexShader: `attribute vec4 look; attribute vec3 tone; uniform float high; uniform float haze; varying vec4 vTone; varying vec2 vTurn; varying float vKind;
void main() {
  vec4 at = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * at;
  gl_PointSize = look.x * high * projectionMatrix[1][1] * 0.5 / max(0.1, -at.z);
  float far = at.z * haze;
  // Close to the eye it thins out, or it would fill the picture.
  vTone = vec4(tone, look.y * exp(-far * far) * smoothstep(0.3, 1.4, -at.z)); vTurn = vec2(cos(look.z), sin(look.z)); vKind = look.w;
}`,
      fragmentShader: `uniform sampler2D map; varying vec4 vTone; varying vec2 vTurn; varying float vKind;
void main() {
  vec2 q = gl_PointCoord - 0.5; q = vec2(q.x * vTurn.x - q.y * vTurn.y, q.x * vTurn.y + q.y * vTurn.x);
  if (max(abs(q.x), abs(q.y)) > 0.49) discard;
  float k = floor(vKind + 0.5);
  gl_FragColor = vec4(vTone.rgb, vTone.a * texture2D(map, (q + 0.5) * 0.5 + 0.5 * vec2(mod(k, 2.0), floor(k / 2.0))).a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }), size = new Vector4()
    this.points = new Points(g, m)
    this.points.frustumCulled = false
    this.points.renderOrder = 3
    this.points.onBeforeRender = r => { m.uniforms.high.value = r.getCurrentViewport(size).w }
  }
  /** Lets one go. The oldest gives way when there are too many. */
  add(kind: Puff, x: number, y: number, z: number, vx = 0, vy = 0, vz = 0): void {
    const one = { p: new Vector3(x, y, z), v: new Vector3(vx, vy, vz), age: 0, kind, seed: Math.random() * 100 }
    if (this.live.length < this.most) this.live.push(one)
    else this.live[(this.next = (this.next + 1) % this.most)] = one
  }
  update(dt: number): void {
    const g = this.points.geometry, at = g.getAttribute('position'), look = g.getAttribute('look'), tone = g.getAttribute('tone')
    for (let i = this.live.length - 1; i >= 0; i--) {
      const o = this.live[i], { lift = 0, drag = 0.8, drift = 0 } = o.kind
      if ((o.age += dt) > o.kind.life) { this.live[i] = this.live.at(-1)!; this.live.pop(); continue }
      const slow = Math.exp(-drag * dt), t = o.age
      o.v.multiplyScalar(slow)
      o.p.addScaledVector(o.v, dt)
      o.p.y += lift * dt
      o.p.x += drift * (0.6 + 0.8 * Math.sin(t * 1.3 + o.seed)) * dt
      o.p.z += drift * 0.7 * Math.sin(t * 1.7 + o.seed * 2) * dt
    }
    this.live.forEach((o, i) => {
      const { from, to, life, alpha, color } = o.kind, k = o.age / life, size = from + (to - from) * Math.sqrt(k)
      at.setXYZ(i, o.p.x, o.p.y, o.p.z)
      look.setXYZW(i, size, alpha * Math.min(1, k * 9) * (1 - k) ** (this.sparks ? 0.6 : 1.5), o.seed + (Math.floor(o.seed) % 2 ? 0.25 : -0.25) * o.age, Math.floor(o.seed) % 4)
      tone.setXYZ(i, color.r, color.g, color.b)
    })
    g.setDrawRange(0, this.live.length)
    at.needsUpdate = look.needsUpdate = tone.needsUpdate = true
  }
  clear(): void { this.live.length = 0; this.update(0) }
}

/** A fire of licking tongues: a few sheets that always face you, with the flame drawn by its own noise. About `high` metres tall. */
export function blaze(wide: number, high: number, tongues: [x: number, z: number, size: number][]): Mesh<BufferGeometry, ShaderMaterial> {
  const g = mergeGeometries(tongues.map(([x, z, k], i) => {
    const q = new PlaneGeometry(2, 1).translate(0, 0.5, 0), n = q.getAttribute('position').count
    q.setAttribute('root', new BufferAttribute(new Float32Array(Array.from({ length: n }, () => [x, z, k, i * 3.7 + 1]).flat()), 4))
    return q
  }))!
  const m = new ShaderMaterial({
    uniforms: { time: { value: 0 }, size: { value: [wide, high] } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `attribute vec4 root; uniform vec2 size; varying vec2 vAt; varying float vSeed;
void main() {
  vec3 base = (modelMatrix * vec4(root.x, 0.0, root.y, 1.0)).xyz, eye = cameraPosition - base; eye.y = 0.0; eye = normalize(eye);
  vAt = position.xy; vSeed = root.w;
  // A little towards you, or the logs would cut it in half.
  gl_Position = projectionMatrix * viewMatrix * vec4(base + vec3(eye.z, 0.0, -eye.x) * position.x * size.x * root.z + vec3(0.0, position.y * size.y * root.z, 0.0) + eye * 0.08, 1.0);
}`,
    fragmentShader: `uniform float time; varying vec2 vAt; varying float vSeed;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float cloud(vec2 p) { float s = 0.0, w = 0.5; for (int i = 0; i < 4; i++) { s += noise(p) * w; p = p * 2.03 + 17.0; w *= 0.5; } return s; }
void main() {
  float y = vAt.y, t = time * 1.25;
  float x = vAt.x + (cloud(vec2(vSeed * 3.0, y * 1.6 - t * 1.1)) - 0.47) * 1.5 * y;
  float n = cloud(vec2(x * 2.6 + vSeed * 7.0, y * 1.9 - t * 1.9));
  float wide = 0.78 * pow(max(0.0, 1.0 - y), 0.75) * smoothstep(-0.12, 0.16, y);
  float body = 1.0 - abs(x) / max(wide, 0.001);
  float heat = body * 0.95 + 0.14 + (n - 0.52) * 2.0 - y * 0.42;
  float lit = smoothstep(0.0, 0.5, heat) * smoothstep(0.0, 0.07, y) * smoothstep(1.0, 0.8, y) * smoothstep(1.0, 0.85, abs(vAt.x));
  if (lit < 0.004) discard;
  vec3 c = mix(vec3(0.75, 0.09, 0.008), vec3(1.0, 0.33, 0.045), smoothstep(0.05, 0.6, heat));
  c = mix(c, vec3(1.0, 0.72, 0.28), smoothstep(0.55, 1.25, heat));
  gl_FragColor = vec4(c * (0.55 + 0.75 * smoothstep(0.1, 1.1, heat)), lit * 0.75);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  })
  const out = new Mesh(g, m)
  out.frustumCulled = false
  out.renderOrder = 4
  return out
}
