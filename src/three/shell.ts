import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, MeshStandardMaterial, Scene, ShaderMaterial, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { FRONT, EAST } from '../sim/layout'
import { layerOf, pieces } from './gfx'
import { surfaces } from './models'
import type { Tint } from './season'

// The player's own building, made by tools/gfx/shell.py: every board, stone and shingle is a shape of its own.

/** One part of the building, kept indexed: it is far too large to spell out each corner of each triangle. */
function part(file: string, node: string): BufferGeometry {
  const all = pieces(file).filter(p => p.node === node).map(({ geometry, material }) => {
    const g = new BufferGeometry(), [name, ...opt] = material.split(' '), o = Object.fromEntries(opt.map(x => x.split('='))) as Record<string, string>, n = geometry.getAttribute('position').count, from = geometry.getAttribute('color')
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, geometry.getAttribute(k))
    const color = new Float32Array(n * 3), surf = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) { color.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3); surf.set([o.wet ? -Number(o.wet) : Number(o.polish ?? 0), Number(o.glow ?? 0)], i * 2) }
    g.setAttribute('color', new BufferAttribute(color, 3)).setAttribute('surf', new BufferAttribute(surf, 2)).setAttribute('layer', new BufferAttribute(new Float32Array(n).fill(layerOf(name)), 1))
    return g.setIndex(geometry.index)
  })
  if (!all.length) throw new Error(`No ${node} in ${file}`)
  return mergeGeometries(all)
}

/** A surface that can be snowed on, on whatever looks up. */
function outdoors(): { material: MeshStandardMaterial; snow: { value: number } } {
  const material = surfaces(0.16), snow = { value: 0 }, base = material.onBeforeCompile
  material.onBeforeCompile = (s, r) => {
    base.call(material, s, r)
    s.uniforms.snow = snow
    s.vertexShader = s.vertexShader.replace('varying vec2 vSurf;', 'varying vec2 vSurf; varying float vUp;').replace('vSurf = surf;', 'vSurf = surf; vUp = normal.y;')
    s.fragmentShader = s.fragmentShader.replace('varying vec2 vSurf;', 'varying vec2 vSurf; varying float vUp; uniform float snow;').replace('#include <roughnessmap_fragment>', `
float lies = smoothstep(1.0 - snow * 1.1, 1.35 - snow, vUp * 0.75 + smooth3(vSpot * 1.3) * 0.4 + smooth3(vSpot * 7.0) * 0.12) * step(0.01, snow) * smoothstep(0.1, 0.4, vUp);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.5, 0.63) * (0.9 + 0.2 * smooth3(vSpot * 3.0)), lies);
bumpAt = mix(bumpAt, vec4(0.5, 0.5, 0.75, 0.0), lies * 0.85);
#include <roughnessmap_fragment>`)
  }
  return { material, snow }
}

/** Moonlight in the dusty air under each window, along the way the moon shines. Thin sheets through it, faint from the side, so it has a body from wherever you look. */
function shafts(): Mesh {
  const way = new Vector3(-9, -15, -11).normalize(), at: number[] = [], normal: number[] = [], uv: number[] = [], LONG = 3.3, N = 9
  const sheet = (a: Vector3, b: Vector3) => {
    const c = a.clone().addScaledVector(way, LONG), d = b.clone().addScaledVector(way, LONG), n = b.clone().sub(a).cross(way).normalize()
    for (const [p, u, v] of [[a, 0, 0], [b, 1, 0], [d, 1, 1], [a, 0, 0], [d, 1, 1], [c, 0, 1]] as const) { at.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); uv.push(u, v) }
  }
  const under = (put: (across: number, y: number) => Vector3) => { for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const k = (i + 0.5) / N; sheet(put(s * (0.05 + k * 0.55), 1.44), put(s * (0.05 + k * 0.55), 2.46)); sheet(put(s * 0.05, 1.44 + k * 1.02), put(s * 0.6, 1.44 + k * 1.02)) } }
  for (const x of [1.2, 4, 6.8]) under((d, y) => new Vector3(x + d, y, FRONT - 0.03))
  for (const z of [0.9, 4.4]) under((d, y) => new Vector3(EAST - 0.03, y, z + d))
  const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)).setAttribute('normal', new Float32BufferAttribute(normal, 3)).setAttribute('uv', new Float32BufferAttribute(uv, 2))
  const m = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    vertexShader: 'varying vec3 vAt; varying vec3 vN; varying vec2 vUv; void main() { vAt = position; vN = normal; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vAt; varying vec3 vN; varying vec2 vUv;
void main() {
  vec3 to = cameraPosition - vAt; float far = length(to), a = abs(dot(to / far, vN));
  float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x), along = exp(-vUv.y * 2.1) * smoothstep(1.0, 0.6, vUv.y) * smoothstep(0.0, 0.06, vUv.y);
  gl_FragColor = vec4(vec3(0.24, 0.32, 0.50) * a * edge * along * smoothstep(0.3, 1.6, far) * smoothstep(0.0, 0.3, vAt.y) * 0.022, 1.0);
}` }))
  m.renderOrder = 3
  return m
}

/** What throws shadows of its own. Everything else is backed by the plain walls of "blocker", which nobody sees. */
const CASTS = ['shop-beams', 'store-beams', 'work-beams', 'doors']
const INDOORS = ['shop-floor', 'shop-walls/front', 'shop-walls/back', 'shop-walls/west', 'shop-walls/east', 'shop-ceiling', 'shop-beams', 'store-walls', 'store-floor', 'store-ceiling', 'store-beams', 'work-walls', 'work-floor', 'work-ceiling', 'work-beams', 'doors', 'windows', 'rug']
const OUTDOORS = ['front', 'sides/east', 'sides/yard', 'sides/west', 'sides/annex', 'gables', 'chimneys', 'yard-fence', 'low-wall/a', 'low-wall/b', 'low-wall/c', 'low-wall/d', 'low-wall/w']
/** Tops of its chimneys, for the smoke. */
export const CHIMNEYS: [number, number, number][] = [[7.3, 11.1, 0.7], [-10.8, 7.2, -8.45]]
export const RUG: [x: number, z: number] = [-0.9, 1.6]
export interface Shell { /** Every board and stone, or only the large shapes. */ rich(on: boolean): void; tint(t: Tint): void }
export function buildShell(scene: Scene, indoors: MeshStandardMaterial): Shell {
  const earth = outdoors(), roof = outdoors(), rest = outdoors(), meshes: [string, Mesh][] = [], beams = shafts()
  const put = (node: string, m: MeshStandardMaterial | MeshBasicMaterial) => { const q = new Mesh(new BufferGeometry(), m); q.castShadow = m instanceof MeshBasicMaterial || CASTS.includes(node); q.receiveShadow = !(m instanceof MeshBasicMaterial); scene.add(q); meshes.push([node, q]); return q }
  for (const n of INDOORS) put(n, indoors)
  for (const n of OUTDOORS) put(n, rest.material)
  put('yard', earth.material); put('roof', roof.material)
  put('blocker', new MeshBasicMaterial({ colorWrite: false, depthWrite: false }))
  meshes.find(([n]) => n === 'rug')![1].position.set(RUG[0], 0, RUG[1])
  scene.add(beams)
  const made = new Map<string, BufferGeometry>()
  const snowed = (o: typeof earth, [r, g, b]: Tint['ground'], most: number) => { const deep = Math.min(1, Math.max(0, (r - 1.5) / 2)); o.snow.value = deep * most; if (deep) o.material.color.setRGB(1, 1, 1); else o.material.color.setRGB(r, g, b) }
  return {
    rich(on) {
      const file = on ? 'shell' : 'shell_low'
      for (const [node, m] of meshes) { const key = `${file} ${node}`; let g = made.get(key); if (!g) made.set(key, (g = part(file, node))); m.geometry = g }
      beams.visible = on
    },
    tint({ ground, roofs }) { snowed(earth, ground, 0.75); snowed(roof, roofs, 0.95); snowed(rest, [roofs[0] > 1.5 ? roofs[0] : 1, 1, 1], 0.6) },
  }
}
