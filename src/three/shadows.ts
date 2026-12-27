import { CubeDepthTexture, DepthFormat, DepthTexture, DoubleSide, InstancedMesh, LessEqualCompare, LinearFilter, type DirectionalLight, type Matrix4, Mesh, MeshBasicMaterial, type Object3D, OrthographicCamera, PerspectiveCamera, type PointLight, Scene, SkinnedMesh, Sphere, UnsignedIntType, Vector3, WebGLCubeRenderTarget, type WebGLRenderer, WebGLRenderTarget } from 'three'
import { EAST, FRONT } from '../sim/layout'

// Shadows of lamps and moon. Everything that stands still is drawn into them once and kept; each frame only adds what moves.

type Target = WebGLRenderTarget | WebGLCubeRenderTarget
type Light = PointLight | DirectionalLight
type Shadow = Light['shadow']
/** What is known of one thing that casts a shadow. */
interface Caster { mesh: Mesh; key: string; at: Float32Array; ball: Sphere; /** Seconds it has not moved. */ rest: number; /** Drawn into the kept shadows. */ kept: boolean; seen: number }
/** One light with its two sets of shadows: the kept ones, and those that are looked up, with moving things added. */
interface Map2 { shadow: Shadow; cube: boolean; at: Vector3; reach: number; still: Target; live: Target; stale: boolean; /** Nothing but kept shadows in `live`. */ clean: boolean; on: boolean; /** Just lit or moved, so it cannot wait. */ now: boolean }

const WAYS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(v => new Vector3(...v))
const UPS = [[0, -1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, -1, 0]].map(v => new Vector3(...v))
/** Seconds after which a thing counts as standing still. */
const SETTLED = 0.8
/** Nothing nearer to a lamp than this casts a shadow: the lantern round it. */
const NEAR = 0.24
/** Whether something is out under the sky, roughly. */
const outdoors = ({ center: { x, z }, radius: r }: Sphere) => z + r > FRONT - 1 || x + r > EAST - 1 || (z - r < -3 && x + r > 0)

export class Shadows {
  private readonly bag = new Scene()
  private readonly eye = new PerspectiveCamera(90, 1, NEAR, 14)
  private readonly casters = new Map<Mesh, Caster>()
  private readonly maps = new Map<Light, Map2>()
  private frame = 0

  constructor() {
    this.bag.matrixWorldAutoUpdate = false
    // Both sides, pushed back a little by how steep they are: no stripes, and thin things cast too.
    this.bag.overrideMaterial = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 })
  }

  private target(cube: boolean, size: number): Target {
    const t = cube ? new WebGLCubeRenderTarget(size) : new WebGLRenderTarget(size, size), d = cube ? new CubeDepthTexture(size, UnsignedIntType) : new DepthTexture(size, size, UnsignedIntType)
    d.format = DepthFormat
    d.compareFunction = LessEqualCompare
    d.minFilter = d.magFilter = LinearFilter
    t.depthTexture = d as DepthTexture
    return t
  }
  /** Gives a light its shadows. The moon is no cube. */
  give(light: Light, size: number, cube = true): void {
    const shadow = light.shadow
    shadow.autoUpdate = shadow.needsUpdate = false
    shadow.mapSize.set(size, size)
    const live = this.target(cube, size)
    shadow.map = live as WebGLRenderTarget
    this.maps.set(light, { shadow, cube, at: new Vector3(), reach: 0, still: this.target(cube, size), live, stale: true, clean: false, on: false, now: true })
  }
  /** Says where a light is now. Its shadows are drawn anew if it moved. */
  place(light: Light, on: boolean, reach = 14): void {
    const m = this.maps.get(light)
    if (!m) return
    m.on = on
    if (m.reach !== reach || !m.at.equals(light.position)) { m.reach = reach; m.at.copy(light.position); m.stale = m.now = true }
  }
  /** Kept shadows are out of date everywhere. */
  spoil(): void { for (const m of this.maps.values()) m.stale = true }
  drop(): void {
    for (const m of this.maps.values()) { for (const t of [m.still, m.live]) { t.depthTexture?.dispose(); t.dispose() } m.shadow.map = null }
    this.maps.clear()
    this.casters.clear()
    this.frame = 0
  }
  /** Things that move just now. */
  *moving(): Iterable<Mesh> { for (const c of this.casters.values()) if (!c.kept) yield c.mesh }

  private near = (m: Map2, ball: Sphere) => (m.cube ? m.at.distanceTo(ball.center) < m.reach + ball.radius : outdoors(ball))
  private soil(c: Caster): void { for (const m of this.maps.values()) if (this.near(m, c.ball)) m.stale = true }

  private look(o: Object3D, dt: number): void {
    if (!o.visible) return
    if (o instanceof Mesh && o.castShadow && o.layers.isEnabled(0) && o.geometry.getAttribute('position')) {
      const g = o.geometry, e = o.matrixWorld.elements, key = `${g.id} ${g.getAttribute('position').version} ${o instanceof InstancedMesh ? `${o.count} ${o.instanceMatrix.version}` : ''}`
      let c = this.casters.get(o)
      const fresh = !c
      if (!c) this.casters.set(o, (c = { mesh: o, key: '', at: new Float32Array(16), ball: new Sphere(), rest: this.frame === 1 && !(o instanceof SkinnedMesh) ? SETTLED : 0, kept: false, seen: 0 }))
      let same = c.key === key
      if (same) for (let i = 0; i < 16; i++) if (Math.abs(c.at[i] - e[i]) > 1e-4) { same = false; break }
      if (!same) {
        if (c.kept) { this.soil(c); c.kept = false }
        c.key = key
        c.at.set(e)
        if (!g.boundingSphere) g.computeBoundingSphere()
        const own = o instanceof InstancedMesh ? (o.boundingSphere ?? (o.computeBoundingSphere(), o.boundingSphere!)) : g.boundingSphere!
        c.ball.copy(own).applyMatrix4(o.matrixWorld as Matrix4)
        if (o instanceof SkinnedMesh) c.ball.radius *= 1.4
        if (!fresh) c.rest = 0
      } else if (!(o instanceof SkinnedMesh)) c.rest += dt
      if (!c.kept && c.rest >= SETTLED) { c.kept = true; this.soil(c) }
      c.seen = this.frame
    }
    for (const x of o.children) this.look(x, dt)
  }

  private shoot(renderer: WebGLRenderer, m: Map2, to: Target, meshes: Mesh[], fresh: boolean): void {
    this.bag.children = meshes
    for (let face = 0; face < (m.cube ? 6 : 1); face++) {
      renderer.setRenderTarget(to, face)
      if (fresh) renderer.clear()
      if (!meshes.length) continue
      if (m.cube) {
        this.eye.near = NEAR; this.eye.far = m.reach
        this.eye.up.copy(UPS[face])
        this.eye.position.copy(m.at)
        this.eye.lookAt(m.at.x + WAYS[face].x, m.at.y + WAYS[face].y, m.at.z + WAYS[face].z)
        this.eye.updateProjectionMatrix()
        renderer.render(this.bag, this.eye)
      } else renderer.render(this.bag, m.shadow.camera as OrthographicCamera)
    }
    this.bag.children = []
  }
  /** The kept shadows, copied to where they are looked up. */
  private copy(renderer: WebGLRenderer, m: Map2): void {
    const gl = renderer.getContext() as WebGL2RenderingContext, { state, properties } = renderer as unknown as { state: { bindFramebuffer(to: number, f: WebGLFramebuffer | null): void }; properties: { get(o: object): { __webglFramebuffer: WebGLFramebuffer | WebGLFramebuffer[] } } }, size = m.still.width
    for (let face = 0; face < (m.cube ? 6 : 1); face++) {
      const [from, to] = [m.still, m.live].map(t => { const f = properties.get(t).__webglFramebuffer; return Array.isArray(f) ? f[face] : f })
      state.bindFramebuffer(gl.READ_FRAMEBUFFER, from)
      state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to)
      gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
    }
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
  }

  /** Brings all shadows up to date, just before the picture is drawn. The scene's places in the world must be known. */
  update(renderer: WebGLRenderer, scene: Scene, dt: number): void {
    if (!this.maps.size) return
    this.frame++
    this.look(scene, dt)
    for (const [o, c] of this.casters) if (c.seen !== this.frame) { if (c.kept) this.soil(c); this.casters.delete(o) }
    const clear = renderer.autoClear, target = renderer.getRenderTarget()
    renderer.autoClear = false
    let budget = 1
    for (const [light, m] of this.maps) {
      if (!m.on) continue
      const now = m.now
      if (m.cube) { m.shadow.matrix.makeTranslation(-m.at.x, -m.at.y, -m.at.z); Object.assign(m.shadow.camera, { near: NEAR, far: m.reach }) }
      else m.shadow.updateMatrices(light as DirectionalLight & PointLight)
      // Lamps that have just been lit are drawn at once. Others may wait their turn for a few frames.
      if (m.stale && (now || budget > 0)) {
        if (!now) budget--
        this.shoot(renderer, m, m.still, this.pick(m, true), true)
        m.stale = m.now = false
        if (!made(renderer, m.live)) this.shoot(renderer, m, m.live, [], true)
        this.copy(renderer, m)
        m.clean = true
      }
      const movers = this.pick(m, false)
      if (!movers.length && m.clean) continue
      if (!m.clean) this.copy(renderer, m)
      if (movers.length) this.shoot(renderer, m, m.live, movers, false)
      m.clean = !movers.length
    }
    renderer.autoClear = clear
    renderer.setRenderTarget(target)
  }
  private pick(m: Map2, kept: boolean): Mesh[] { const out: Mesh[] = []; for (const c of this.casters.values()) if (c.kept === kept && this.near(m, c.ball)) out.push(c.mesh); return out }
}
/** Whether a set of shadows has its place on the graphics card yet. */
const made = (renderer: WebGLRenderer, t: Target): boolean => !!(renderer as unknown as { properties: { get(o: object): { __webglFramebuffer?: unknown } } }).properties.get(t).__webglFramebuffer
