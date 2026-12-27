import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, FrontSide, Group, InstancedMesh, Mesh, OneFactor, OneMinusSrcAlphaFactor, SRGBColorSpace, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, Euler, Quaternion, SphereGeometry, TorusGeometry, Vector3, LatheGeometry, Vector2, MeshStandardMaterial, AdditiveBlending, type Object3D, PlaneGeometry, ShaderMaterial, Vector4 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { StandKind } from '../sim/stands'
import { BUMPS, layerOf, MATS, matOf, pieces, SKINS } from './gfx'

type V = [number, number, number]
/** While this is set, round shapes are built from about half as many sides and boxes keep sharp edges. Only goods for low graphics are built that way. */
export const detail = { rough: false, /** Low graphics: `own` picks the light versions of models. */ low: false }
export const sides = (n: number, least = 4) => (detail.rough ? Math.min(n, Math.max(least, Math.round(n * 0.5))) : n)
/** One coloured piece of a model: shape, colour, position, rotation, how much light it gives, its shine: 1 for metal, down to -1 for wet glass, and which surface it is made of. */
export type Part = [BufferGeometry, string, V, V?, number?, number?, string?]
/** Edges are cut a little, so they catch the light. Tiny boxes stay plain. */
export function box(x: number, y: number, z: number): BufferGeometry {
  const least = Math.min(x, y, z)
  return least < 0.028 || detail.rough ? new BoxGeometry(x, y, z) : new RoundedBoxGeometry(x, y, z, 1, Math.min(0.022, least * 0.24))
}
/** A shape turned on a wheel, from [radius, height] pairs. `flat` squeezes it front to back. */
export const turned = (points: [number, number][], n = 16, flat = 1): BufferGeometry => new LatheGeometry(points.map(p => new Vector2(...p)), sides(n, 5)).scale(1, 1, flat)
export const oval = (x: number, y: number, z: number, n = 14): BufferGeometry => new SphereGeometry(1, sides(n, 5), sides(Math.max(7, n - 4))).scale(x, y, z)
export const tube = (r0: number, r1: number, h: number, n = 10) => new CylinderGeometry(r0, r1, h, sides(n))
export const ball = (r: number, n = 10) => new SphereGeometry(r, sides(n), sides(Math.max(6, n - 2), 3))
export const cone = (r: number, h: number, n = 10) => new ConeGeometry(r, h, sides(n))
export const rock = (r: number) => new IcosahedronGeometry(r, 0)
export const ring = (r: number, t: number) => new TorusGeometry(r, t, sides(6, 3), sides(14))

const METALS = new Set(['#b9c2c9', '#7d858b', '#d9a441', '#828b92', '#c3ccd4', '#dfe7ec', '#dfe6ec', '#8b949b', '#9aa4ab', '#c9d2d8', '#2b2420', '#2d2f33', '#3d4046'])
const GLOWS: Record<string, number> = { '#ffb347': 3.2, '#8fd0ff': 0.7, '#ffe07a': 0.9, '#a9c8ff': 0.5, '#6fc7ff': 0.6 }

/** One material for every model. Each point says which of the shared surfaces it is made of, so whole rooms of different stuff are one draw. */
const made: MeshStandardMaterial[] = []
/** Leaves out relief and fine variation, for slow graphics. */
export function plain(on: boolean): void { detail.low = on; for (const m of made) { if (on) m.defines!.PLAIN = ''; else delete m.defines!.PLAIN; m.needsUpdate = true } glass.side = on ? FrontSide : DoubleSide; glass.needsUpdate = true }
/** Surfaces with a nap or down that catches light at its edge, as cloth and fur do. */
const SOFT = Float32Array.from(MATS, n => ({ cloth: 0.7, linen: 0.6, wool: 1, velvet: 1.4, tartan: 0.7, fur: 1.2, skin: 0.35, moss: 0.6 } as Record<string, number>)[n] ?? 0)
/** Per point: `color` tints the surface; `layer` picks it; `surf` is polish (up to 1, or -1 for wet) and glow. `grain` is how much large, slow variation breaks up the repeats. */
export function surfaces(grain: number): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1 })
  m.defines = { ...m.defines, GRAIN: grain.toFixed(2) }
  m.onBeforeCompile = s => {
    s.uniforms.skins = { value: SKINS }
    s.uniforms.bumps = { value: BUMPS }
    s.uniforms.soft = { value: SOFT }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 surf; attribute float layer; uniform float soft[${MATS.length}]; varying vec2 vSurf; varying vec2 vLay; varying vec3 vSpot; flat varying float vLayer; flat varying float vSoft;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vSpot = position; vLay = uv; vLayer = layer; vSoft = soft[int(layer + 0.5)];\n#ifdef USE_INSTANCING\nvSpot += instanceMatrix[3].xyz * 3.1;\n#endif')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2DArray skins; uniform sampler2DArray bumps;
varying vec2 vSurf; varying vec2 vLay; varying vec3 vSpot; flat varying float vLayer; flat varying float vSoft; vec4 skinAt; vec4 bumpAt;
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float smooth3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
skinAt = texture(skins, vec3(vLay, vLayer));
diffuseColor.rgb *= skinAt.rgb;
#ifdef PLAIN
bumpAt = vec4(0.5, 0.5, 0.75, texture(bumps, vec3(vLay, vLayer), 6.0).a);
#else
bumpAt = texture(bumps, vec3(vLay, vLayer));
{
  // The same surface once more, over four times as wide and turned, only as light and dark: the eye no longer finds where it repeats.
  const vec3 w = vec3(0.3, 0.55, 0.15);
  float wide = dot(texture(skins, vec3(mat2(0.21, 0.09, -0.09, 0.21) * vLay + 0.37, vLayer)).rgb, w) / (dot(textureLod(skins, vec3(0.5, 0.5, vLayer), 12.0).rgb, w) + 0.01);
  diffuseColor.rgb *= mix(1.0, clamp(wide, 0.4, 1.7), 0.32);
  bumpAt.z = clamp(bumpAt.z * mix(1.0, 2.0 - clamp(wide, 0.6, 1.4), 0.25), 0.0, 1.0);
}
diffuseColor.rgb *= 1.0 + (smooth3(vSpot * 2.3 + 40.0) * 0.6 + smooth3(vSpot * 9.0) * 0.4 - 0.5) * 2.0 * GRAIN;
#endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(bumpAt.z * (1.0 - 0.5 * max(vSurf.x, 0.0)), 0.04, 1.0);\nroughnessFactor = mix(roughnessFactor, 0.07, max(-vSurf.x, 0.0));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = bumpAt.w;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifndef PLAIN
{
  vec3 q0 = dFdx(vViewPosition), q1 = dFdy(vViewPosition); vec2 s0 = dFdx(vLay), s1 = dFdy(vLay);
  vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float big = max(dot(T, T), dot(B, B)), k = big == 0.0 ? 0.0 : inversesqrt(big);
  // Water and glaze lie smooth over the relief.
  vec2 lean = (bumpAt.xy * 2.0 - 1.0) * (1.0 - 0.6 * max(-vSurf.x, 0.0));
  normal = normalize(-(T * lean.x + B * lean.y) * k + normal * sqrt(max(0.05, 1.0 - dot(lean, lean))));
  // Relief finer than a pixel turns into roughness instead of glitter.
  vec3 du = dFdx(normal), dv = dFdy(normal);
  roughnessFactor = sqrt(sqrt(min(1.0, pow(roughnessFactor, 4.0) + min(0.3, 0.5 * (dot(du, du) + dot(dv, dv))))));
}
#endif`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= skinAt.a; reflectedLight.directDiffuse *= mix(1.0, skinAt.a, 0.4); reflectedLight.indirectSpecular *= skinAt.a;\n#ifndef PLAIN\nreflectedLight.indirectDiffuse *= 1.0 + vSoft * 1.6 * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.0);\n#endif')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vSurf.y;')
  }
  made.push(m)
  return m
}
/** Thin coloured glass, drawn after everything solid. Vertex colour is its tint. Seen face on it is all but clear; towards its edges it takes on colour and mirrors a window and a lamp, as bright as the light that falls on it. */
export const glass = new MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide, envMapIntensity: 1.5, fog: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })
glass.onBeforeCompile = s => {
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
// How much of a lit square, "size" wide and high, is seen in direction r.
float pane(vec3 r, vec3 at, vec2 size, float bars) {
  vec3 x = normalize(vec3(at.z, 0.0, -at.x)), y = cross(at, x); float d = dot(r, at); if (d <= 0.0) return 0.0;
  vec2 p = vec2(dot(r, x), dot(r, y)) / d / size, q = smoothstep(vec2(1.0), vec2(0.86), abs(p));
  return q.x * q.y * mix(1.0, smoothstep(0.03, 0.09, abs(p.x)) * smoothstep(0.03, 0.09, abs(p.y)), bars);
}`).replace('#include <opaque_fragment>', `
vec3 toEye = normalize(vViewPosition), away = inverseTransformDirection(reflect(-toEye, normal), viewMatrix);
float rim = pow(1.0 - min(abs(dot(normal, toEye)), 1.0), 2.5);
vec3 lit = totalDiffuse / max(diffuseColor.rgb, vec3(0.04));
float bright = dot(lit, vec3(0.33));
vec3 shine = min(totalSpecular, vec3(3.0)) + bright * (0.25 + rim) * (vec3(0.8, 0.92, 1.0) * pane(away, normalize(vec3(0.45, 0.4, 0.8)), vec2(0.3, 0.42), 1.0) + vec3(1.0, 0.72, 0.42) * pane(away, normalize(vec3(-0.75, 0.3, 0.25)), vec2(0.16, 0.5), 0.0));
float body = mix(0.045, 0.6, rim);
gl_FragColor = vec4(lit * diffuseColor.rgb * body * 0.5 + shine, body);`)
}

/** Which surface an older part is made of, when it does not say: metals by their colour, browns are wood, the rest is plain. */
function guess(c: Color, shine: number): string {
  const { h, s, l } = c.getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace)
  if (shine > 0) return s > 0.35 && h > 0.05 && h < 0.17 ? 'brass' : l < 0.3 ? 'iron' : 'steel'
  return shine === 0 && h > 0.04 && h < 0.12 && s > 0.2 && s < 0.7 && l < 0.55 ? 'wood' : 'plain'
}
/** Lays a surface over a shape in metres, flat on whichever way each face looks, with the grain along its longest side. */
export function lay(g: BufferGeometry, metres: number): void {
  g.computeBoundingBox()
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = new Float32Array(p.count * 2), size = g.boundingBox!.getSize(new Vector3()).toArray(), long = size.indexOf(Math.max(...size))
  for (let i = 0; i < p.count; i += 3) {
    // One way for a whole triangle, or its corners would lie on different sides.
    const face = [0, 1, 2].map(k => Math.abs(n.getComponent(i, k) + n.getComponent(i + 1, k) + n.getComponent(i + 2, k))), f = face.indexOf(Math.max(...face))
    let [u, v] = f === 0 ? [2, 1] : f === 1 ? [0, 2] : [0, 1]
    if (u === long) [u, v] = [v, u]
    for (let k = i; k < i + 3; k++) uv.set([p.getComponent(k, u) / metres, p.getComponent(k, v) / metres], k * 2)
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2))
}

/** Joins pieces into one shape with colours baked in, so each model is a single draw. A part's colour is what it looks like on average: the surface only adds its pattern. */
export function build(parts: Part[]): BufferGeometry {
  const c = new Color(), m = new Matrix4(), q = new Quaternion(), one = new Vector3(1, 1, 1), clear: BufferGeometry[] = []
  const all = parts.map(([shape, color, at, turn = [0, 0, 0], own = GLOWS[color] ?? 0, shine = METALS.has(color) ? 1 : 0, name]) => {
    // What was built before may be shared, so it is copied.
    const g = shape.index ? shape.toNonIndexed() : shape.getAttribute('layer') ? shape.clone() : shape
    c.set(color)
    const mat = name ?? guess(c, shine), { metres, mean } = matOf(mat), n = g.getAttribute('position').count
    const again = !!g.getAttribute('layer')
    if (!again) { lay(g, metres); g.setAttribute('layer', new BufferAttribute(new Float32Array(n).fill(layerOf(mat)), 1)) }
    g.applyMatrix4(m.compose(new Vector3(...at), q.setFromEuler(new Euler(...turn)), one))
    if (shape.userData.glass) clear.push((shape.userData.glass as BufferGeometry).clone().applyMatrix4(m))
    const a = new Float32Array(n * 3), tint = again ? [c.r, c.g, c.b] : [c.r / mean[0], c.g / mean[1], c.b / mean[2]]
    // A shape may bring its own light and dark, such as strands of hair or a blush.
    const own3 = g.getAttribute('color')
    for (let i = 0; i < n; i++) a.set(own3 ? [tint[0] * own3.getX(i), tint[1] * own3.getY(i), tint[2] * own3.getZ(i)] : tint, i * 3)
    g.setAttribute('color', new BufferAttribute(a, 3))
    // A piece that was built before keeps its own surfaces.
    if (!g.getAttribute('surf')) {
      const surf = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) surf.set([shine > 0 ? 0 : shine, own], i * 2)
      g.setAttribute('surf', new BufferAttribute(surf, 2))
    }
    return g
  })
  const g = mergeGeometries(all)
  if (clear.length) g.userData.glass = mergeGeometries(clear)
  g.computeBoundingSphere()
  return g
}

const cut = new Map<string, BufferGeometry>()
/**
 * A model made in Blender (tools/gfx/kit.py), ready for `surfaces()`: `model('goods', 'dagger')` is node "dagger" of goods.glb with everything named "dagger" or "dagger/...".
 * Material names are surfaces, with options: "oak", "steel polish=0.5", "wax glow=2", "ceramic wet=0.6", "leather gain=4" (its vertex colour, which a file can only hold up to 1, times four). "glass" goes to `userData.glass`, a shape for the `glass` material, and marks made of "flame" to `userData.flames`: `mesh` lights them.
 * Shared: clone it before changing it.
 */
export function model(file: string, node: string): BufferGeometry {
  const key = `${file} ${node}`
  let g = cut.get(key)
  if (g) return g
  const solid: BufferGeometry[] = [], clear: BufferGeometry[] = [], flames: Vector4[] = []
  for (const p of pieces(file)) {
    if (p.node !== node && !p.node.startsWith(node + '/')) continue
    // A flame is a mark: where it stands and how high it is.
    if (p.material === 'flame') { const a = p.geometry.getAttribute('position'); for (let i = 0; i < a.count; i += 3) flames.push(new Vector4(a.getX(i), a.getY(i), a.getZ(i), a.getY(i + 1) - a.getY(i))); continue }
    const [name, ...rest] = p.material.split(' '), opt = Object.fromEntries(rest.map(x => x.split('='))) as Record<string, string>
    const s = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone(), n = s.getAttribute('position').count
    for (const extra of Object.keys(s.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(extra)) s.deleteAttribute(extra)
    const from = s.getAttribute('color'), color = new Float32Array(n * 3).fill(1), gain = Number(opt.gain ?? 1)
    if (from) for (let i = 0; i < n; i++) color.set([from.getX(i) * gain, from.getY(i) * gain, from.getZ(i) * gain], i * 3)
    s.setAttribute('color', new BufferAttribute(color, 3))
    if (!s.getAttribute('uv')) lay(s, name === 'glass' ? 1 : matOf(name).metres)
    if (name === 'glass') { clear.push(s); continue }
    const surf = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) surf.set([opt.wet ? -Number(opt.wet) : Number(opt.polish ?? 0), Number(opt.glow ?? 0)], i * 2)
    s.setAttribute('surf', new BufferAttribute(surf, 2))
    s.setAttribute('layer', new BufferAttribute(new Float32Array(n).fill(layerOf(name)), 1))
    solid.push(s)
  }
  if (!solid.length && !clear.length) throw new Error(`No model ${node} in ${file}`)
  g = solid.length ? mergeGeometries(solid) : new BufferGeometry()
  if (clear.length) g.userData.glass = mergeGeometries(clear)
  if (flames.length) g.userData.flames = flames
  if (solid.length) g.computeBoundingSphere()
  cut.set(key, g)
  return g
}
/** Casts a shadow and is not seen itself. */
const unseen = new MeshStandardMaterial({ colorWrite: false, depthWrite: false })
/** Every lamp draws its shadows anew, so a rich shape leaves that to a lighter one like it: `userData.shade`. */
function shaded(m: Mesh): void {
  const light = m.geometry.userData.shade as BufferGeometry | undefined
  if (!light || !m.castShadow) return
  const q = new Mesh(light, unseen)
  q.castShadow = true
  m.castShadow = false
  m.add(q)
}
/** A mesh of a shape, with its glass, if it has any, hung on it. */
export function mesh(g: BufferGeometry, material: MeshStandardMaterial, cast = true): Mesh {
  const m = new Mesh(g, material)
  m.castShadow = cast
  m.receiveShadow = true
  shaded(m)
  if (g.userData.glass) { const q = new Mesh(g.userData.glass as BufferGeometry, glass); q.renderOrder = 2; m.add(q) }
  for (const f of (g.userData.flames ?? []) as Vector4[]) { const q = burning(f.w); q.position.set(f.x, f.y, f.z); m.add(q) }
  return m
}
const tongue = new PlaneGeometry(1, 1).translate(0, 0.5, 0)
/** A living flame, always turned to whoever looks. The clock runs for all of them at once; each has its own way of moving by where it stands. */
const blaze = new ShaderMaterial({
  uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
  vertexShader: `uniform float time; varying vec2 vAt; varying float vSeed;
void main() {
  vec4 at = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); float size = length(modelMatrix[1].xyz);
  vSeed = fract(dot(at.xyz, vec3(3.17, 1.31, 5.71))) * 40.0;
  vAt = vec2(position.x * 2.0, position.y);
  vec3 out3 = cameraPosition - at.xyz; vec2 side = normalize(vec2(out3.z, -out3.x) + 1e-5);
  float lean = (sin(time * 2.3 + vSeed) * 0.05 + sin(time * 5.9 + vSeed * 2.0) * 0.035) * position.y * position.y;
  float wide = position.x + lean, high = (position.y * 1.3 - 0.12) * (1.0 + 0.07 * sin(time * 7.7 + vSeed * 3.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(at.xyz + vec3(side.x * wide, high, side.y * wide) * size, 1.0);
}`,
  fragmentShader: `uniform float time; varying vec2 vAt; varying float vSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float y = vAt.y; vec2 p = vAt; p.x += (soft(vec2(p.x * 1.5 + vSeed, y * 3.0 - time * 2.6)) - 0.5) * 0.34 * y;
  // A drop: round at the foot, drawn out to a tip.
  float half_ = 0.44 * pow(max(0.0, sin(3.14159 * pow(clamp(y * 1.04 + 0.02, 0.0, 1.0), 0.62))), 0.85) * (1.0 - 0.35 * y);
  float d = 1.0 - abs(p.x) / max(half_, 0.001), body = smoothstep(0.0, 0.75, d), core = smoothstep(0.35, 1.0, d) * smoothstep(0.98, 0.3, y);
  vec3 c = mix(vec3(0.75, 0.13, 0.015), vec3(1.0, 0.42, 0.08), body) * body + vec3(0.9, 0.62, 0.26) * core;
  // Blue at the wick, and dark just above it.
  float foot = smoothstep(0.24, 0.04, y); c = mix(c, vec3(0.12, 0.22, 0.75) * body, foot * 0.75);
  gl_FragColor = vec4(c * 2.4, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
})
/** A flame this high in metres, standing on its middle at the foot. Costs one small draw and gives no light of its own. */
export function burning(high = 0.12): Mesh {
  const m = new Mesh(tongue, blaze)
  m.scale.setScalar(high)
  m.renderOrder = 3
  m.onBeforeRender = () => { blaze.uniforms.time.value = performance.now() / 1000 % 1000 }
  return m
}
/** Many copies of a few shapes, such as a full shelf: each shape is one draw however many there are, and nothing is copied. Dispose with `unheap`. */
export function heap(all: [BufferGeometry, Matrix4][], material: MeshStandardMaterial, cast = true): Group {
  const by = new Map<BufferGeometry, Matrix4[]>(), out = new Group()
  for (const [g, m] of all) { const l = by.get(g); if (l) l.push(m); else by.set(g, [m]) }
  for (const [g, places] of by) for (const [shape, stuff] of [[g, material], [g.userData.glass as BufferGeometry | undefined, glass], [cast ? (g.userData.shade as BufferGeometry | undefined) : undefined, unseen]] as const) {
    if (!shape) continue
    const m = new InstancedMesh(shape, stuff, places.length)
    places.forEach((p, i) => m.setMatrixAt(i, p))
    m.computeBoundingSphere()
    m.castShadow = stuff === unseen || (cast && stuff === material && !g.userData.shade)
    m.receiveShadow = stuff === material
    if (stuff === glass) m.renderOrder = 2
    out.add(m)
  }
  return out
}
/** Frees the lists of places. The shapes themselves are shared and stay. */
export function unheap(g: Group): void { for (const o of g.children) if (o instanceof InstancedMesh) o.dispose(); g.removeFromParent() }
/** Where one thing stands, turned about its height. */
export const spot = (x: number, y: number, z: number, turn = 0, scale = 1): Matrix4 => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn), new Vector3(scale, scale, scale))

const GOLD = '#d9a441'
/** Everything below is modelled in tools/gfx/furniture*.py. Low graphics get the light version. Shapes are shared: clone before changing one. */
export const own = (node: string, file = 'furniture') => {
  const g = model(file, detail.low ? node + '@low' : node)
  g.userData.own = [node, file]
  if (!detail.low) g.userData.shade = model(file, node + '@low')
  return g
}
/** Gives fixtures already in place their full or light shapes, after the quality has changed. */
export function trade(root: Object3D): void {
  root.traverse(o => {
    if (!(o instanceof Mesh) || o.material === unseen) return
    const from = (o.geometry as BufferGeometry).userData.own as [string, string] | undefined
    if (!from) return
    const g = (o.geometry = own(...from)), clear = o.children.find(c => c instanceof Mesh && c.material === glass) as Mesh | undefined
    if (clear && g.userData.glass) clear.geometry = g.userData.glass as BufferGeometry
    shaded(o)
  })
}
/** A shape set down somewhere, with its glass and flames, as a copy that can be joined with others. */
export function moved(g: BufferGeometry, m: Matrix4): BufferGeometry {
  const out = g.clone().applyMatrix4(m), { glass, flames, shade } = g.userData as { glass?: BufferGeometry; flames?: Vector4[]; shade?: BufferGeometry }
  out.userData = {}
  if (glass) out.userData.glass = glass.clone().applyMatrix4(m)
  if (shade) out.userData.shade = shade.clone().applyMatrix4(m)
  if (flames) { const high = m.getMaxScaleOnAxis(); out.userData.flames = flames.map(f => { const at = new Vector3(f.x, f.y, f.z).applyMatrix4(m); return new Vector4(at.x, at.y, at.z, f.w * high) }) }
  return out
}
/** Joins shapes of the shared surfaces into one, with their glass and flames. */
export function joined(all: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(all)!, clear = all.flatMap(x => (x.userData.glass ? [x.userData.glass as BufferGeometry] : [])), flames = all.flatMap(x => (x.userData.flames ?? []) as Vector4[])
  if (clear.length) g.userData.glass = mergeGeometries(clear)
  // Only what is known to throw a shadow is in it: `shade: null` is a thing too small to matter.
  if (all.some(x => x.userData.shade)) g.userData.shade = mergeGeometries(all.flatMap(x => { const l = x.userData.shade as BufferGeometry | null | undefined; return l === null ? [] : [l ?? x] }))
  if (flames.length) g.userData.flames = flames
  g.computeBoundingSphere()
  return g
}

/** An open crate, bedded with straw up to 0.22. */
export const crate = () => own('crate')
export const BOARDS = [0.32, 0.98, 1.64]
/** Furniture facing +z: three boards of two or three places each. Each kind has its own wood and work, and something on top by which it is known from across the room. */
export const stand = (kind: StandKind, wide: boolean): BufferGeometry => own(kind + (wide ? '-wide' : ''), 'furniture_stands')
/** Where a place is on its board. The first six keep their order when a third column is added. */
export const spotOf = (place: number, wide: boolean) => ({ x: wide ? [-0.787, 0, 0.787][place < 6 ? place % 2 : 2] : place % 2 ? 0.59 : -0.59, row: [1, 2, 0][place < 6 ? Math.floor(place / 2) : place - 6] })
/** Customers at -x, you at +x. Its top is at 1.045. */
export const counter = () => own('counter')
export const rack = () => own('rack')
/** The rack before it is made taller: two boards, and little on them. */
export const lowRack = () => own('low_rack')
export const barrel = () => own('barrel')
/** Its flame belongs at 0, and it hangs by the ring at 0.28. */
export const lantern = () => own('lantern')
/** The mere shape of a flame, for one plain colour. `burning` is a living one. */
export const flame = () => new LatheGeometry([[0, -0.095], [0.014, -0.09], [0.026, -0.07], [0.029, -0.05], [0.024, -0.02], [0.014, 0.018], [0.006, 0.045], [0, 0.07]].map(p => new Vector2(...p)), sides(14, 6))
/** A nailed-up doorway: rooms that open later. */
export const boarded = () => own('boarded')
const boards: BufferGeometry[] = []
/** The notice board, with a sheet of paper for each open deal. */
export const board = (papers: number) => { const n = Math.min(6, papers); return (boards[n] ??= n ? joined([model('furniture', 'notice'), ...Array.from({ length: n }, (_, i) => model('furniture', `paper${i}`))]) : model('furniture', 'notice')) }
/** The trapdoor, shut, with its hinges at -z. `pit` is what is under it, `rim` the frame round it. */
export const hatch = () => own('hatch')
export const pit = () => own('pit')
export const rim = () => own('rim')
export const forge = () => own('forge')
/** Colours that are light themselves, for a material without shade. */
export const coals = () => own('coals')
export const brew = () => own('brew')
export const anvil = () => own('anvil')
export const bench = () => own('bench')
export const bed = () => own('bed')
/** A bed with a frame, for goblins who have come up in the world. */
export const cot = () => own('cot')
export const chest = () => own('chest')
/** Bunches of herbs drying under a beam. */
export const drying = () => own('drying')
/** Its arm reaches 0.4 towards +x, the hook at 2.52. */
export const lamppost = () => own('lamppost')
export const pine = (h: number) => build([[tube(0.09, 0.14, h * 0.3, 7), '#2a1d14', [0, h * 0.15, 0]], ...[0, 1, 2, 3].map((i): Part => [cone(h * (0.25 - i * 0.05), h * 0.36, 8), ['#16241d', '#1a2a21'][i % 2], [0, h * (0.36 + i * 0.18), 0], [0, i * 0.5, 0]])])
/** A narrow timbered house, seen from the street. */
export const timbers = (w: number, h: number) => build([
  ...[0.03, 0.46, 0.985].map((y): Part => [box(w + 0.1, 0.17, 0.12), '#2a1c12', [0, y * h, 0]]), ...[-0.5, -0.17, 0.17, 0.5].map((x): Part => [box(0.15, h, 0.1), '#2a1c12', [x * w, h / 2, 0]]),
  ...[-1, 1].map((i): Part => [box(0.12, h * 0.6, 0.08), '#2a1c12', [i * 0.335 * w, h * 0.72, 0], [0, 0, i * 0.62]]),
  [box(0.95, 1.95, 0.1), '#3a2616', [-w * 0.335, 0.98, 0]], [ball(0.035, 7), GOLD, [-w * 0.335 + 0.34, 1, 0.07]],
])
/** Only the corners of a box, to mark what can be used. */
export function corners(k = 0.2): number[] {
  const out: number[] = []
  for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) out.push(x, y, z, x - Math.sign(x) * k, y, z, x, y, z, x, y - Math.sign(y) * k, z, x, y, z, x, y, z - Math.sign(z) * k)
  return out
}
