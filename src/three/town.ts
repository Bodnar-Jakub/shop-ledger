import { glow } from './textures'
import { SETBACK, FRONT, RIVAL_SHOP, RIVAL_COUNTER, RIVAL_FRONT, MARKET_FENCES, HATCH, RIVAL_WALLS, EAST } from '../sim/layout'
import { LENT } from './lights'
import { PINES } from './season'
import { around, HEIGHT, solid, type Mason, solidDark } from './mason'
import { pine, timbers, lamppost, flame, lantern } from './models'
import { Sprite, AdditiveBlending, ShaderMaterial, SpriteMaterial, Scene, Group, SphereGeometry, MeshBasicMaterial, BoxGeometry, BackSide, Mesh } from 'three'

/** Everything outside the player's own building that never moves: ground, sky, trees, the town across the street and the rival's shop. */
export interface Town { chimneys: [number, number, number][]; /** The rival's shop, drawn only near it. */ market: Group; dome: Mesh; flicker(t: number): void }
export function buildTown({ scene, shared, slab, block, grown, roof, fences, face, put, settle, into, cold, warm }: Mason): Town {
  slab({ x0: -30, x1: 52, z0: FRONT, z1: 27 }, shared.cobble, -0.01)
  for (const r of around({ x0: -30, x1: 52, z0: -30, z1: FRONT }, HATCH)) slab(r, shared.dirt, -0.02)
  // The town across the street. Lights go on and out behind its windows.
  const chimneys: [number, number, number][] = [], panes: { mesh: Mesh; lit: boolean }[] = []
  for (let i = 0; i < 12; i++) {
    const h = 3.7 + ((i * 37) % 5) * 0.55, w = 4.6 + ((i * 13) % 3) * 0.5, x = -20 + i * 5.9, z = FRONT + 7.4 + (i % 3) * 0.5
    block({ x0: x - w / 2, x1: x + w / 2, z0: z, z1: z + 4.5 }, h, shared.town)
    const t = new Mesh(timbers(w, h), solid); t.position.set(x, 0, z - 0.02); t.rotation.y = Math.PI; scene.add(t)
    roof(x, h + 0.95, z + 2.2, w - 0.2, 4.4, 0.62, 0.9)
    block({ x0: x + w * 0.22, x1: x + w * 0.22 + 0.5, z0: z + 2.6, z1: z + 3.1 }, 1.9, shared.stone, h + 0.9)
    if (i % 2) chimneys.push([x + w * 0.22 + 0.25, h + 2.9, z + 2.85])
    for (const [dx, y] of [[0, h * 0.7], [-w * 0.335, h * 0.72], [0, h * 0.25]]) if ((i * 7 + Math.round(y * 3)) % 4) { panes.push({ mesh: face(i % 4 === 3 ? cold : warm, 0.72, 0.82, x - dx, y, z - 0.06, Math.PI), lit: i % 4 !== 3 }); for (const [q, e, a, b] of [[0, 0.44, 0.9, 0.07], [0, -0.46, 1, 0.08], [0.4, 0, 0.07, 0.9], [-0.4, 0, 0.07, 0.9]]) block({ x0: x - dx + q - a / 2, x1: x - dx + q + a / 2, z0: z - 0.13, z1: z }, b, shared.beam, y + e - b / 2) }
  }
  const dome = sky(scene)

  for (const [x, z, h] of PINES) put(pine(h), x, z, x)
  for (const [x, turn] of [[-6.4, Math.PI / 2], [6.2, Math.PI / 2]]) put(lamppost(), x, FRONT + 4.95, turn)
  settle()
  // The market is joined apart, so that indoors none of it is drawn.
  const market = new Group()
  into(market)
  fences(MARKET_FENCES)
  slab(RIVAL_SHOP, shared.wood)
  for (const [x0, x1] of [[EAST, RIVAL_SHOP.x0], [RIVAL_SHOP.x1, 29.5]]) slab({ x0, x1, z0: SETBACK, z1: FRONT }, shared.cobble, -0.01)
  slab(RIVAL_SHOP, shared.ceiling, HEIGHT, true)
  for (const r of RIVAL_WALLS) {
    block(r, HEIGHT, shared.town)
    block(grown(r, 0.02), 0.9, shared.panel)
    block(grown(r, 0.045), 0.07, shared.beam, 0.9)
    block(grown(r, 0.03), 0.12, shared.beam, HEIGHT - 0.36)
  }
  const [open0, open1] = RIVAL_FRONT, { x0: left, x1: right } = RIVAL_SHOP
  block({ x0: open0, x1: open1, z0: FRONT - 0.15, z1: FRONT + 0.15 }, HEIGHT - 2.6, shared.panel, 2.6)
  block({ x0: open0, x1: open1, z0: FRONT - 0.18, z1: FRONT + 0.18 }, 0.14, shared.beam, 2.55)
  block(RIVAL_COUNTER, 0.96, shared.panel)
  block(grown(RIVAL_COUNTER, 0.06), 0.07, shared.beam, 0.96)
  for (const x of [left, open0, open1, right]) block({ x0: x - 0.12, x1: x + 0.12, z0: FRONT - 0.2, z1: FRONT + 0.2 }, HEIGHT, shared.beam)
  block({ x0: left - 0.3, x1: right + 0.3, z0: RIVAL_SHOP.z0 - 0.3, z1: FRONT + 0.3 }, 0.18, shared.panel, HEIGHT + 0.01)
  roof((left + right) / 2, HEIGHT + 1, (RIVAL_SHOP.z0 + FRONT) / 2, right - left + 0.3, FRONT - RIVAL_SHOP.z0 + 0.3)
  const body = lantern(), fire = flame(), halo = glow()
  for (const v of Object.values(LENT)) {
    const f = new Mesh(fire, new MeshBasicMaterial({ color: '#ffd08a' })), l = new Mesh(body, solid), h = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }))
    for (const o of [f, l, h]) o.position.set(...v)
    f.scale.setScalar(0.9)
    h.scale.setScalar(1.3)
    market.add(f, l, h)
    if (v[2] > FRONT + 4) put(lamppost(), v[0] - 0.2, FRONT + 4.95, Math.PI / 2)
    else { const cord = new Mesh(new BoxGeometry(0.015, HEIGHT - v[1], 0.015), solidDark); cord.position.set(v[0], (HEIGHT + v[1]) / 2 + 0.1, v[2]); market.add(cord) }
  }
  settle()
  scene.add(market)
  return { chimneys, market, dome, flicker(t) {
      // Most stay as they are. Now and then someone goes to bed, or cannot sleep.
      panes.forEach((p, i) => { const h = Math.sin(Math.floor(t / 35 + i * 0.37) * 12.9 + i * 78.2) * 43758.5; p.mesh.material = (h - Math.floor(h) < 0.25 ? !p.lit : p.lit) ? warm : cold })
  } }
}
/** Night: a dark dome that pales towards the rooftops, with stars and a moon. */
function sky(scene: Scene): Mesh {
  const dome = new Mesh(new SphereGeometry(60, 32, 16), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vWay; void main() { vWay = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vWay;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vWay);
  vec3 c = mix(vec3(0.020, 0.030, 0.058), vec3(0.004, 0.006, 0.016), smoothstep(0.0, 0.6, d.y));
  vec3 q = d * 90.0, i = floor(q); float s = hash(i);
  c += vec3(0.8, 0.87, 1.0) * step(0.985, s) * smoothstep(0.42, 0.0, length(fract(q) - 0.5)) * smoothstep(0.05, 0.4, d.y) * (0.3 + 0.9 * fract(s * 91.0));
  vec3 m = normalize(vec3(0.55, 0.62, 0.75)); float a = dot(d, m);
  c += vec3(0.85, 0.9, 1.0) * smoothstep(0.99885, 0.9992, a) * 1.1 + vec3(0.10, 0.14, 0.24) * pow(max(a, 0.0), 60.0) * 0.6;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}` }))
  dome.frustumCulled = false
  scene.add(dome)
  return dome
}
