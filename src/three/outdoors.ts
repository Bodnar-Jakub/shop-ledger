import { BackSide, BufferAttribute, type BufferGeometry, Color, DoubleSide, type IUniform, type Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, ShaderMaterial, SphereGeometry, UniformsLib, UniformsUtils, Vector2, Vector3, Vector4 } from 'three'
import { EAST, FLOOR, FRONT, type Rect, RIVAL_SHOP, STOREROOM, WORKSHOP } from '../sim/layout'
import type { SeasonId } from '../sim/seasons'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BUMPS, layerOf, picture, pieces, SKINS } from './gfx'
import { surfaces } from './models'

// What everything under the open sky is drawn with: surfaces that snow settles on, wet stones, water, glass with rooms behind it, leaves and the sky.
// The time of year is a few numbers here, shared by all of them, so a new season redraws nothing.

/** Where the moon stands. */
export const MOON = new Vector3(0.44, 0.66, 0.6).normalize()
const ROOFED: Rect[] = [FLOOR, STOREROOM, WORKSHOP, RIVAL_SHOP], MOST = 12
const roofs = ROOFED.map(r => new Vector4(r.x0 - 0.15, r.z0 - 0.15, r.x1 + 0.15, r.z1 + 0.12))
const u = {
  time: { value: 0 }, /** 1 when snow lies. */ cover: { value: 0 }, /** Fallen damp: how wet the stones are. */ wet: { value: 0.5 },
  ground: { value: new Color(1, 1, 1) }, green: { value: new Color(1, 1, 1) }, roofed: { value: roofs },
  /** Lanterns by the doors across the street: place and strength. Real lamps would cost every pixel on screen. */ glims: { value: Array.from({ length: MOST }, () => new Vector4(0, -99, 0, 0)) },
  skins: { value: SKINS }, bumps: { value: BUMPS }, moon: { value: MOON },
}
/** Lights lanterns that never move. */
export function lit(at: Vector3[], power = 1): void { u.glims.value.forEach((g, i) => { if (at[i]) g.set(at[i].x, at[i].y, at[i].z, power); else g.set(0, -99, 0, 0) }) }

const COMMON = `
varying vec3 vWorld; uniform float time; uniform float cover; uniform float wet; uniform vec3 ground; uniform vec3 green; uniform vec4 roofed[${ROOFED.length}]; uniform vec4 glims[${MOST}]; uniform vec3 moon;
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soft2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
float cloud2(vec2 p) { return soft2(p) * 0.5 + soft2(p * 2.1 + 7.0) * 0.3 + soft2(p * 4.3 + 3.0) * 0.2; }
/** How far something is out in the open: nothing falls under a roof. */
float open(vec3 p) { for (int i = 0; i < ${ROOFED.length}; i++) if (p.y < 3.38 && p.x > roofed[i].x && p.x < roofed[i].z && p.z > roofed[i].y && p.z < roofed[i].w) return 0.0; return 1.0; }
const vec3 LAMP = vec3(1.0, 0.56, 0.22);
vec3 lanterns(vec3 p, vec3 n) { vec3 sum = vec3(0.0); for (int i = 0; i < ${MOST}; i++) { vec3 l = glims[i].xyz - p; float d = dot(l, l), k = max(0.0, 1.0 - d / 42.0); sum += LAMP * glims[i].w * k * k * (max(0.0, dot(n, l) / sqrt(d)) * 0.85 + 0.15) / (d + 0.35); } return sum * (1.0 + 0.05 * sin(time * 7.0 + p.x) * sin(time * 11.0)); }
/** The night sky as still water sees it. */
vec3 heaven(vec3 d) { float up = max(d.y, 0.0); return mix(vec3(0.030, 0.044, 0.085), vec3(0.008, 0.012, 0.030), smoothstep(0.0, 0.7, up)) + vec3(0.7, 0.8, 1.0) * (smoothstep(0.9975, 0.9988, dot(d, moon)) * 1.5 + pow(max(dot(d, moon), 0.0), 90.0) * 0.14); }
`
type Shader = { uniforms: Record<string, IUniform>; vertexShader: string; fragmentShader: string }
const world = (s: Shader) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld; uniform float time;').replace('#include <project_vertex>', `
{ vec4 at = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  at = instanceMatrix * at;
#endif
  vWorld = (modelMatrix * at).xyz; }
#include <project_vertex>`) }
let count = 0
/** Takes a material outdoors. `also` changes its program further. */
function outdoors<T extends MeshStandardMaterial>(m: T, also: (s: Shader) => void): T {
  const first = m.onBeforeCompile.bind(m), key = `outdoors ${count++}`
  m.onBeforeCompile = (s, r) => { first(s, r); Object.assign(s.uniforms, u); world(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON); also(s) }
  m.customProgramCacheKey = () => key
  return m
}
// The room that lights things indoors has no say out here, where the sky does.
const DIM = '#include <aomap_fragment>\nreflectedLight.indirectSpecular *= 0.35; reflectedLight.indirectDiffuse *= vec3(0.95, 1.02, 1.22);'

/** Stone, wood and tiles under the sky. With `floor` it is the ground: it can be wet, grass grows over it, and feet have worn the snow. */
function weathered(floor: boolean): MeshStandardMaterial {
  const m = outdoors(surfaces(floor ? 0.2 : 0.14), s => {
    if (floor) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float grown; varying float vGrown;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrown = grown;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGrown; float over; float damp;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>')
    }
    s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>', `
{
  vec3 flatly = normalize(vNormal), upright = inverseTransformDirection(flatly, viewMatrix), bumpy = inverseTransformDirection(normal, viewMatrix);
  float rough1 = cloud2(vWorld.xz * 1.7), rough2 = cloud2(vWorld.xz * 0.55 + 9.0);
${floor ? `
  over = smoothstep(0.3, 0.62, vGrown + (rough1 - 0.5) * 0.9);
  if (over > 0.0) { vec4 g = texture(skins, vec3(vWorld.xz * 0.31, ${layerOf('grass')}.0)); diffuseColor.rgb = mix(diffuseColor.rgb, g.rgb * vec3(0.42, 0.72, 0.62) * green * (0.6 + rough2 * 0.7), over); roughnessFactor = mix(roughnessFactor, 0.95, over); }
  diffuseColor.rgb *= ground;
  damp = wet * smoothstep(0.34, 0.72, rough2 + (rough1 - 0.5) * 0.35) * (1.0 - over * 0.8);
  diffuseColor.rgb *= 1.0 - 0.36 * damp; roughnessFactor = mix(roughnessFactor, 0.3, damp * 0.75);
` : `
  // Damp and green near the ground and where water runs down.
  float low = smoothstep(0.7, 0.0, vWorld.y) * smoothstep(0.35, 0.75, rough1 + 0.12);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6, 0.68, 0.5), low * 0.7);
  // Old slate is dull: the moon must not make it look snowed on.
  roughnessFactor = max(roughnessFactor, 0.62 + 0.25 * smoothstep(0.2, 0.6, upright.y));
`}
  if (cover > 0.0) {
    float lie = smoothstep(0.42, 0.7, upright.y * 0.75 + bumpy.y * 0.25 + (rough1 - 0.5) * 0.35) * cover * open(vWorld);
${floor ? `
    // Trodden where people walk: snow stays in the joints and in patches.
    float way = max(smoothstep(2.0, 0.7, abs(vWorld.z - ${(FRONT + 2.1).toFixed(2)})) * step(-9.0, vWorld.x), smoothstep(1.5, 0.6, abs(vWorld.z - ${(FRONT + 6.2).toFixed(2)})));
    float deep = 0.9 + rough2 * 0.6 - way * 1.02 + (rough1 - 0.5) * 0.9 + clamp(-vWorld.y * 26.0, -0.1, 0.42);
    lie *= smoothstep(0.32, 0.72, deep); diffuseColor.rgb *= 1.0 - 0.25 * cover * way; roughnessFactor = mix(roughnessFactor, 0.35, 0.5 * cover * way);
` : ''}
    vec4 sn = texture(skins, vec3(vWorld.xz * 0.5 + vWorld.y * 0.13, ${layerOf('snow')}.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, sn.rgb * vec3(0.56, 0.60, 0.69), lie); roughnessFactor = mix(roughnessFactor, 0.8, lie); metalnessFactor *= 1.0 - lie;
    normal = normalize(mix(normal, flatly, lie * 0.75)); skinAt.a = mix(skinAt.a, 1.0, lie * 0.7);
  }
}
#include <clearcoat_normal_fragment_begin>`)
      .replace('#include <lights_physical_fragment>', `#ifndef PLAIN
{ vec3 n = inverseTransformDirection(normal, viewMatrix); totalEmissiveRadiance += diffuseColor.rgb * lanterns(vWorld, n) * skinAt.a;
${floor ? `  vec3 r = reflect(normalize(vWorld - cameraPosition), n); for (int i = 0; i < ${MOST}; i++) { vec3 l = glims[i].xyz - vWorld; float d = dot(l, l); totalEmissiveRadiance += LAMP * glims[i].w * damp * pow(max(0.0, dot(r, l) / sqrt(d)), 60.0) * 0.5 / (1.0 + d * 0.1); }` : ''} }
#endif
#include <lights_physical_fragment>`)
      .replace('#include <aomap_fragment>', DIM + (floor ? '' : '\nreflectedLight.directSpecular *= 0.35;'))
  })
  return m
}
export const outside = weathered(false), earth = weathered(true)

/** Standing water, that mirrors the moon, the lanterns and the windows on both sides of the street. In winter it is ice. */
export const water = outdoors(new MeshStandardMaterial({ color: '#0b0d10', roughness: 0.07, transparent: true, opacity: 0.72, depthWrite: false }), s => {
  s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>', `
  vec2 rp = vWorld.xz * 9.0; float ice = cover;
  vec2 tip = vec2(soft2(rp + vec2(time * 0.5, 0.0)) - soft2(rp + vec2(1.7 - time * 0.4, 5.2)), soft2(rp + vec2(3.1, time * 0.45)) - soft2(rp + vec2(8.0, 2.0 - time * 0.5))) * mix(0.022, 0.012, ice);
  vec3 wn = normalize(vec3(tip.x, 1.0, tip.y)); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
  roughnessFactor = mix(0.13, 0.3, ice); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.13, 0.17) * (0.6 + 0.8 * cloud2(vWorld.xz * 5.0)), ice);
  { vec3 e = normalize(vWorld - cameraPosition), r = reflect(e, wn); float f = 0.09 + 0.91 * pow(1.0 - max(0.0, dot(-e, wn)), 3.2); vec3 c = heaven(r) * 2.6;
    // The houses, the shop and their windows, as flat pictures where they stand.
    float side = r.z > 0.0 ? ${(FRONT + 7.7).toFixed(1)} : ${(FRONT + 0.1).toFixed(1)}, t = (side - vWorld.z) / r.z; vec3 h = vWorld + r * t; bool shop = r.z < 0.0;
    float top = shop ? (h.x < ${(EAST + 0.3).toFixed(1)} && h.x > -12.0 ? 5.2 : h.x > 14.7 && h.x < 23.3 ? 7.6 : 1.4) : 7.0 + 1.2 * sin(floor(h.x / 5.9) * 2.3);
    if (h.y < top) { c = vec3(0.040, 0.032, 0.028);
      if (shop) { for (int i = 0; i < 3; i++) c += vec3(1.0, 0.6, 0.24) * 0.55 * smoothstep(0.72, 0.6, abs(h.x - 1.2 - float(i) * 2.8)) * smoothstep(0.62, 0.5, abs(h.y - 1.95)); c += vec3(1.0, 0.6, 0.24) * 0.4 * smoothstep(0.85, 0.6, abs(h.x + 2.0)) * step(h.y, 2.25); c += vec3(1.0, 0.6, 0.24) * 0.35 * smoothstep(2.4, 2.1, abs(h.x - 19.2)) * step(1.0, h.y) * step(h.y, 2.6); }
      else { vec2 w = vec2(h.x / 1.7, (h.y - 0.9) / 2.45); float id = hash2(floor(w) + 3.0); vec2 q = abs(fract(w) - vec2(0.5, 0.24)); c += vec3(1.0, 0.58, 0.22) * 0.5 * step(0.55, id) * smoothstep(0.27, 0.2, q.x) * smoothstep(0.22, 0.17, q.y); }
      if (abs(h.x) > 60.0) c = vec3(0.0); }
    for (int i = 0; i < ${MOST}; i++) { vec3 l = glims[i].xyz - vWorld; float d = dot(l, l); c += LAMP * glims[i].w * pow(max(0.0, dot(r, l) / sqrt(d)), 1400.0) * 2.2; }
    totalEmissiveRadiance += c * f * mix(1.0, 0.35, ice); }
#include <clearcoat_normal_fragment_begin>`).replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectSpecular *= 0.0; reflectedLight.directSpecular /= 1.0 + reflectedLight.directSpecular * 0.9;')
})

/** Leaves cut from one picture (tools/gfx/trees.py). A crown is lit as one round shape, whichever way its cards look. */
const crowns = { moved: { value: new Vector2() }, one: { value: new Color(1, 1, 1) }, two: { value: new Color(1, 1, 1) } }
function leafy(kind: 'fir' | 'broad' | 'low' | 'loose'): MeshStandardMaterial {
  const m = outdoors(new MeshStandardMaterial({ map: picture('tex/foliage.webp', true), alphaTest: 0.42, side: DoubleSide, vertexColors: true, roughness: 0.82, alphaToCoverage: true }), s => {
    if (kind === 'broad') Object.assign(s.uniforms, crowns)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 moved;').replace('#include <uv_vertex>', '#include <uv_vertex>\n' + (kind === 'broad' ? 'vMapUv += moved;' : ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec3 o = vec3(modelMatrix[3].xyz);
#ifdef USE_INSTANCING
  o += instanceMatrix[3].xyz;
#endif
  float k = ${kind === 'loose' ? '0.0' : kind === 'low' ? 'clamp(position.y, 0.0, 0.4) * 0.12' : kind === 'fir' ? 'position.y * 0.004 + length(position.xz) * 0.016' : 'max(0.0, position.y - 1.5) * 0.011'};
  float g = 0.6 + 0.4 * sin(time * 0.23 + o.x * 0.1); transformed.x += k * g * (sin(time * 1.1 + o.x * 0.7 + position.y) + 0.5 * sin(time * 2.7 + position.z * 3.0 + o.z)); transformed.z += k * g * 0.7 * cos(time * 0.9 + o.z + position.x * 2.0); }`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (kind === 'broad' ? 'uniform vec3 one; uniform vec3 two;' : ''))
      // Far away the picture thins out, so it is asked for less.
      .replace('#include <map_fragment>', `#include <map_fragment>
{ vec2 px = fwidth(vMapUv) * 2048.0; diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + 0.35 * max(0.0, log2(max(px.x, px.y))))); }`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
${kind === 'broad' ? 'diffuseColor.rgb *= mix(one, two, smoothstep(0.35, 0.65, hash2(floor(vWorld.xz * 2.3) + floor(vWorld.y * 2.3)) * 0.6 + 0.4 * soft2(vWorld.xz + vWorld.y)));' : kind === 'low' ? 'diffuseColor.rgb *= green;' : ''}`)
      .replace('normal *= faceDirection;', '')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
      .replace('#include <clearcoat_normal_fragment_begin>', `
{ vec3 n = inverseTransformDirection(normal, viewMatrix); float snowy = cover * open(vWorld) * smoothstep(${kind === 'low' ? '0.5, 0.75' : '0.28, 0.62'}, n.y * 0.7 + (cloud2(vWorld.xz * 3.1 + vWorld.y * 2.3) - 0.35) * 1.1);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50, 0.55, 0.65), snowy); }
#include <clearcoat_normal_fragment_begin>`)
      .replace('#include <lights_physical_fragment>', `{ vec3 n = inverseTransformDirection(normal, viewMatrix); totalEmissiveRadiance += diffuseColor.rgb * lanterns(vWorld, n);
  // Moonlight through the leaves.
  vec3 e = normalize(vWorld - cameraPosition); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.30, 0.40, 0.55) * pow(max(0.0, dot(e, moon)), 3.0) * 0.35; }
#include <lights_physical_fragment>`)
      .replace('#include <aomap_fragment>', DIM)
  })
  return m
}
export const needles = leafy('fir'), crown = leafy('broad'), herbs = leafy('low'), /** Fallen leaves, petals and flowers, in colours of their own. */ litter = leafy('loose')

/** Throws the shadow of leaves and is never seen itself. */
export const veil = new MeshBasicMaterial({ map: picture('tex/foliage.webp', true), alphaTest: 0.42, side: DoubleSide, colorWrite: false, depthWrite: false })

/** Windows with leaded glass. Behind it is a room with a lamp, worked out from where you look. Now and then someone goes to bed, or cannot sleep. */
export const panes = new ShaderMaterial({
  fog: true, defines: {}, uniforms: { ...UniformsUtils.clone(UniformsLib.fog), ...u },
  vertexShader: `attribute vec3 color; varying vec3 vWorld; flat varying vec3 vCol; varying vec2 vU; varying vec3 vN;
#include <fog_pars_vertex>
void main() { vU = uv; vCol = color; vec4 at = modelMatrix * vec4(position, 1.0); vWorld = at.xyz; vN = normalize(mat3(modelMatrix) * normal); vec4 mvPosition = viewMatrix * at; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
  fragmentShader: `flat varying vec3 vCol; varying vec2 vU; varying vec3 vN;
#include <common>
#include <fog_pars_fragment>
${COMMON}
void main() {
  vec3 n = normalize(vN), across = normalize(cross(vec3(0.0, 1.0, 0.0), n)), e = normalize(vWorld - cameraPosition); vec2 size = vCol.yz * 4.0; float id = vCol.x * 57.3;
  float turn = fract(sin(floor(time / 35.0 + id * 0.37) * 12.9 + id * 78.2) * 43758.5); bool on = turn < 0.2 ? vCol.x >= 0.72 : vCol.x < 0.72;
  vec2 q = vec2(vU.x / 0.115 + vU.y / 0.16, vU.x / 0.115 - vU.y / 0.16); vec2 cell = floor(q), f = abs(fract(q) - 0.5); float px = max(fwidth(q.x), fwidth(q.y)), lead = smoothstep(0.42 - px, 0.42 + px, max(f.x, f.y)); lead = mix(lead, 0.28, smoothstep(0.3, 1.1, px));
  float each = hash2(cell + id);
#ifdef PLAIN
  vec3 c = on ? vec3(0.85, 0.48, 0.17) * (0.55 + 0.35 * each) * (1.15 - length(vU / size - vec2(0.5, 0.45)) * 0.9) : vec3(0.016, 0.022, 0.042) * (0.7 + each);
#else
  vec3 c;
  // Glass of old is never flat: each piece leans a little.
  vec2 lean = (vec2(each, hash2(cell.yx + id + 4.0)) - 0.5) * 0.10 + (vec2(soft2(vU * 21.0 + id), soft2(vU * 19.0 + id + 5.0)) - 0.5) * 0.07;
  if (on) {
    vec3 d = normalize(vec3(dot(e, across) + lean.x, e.y + lean.y, max(0.05, dot(e, -n)))), p = vec3(vU, 0.0), lo = vec3(-0.9, -0.85, 0.0), hi = vec3(size.x + 0.9, size.y + 0.45, 1.9);
    vec3 far = (mix(lo, hi, step(0.0, d)) - p) / (d + sign(d) * 1e-4); float t = min(far.x, min(far.y, far.z)); vec3 h = p + d * t, lamp = vec3(size.x * (0.2 + 0.6 * fract(id)), size.y * 0.62, 1.2);
    vec3 wall = t == far.z ? vec3(0.62, 0.50, 0.34) * (0.75 + 0.25 * soft2(h.xy * 6.0)) : t == far.y && d.y > 0.0 ? vec3(0.25, 0.17, 0.10) * (0.6 + 0.4 * step(0.3, fract(h.x * 1.8))) : t == far.y ? vec3(0.22, 0.14, 0.08) : vec3(0.46, 0.37, 0.25);
    if (t == far.z) { float post = step(0.88, fract(h.x * 0.9 + id)); float shelf = step(abs(h.y - size.y * 0.35), 0.03) + step(0.0, h.y - size.y * 0.35) * step(h.y - size.y * 0.35, 0.16 * hash2(vec2(floor(h.x * 7.0), id))) * step(0.3, fract(id * 3.0)); wall *= 1.0 - 0.75 * min(1.0, post + shelf * 0.8); }
    vec3 l = lamp - h; float bright = 1.0 / (dot(l, l) + 0.32); c = wall * vec3(1.0, 0.57, 0.23) * bright * 1.05;
    // The flame itself.
    vec3 toLamp = lamp - p; float miss = length(toLamp - d * dot(toLamp, d)); c += vec3(1.0, 0.62, 0.25) * (smoothstep(0.07, 0.02, miss) * 3.0 + exp(-miss * 5.0) * 0.55);
    // Curtains, drawn back or nearly shut.
    float shut = 0.10 + 0.34 * step(0.55, fract(id * 7.0)) * fract(id * 11.0) , side = min(vU.x, size.x - vU.x) / size.x, fold = 0.62 + 0.38 * sin(vU.x * 58.0 + sin(vU.y * 5.0) * 1.5); if (fract(id * 5.0) > 0.35) c = mix(c, mix(vec3(0.55, 0.22, 0.09), vec3(0.50, 0.36, 0.17), fract(id * 13.0)) * fold * (0.35 + 0.55 * exp(-abs(vU.y - lamp.y) * 1.2)), smoothstep(shut + 0.015, shut, side + 0.03 * sin(vU.y * 4.0)));
    c *= 0.72 + 0.45 * each; c *= 0.97 + 0.03 * sin(time * 6.0 + id);
  } else c = vec3(0.010, 0.013, 0.022) * (0.6 + each);
  vec3 r = reflect(e, normalize(n + across * lean.x * 0.6 + vec3(0.0, lean.y * 0.6, 0.0))); float fr = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(-e, n)), 5.0); c += min(heaven(vec3(r.x, abs(r.y) + 0.15, r.z)), vec3(0.16)) * (fr * 1.4 + 0.12) * (0.6 + 0.8 * each);
#endif
  c = mix(c, vec3(0.012, 0.011, 0.012), lead);
  c *= smoothstep(-0.02, 0.05, min(min(vU.x, size.x - vU.x), size.y - vU.y)) * 0.55 + 0.45;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
})

/** Night: stars by the thousand, the milky way, a moon with its seas, and clouds that drift past it. It pales towards the rooftops. */
export function sky(): Mesh<SphereGeometry, ShaderMaterial> {
  const dome = new Mesh(new SphereGeometry(60, 48, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: u, defines: {},
    vertexShader: 'varying vec3 vWorld; void main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }',
    fragmentShader: `#include <common>
${COMMON}
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float soft3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += soft3(p) * a; p = p * 2.03 + 11.7; a *= 0.5; } return s; }
/** One size of stars: at most one in each little room, off its middle. */
vec3 stars(vec3 d, float many, float share, float size) {
  vec3 q = d * many, i = floor(q); float s = hash3(i); if (s > share) return vec3(0.0);
  vec3 o = vec3(hash3(i + 7.1), hash3(i + 3.7), hash3(i + 9.2)) * 0.6 + 0.2; float r = length(cross(i + o - q, d)), k = fract(s * 917.0), px = many * 0.0009;
  float glow = exp(-r * r / (size * size + px * px)); vec3 tint = mix(vec3(1.0, 0.78, 0.55), vec3(0.62, 0.76, 1.0), smoothstep(0.1, 0.6, fract(s * 311.0)));
  return tint * glow * (0.18 + 1.3 * k * k * k) * (0.82 + 0.18 * sin(time * (1.5 + 3.0 * k) + s * 900.0));
}
void main() {
  vec3 d = normalize(vWorld - cameraPosition); float up = d.y;
  vec3 c = mix(vec3(0.034, 0.047, 0.082), vec3(0.0055, 0.0085, 0.024), pow(clamp(up * 1.25, 0.0, 1.0), 0.55)); c += vec3(0.055, 0.032, 0.016) * exp(-max(up, 0.0) * 11.0) * 0.55;
  float a = dot(d, moon), thin = smoothstep(0.02, 0.3, up);
#ifdef PLAIN
  c += stars(d, 70.0, 0.05, 0.05) * thin;
#else
  vec3 band = normalize(vec3(0.62, 0.42, -0.66)); float off = dot(d, band), lane = fbm(d * 5.0 + 3.0), milky = exp(-off * off * 16.0) * smoothstep(0.25, 0.75, fbm(d * 2.6) + 0.12) * (1.0 - 0.8 * exp(-pow(off + (lane - 0.5) * 0.22, 2.0) * 260.0));
  c += (vec3(0.034, 0.038, 0.056) * milky + vec3(0.030, 0.021, 0.020) * milky * lane * exp(-off * off * 40.0)) * thin;
  float dim = 1.0 - 0.75 * pow(max(a, 0.0), 14.0);
  c += (stars(d, 38.0, 0.045, 0.030) * 1.5 + stars(d, 90.0, 0.075, 0.045) * 0.8 + stars(d, 170.0, 0.09 + 0.35 * milky, 0.07) * 0.42) * thin * dim;
#endif
  // The moon: a lit ball with dark seas, and its glow.
  vec3 right = normalize(cross(moon, vec3(0.0, 1.0, 0.0))), over = cross(right, moon); vec2 m = vec2(dot(d, right), dot(d, over)) / 0.043; float r = length(m);
  if (a > 0.0 && r < 1.03) { vec3 b = vec3(m, sqrt(max(0.0, 1.0 - r * r))); float seas = smoothstep(0.42, 0.62, fbm(b * 1.7 + 4.3)), pits = soft3(b * 9.0) * 0.6 + soft3(b * 21.0) * 0.4, light = pow(max(0.0, dot(b, normalize(vec3(-0.42, 0.18, 0.9)))), 0.6); c = mix(c, vec3(1.0, 0.95, 0.84) * (0.92 - 0.42 * seas) * (0.82 + 0.3 * pits) * light * 1.55 + 0.01, smoothstep(1.03, 0.96, r)); }
  c += vec3(0.42, 0.52, 0.78) * (pow(max(a, 0.0), 900.0) * 0.24 + pow(max(a, 0.0), 70.0) * 0.075 + pow(max(a, 0.0), 9.0) * 0.022);
#ifndef PLAIN
  // Clouds on a flat ceiling far up, brightest at the edges near the moon.
  if (up > 0.01) {
    vec2 g = d.xz / (up + 0.11); vec3 p = vec3(g * 0.75 + vec2(time * 0.006, time * 0.0025), time * 0.004); float body = fbm(p * 1.5 + fbm(p * 1.1) * 0.9), thick = smoothstep(0.47, 0.74, body) * smoothstep(0.01, 0.16, up);
    float next = fbm(p * 1.5 + vec3(moon.x, moon.z, 0.0) * 0.16 + fbm(p * 1.1) * 0.9), edge = clamp((body - next) * 3.2 + 0.42, 0.0, 1.0), near = pow(max(a, 0.0), 7.0);
    vec3 grey = mix(vec3(0.013, 0.017, 0.029), vec3(0.075, 0.092, 0.135), edge) * (0.65 + 1.0 * near) + vec3(0.36, 0.42, 0.55) * pow(max(a, 0.0), 60.0) * (1.0 - thick) * 0.7; c = mix(c, grey, thick * 0.9);
  }
#endif
  // The land beyond the walls is never seen: haze.
  c = mix(c, vec3(0.012, 0.016, 0.026), smoothstep(0.0, -0.12, up));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }))
  dome.frustumCulled = false
  dome.renderOrder = -10
  shaded.push(dome.material)
  return dome
}
const shaded: ShaderMaterial[] = [panes]

/** What is only drawn on fast graphics, only on slow ones, and only in some seasons or places. */
type When = { rich?: boolean; season?: SeasonId[]; at?: 'street' | 'market' | 'yard' }
const shown: { it: Object3D; when: When }[] = [], now = { rich: true, season: 'summer' as SeasonId, street: true, market: true, yard: true }
const settle = () => { for (const { it, when } of shown) it.visible = (when.rich === undefined || when.rich === now.rich) && (!when.season || when.season.includes(now.season)) && (!when.at || now[when.at]) }
export function only<T extends Object3D>(it: T, when: When): T { shown.push({ it, when }); return it }
/** Lighter things and plainer glass, leaves and sky for slow graphics. */
export function lavish(rich: boolean): void {
  now.rich = rich
  for (const m of shaded) { if (rich) delete m.defines.PLAIN; else m.defines.PLAIN = ''; m.needsUpdate = true }
  for (const m of [needles, crown, herbs, litter] as Material[]) { m.alphaToCoverage = rich; m.needsUpdate = true }
  settle()
}
/** What can be seen from where you are. */
export function within(street: boolean, yard: boolean, market: boolean): void { if (street === now.street && yard === now.yard && market === now.market) return; Object.assign(now, { street, yard, market }); settle() }
export const passes = (t: number): void => { u.time.value = t }

/** The colours of leaves (two that mix), grass and ground through the year. The picture of the leaves is green, the blossom has one of its own. */
const YEAR: Record<SeasonId, { one: [number, number, number]; two: [number, number, number]; green: [number, number, number]; ground: [number, number, number]; wet: number; blossom?: boolean }> = {
  spring: { one: [0.62, 0.55, 0.58], two: [0.85, 0.74, 0.78], green: [0.95, 1.2, 0.72], ground: [1, 1, 0.97], wet: 0.85, blossom: true },
  summer: { one: [0.62, 0.72, 0.62], two: [0.9, 0.95, 0.75], green: [0.72, 0.85, 0.62], ground: [1, 1, 1], wet: 0.35 },
  autumn: { one: [3.4, 0.62, 0.42], two: [3.9, 1.35, 0.5], green: [1.15, 0.86, 0.55], ground: [1, 0.95, 0.88], wet: 0.95 },
  winter: { one: [1, 1, 1], two: [1, 1, 1], green: [1, 0.86, 0.66], ground: [0.92, 0.95, 1], wet: 0.5 },
}
export function dress(season: SeasonId): void {
  const y = YEAR[season]
  now.season = season
  u.cover.value = season === 'winter' ? 1 : 0
  u.wet.value = y.wet
  u.green.value.setRGB(...y.green); u.ground.value.setRGB(...y.ground)
  crowns.one.value.setRGB(...y.one); crowns.two.value.setRGB(...y.two)
  crowns.moved.value.set(y.blossom ? -0.5 : 0, y.blossom ? 0.5 : 0)
  settle()
}

/** A copy of the shapes of one node that no shared surface covers, such as leaves and window glass. */
export function raw(file: string, node: string): BufferGeometry {
  const all = pieces(file).filter(p => p.node === node).map(p => {
    const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone(), c = g.getAttribute('color'), a = new Float32Array(c.count * 3)
    for (let i = 0; i < c.count; i++) a.set([c.getX(i), c.getY(i), c.getZ(i)], i * 3)
    g.setAttribute('color', new BufferAttribute(a, 3))
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k)
    return g
  })
  if (!all.length) throw new Error(`No ${node} in ${file}`)
  return all.length > 1 ? mergeGeometries(all) : all[0]
}
/** Lights a crown as one round thing: every leaf looks away from its middle, whichever way it hangs. */
export function rounded(g: BufferGeometry, mid: number, tall: number): BufferGeometry {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), v = new Vector3(), up = new Vector3(0, 1, 0)
  for (let i = 0; i < p.count; i++) { v.set(p.getX(i), (p.getY(i) - mid) / tall + 0.12, p.getZ(i)); if (v.lengthSq() < 1e-4) v.y = 1; v.normalize().lerp(up, 0.18).normalize(); n.setXYZ(i, v.x, v.y, v.z) }
  return g
}
