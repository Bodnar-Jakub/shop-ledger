import { DataArrayTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalMaterial, MeshStandardMaterial, RGBAFormat, RGFormat, ShaderChunk, SRGBColorSpace } from 'three'
import { alongside, picture, pixelsOf } from './gfx'
import { surfaces } from './models'
import fit from './people-fit.json'
import { BONES } from './rig'

// What people are made of: skin, hair, eyes and dyed cloth. Everybody shares these four materials. What differs from one person to the next is read from behind their bones (`Rig.dye`).

/** Places among a person's colours. The clothes come after these four. */
export const TONE = 0, LOCK = 1, IRIS = 2, SHAVE = 3, CLOTHES = 4
const MINE = `vec4 mine(int i) { int w = textureSize(boneTexture, 0).x, j = ${BONES.length * 4} + i; return texelFetch(boneTexture, ivec2(j % w, j / w), 0); }`

const stack = (layers: number, two: boolean): DataArrayTexture => {
  const t = new DataArrayTexture(new Uint8Array(layers * (two ? 2 : 4)).fill(two ? 0 : 150), 1, 1, layers)
  t.format = two ? RGFormat : RGBAFormat
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  // Only ever written over whole, and rows of two bytes do not end on fours when small.
  t.unpackAlignment = 1
  return t
}
/** Skins with their relief in alpha; and hair: how light, and how much of it there is. */
const SKIN = stack(fit.skins, false), HAIR = stack(fit.locks.length, true)
SKIN.colorSpace = SRGBColorSpace
let sharp = 0
alongside(async size => {
  if (size <= sharp || typeof document === 'undefined') return
  sharp = size
  const k = size >= 1024 ? 1 : 2, w = 768 / k, h = 2304 / k, s = 1024 / k, skin = new Uint8Array(w * h * 4 * fit.skins), hair = new Uint8Array(s * s * 2 * fit.locks.length)
  await Promise.all([
    ...Array.from({ length: fit.skins }, async (_, i) => {
      const [c, p] = await Promise.all([pixelsOf(`people/skin${i}.webp`, w, h), pixelsOf(`people/pore${i}.webp`, w, h)])
      for (let n = 0, to = i * w * h * 4; n < c.length; n += 4, to += 4) { skin[to] = c[n]; skin[to + 1] = c[n + 1]; skin[to + 2] = c[n + 2]; skin[to + 3] = p[n] }
    }),
    ...fit.locks.map(async (_, i) => {
      // How light it is lies in the upper half of each picture, how dense in the lower.
      const a = await pixelsOf(`people/hair${i}.webp`, s, s * 2), up = s * s * 4
      for (let n = 0, to = i * s * s * 2; n < up; n += 4, to += 2) { hair[to] = a[up + n]; hair[to + 1] = a[n] }
    }),
  ])
  if (size !== sharp) return
  SKIN.dispose(); SKIN.image = { data: skin, width: w, height: h, depth: fit.skins }; SKIN.needsUpdate = true
  HAIR.dispose(); HAIR.image = { data: hair, width: s, height: s, depth: fit.locks.length }; HAIR.needsUpdate = true
})

/** Light goes a little way into skin and comes out red, so the edge of a shadow on it is soft and warm. */
const SOFT = ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `float bare = dot(geometryNormal, directLight.direction);
	vec3 into = vec3(0.34, 0.13, 0.07), irradiance = clamp((vec3(bare) + into) / (1.0 + into), 0.0, 1.0); irradiance = mix(irradiance * irradiance * (1.15 - 0.15 * irradiance), vec3(dotNL), 0.35) * directLight.color;`)
export const flesh = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 })
flesh.onBeforeCompile = s => {
  s.uniforms.skinOf = { value: SKIN }
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLay; varying vec4 vTone; varying float vShave;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvLay = uv; vTone = mine(${TONE}); vShave = mine(${SHAVE}).x;`).replace('#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>\n${MINE}`)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray skinOf; varying vec2 vLay; varying vec4 vTone; varying float vShave; vec4 pore;')
    // Vertex colour holds how open a spot is, whether it is lip, and whether a beard would grow there.
    .replace('#include <color_fragment>', `pore = texture(skinOf, vec3(vLay, vTone.w));
diffuseColor.rgb *= pore.rgb * vTone.rgb;
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.94, 0.8, 0.8), vColor.g * 0.6);
diffuseColor.rgb *= 1.0 - vColor.b * vShave * vec3(0.52, 0.46, 0.4) * (0.75 + 0.5 * (1.0 - pore.a));`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(0.56 - 0.18 * vColor.g + (0.5 - pore.a) * 0.3 + vShave * vColor.b * 0.12, 0.3, 0.9);')
    .replace('#include <normal_fragment_maps>', `{
  vec2 e = 1.2 / vec2(textureSize(skinOf, 0).xy); vec3 at = vec3(vLay, vTone.w);
  vec2 lean = vec2(texture(skinOf, at + vec3(e.x, 0.0, 0.0)).a - texture(skinOf, at - vec3(e.x, 0.0, 0.0)).a, texture(skinOf, at + vec3(0.0, e.y, 0.0)).a - texture(skinOf, at - vec3(0.0, e.y, 0.0)).a) * -0.55;
  vec3 q0 = dFdx(vViewPosition), q1 = dFdy(vViewPosition); vec2 s0 = dFdx(vLay), s1 = dFdy(vLay);
  vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float big = max(dot(T, T), dot(B, B)), k = big == 0.0 ? 0.0 : inversesqrt(big);
  normal = normalize(-(T * lean.x + B * lean.y) * k + normal);
}`)
    .replace('#include <lights_physical_pars_fragment>', SOFT)
    .replace('#include <aomap_fragment>', 'vec3 open = pow(vec3(vColor.r), vec3(0.75, 1.0, 1.1)); reflectedLight.indirectDiffuse *= open; reflectedLight.directDiffuse *= mix(vec3(1.0), open, 0.55); reflectedLight.indirectSpecular *= vColor.r; reflectedLight.directSpecular *= vColor.r;')
}

/** Hair is cards with strands on them. The highlight lies across the strands. */
export const mane = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, anisotropy: 0.75, side: DoubleSide, alphaTest: 0.42, alphaToCoverage: true, specularIntensity: 0.55 })
mane.onBeforeCompile = s => {
  s.uniforms.hairOf = { value: HAIR }
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float layer; varying float vLayer; varying vec3 vLock;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvLayer = layer; vLock = mine(${LOCK}).rgb;`).replace('#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>\n${MINE}`)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray hairOf; varying float vLayer; varying vec3 vLock; vec2 strand;')
    .replace('#include <color_fragment>', `strand = texture(hairOf, vec3(vUv, floor(vLayer + 0.5))).xy;
{ vec2 w = vUv * vec2(textureSize(hairOf, 0).xy), dx = dFdx(w), dy = dFdy(w); float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))); diffuseColor.a = min(1.0, strand.y * (1.0 + 0.22 * lod)); }
// Beards, told by their blue: each hair is there or not by how dense the beard is, and hairs are never thinner than a dot of the screen.
if (vColor.b < 0.02) {
  vec2 w = vec2(vUv.x + sin(vUv.y * 170.0 + vUv.x * 90.0) * 0.0005, vUv.y) * vec2(2300.0, 210.0), wide = max(vec2(1.0), exp2(floor(log2(max(fwidth(w), vec2(1e-3))) + 0.5)));
  w /= wide; w.x = floor(w.x); w.y = floor(w.y + 5.0 * fract(sin(mod(w.x, 311.0) * 12.9898) * 437.5453));
  vec2 one = fract(sin(vec2(dot(mod(w, 311.0), vec2(12.9898, 78.233)), dot(mod(w, 311.0), vec2(39.346, 11.135)))) * 43758.5453);
  strand = vec2(0.34 + 0.3 * one.y, 1.0); diffuseColor.a = step(one.x, vColor.g);
}
diffuseColor.rgb *= vLock * pow(strand.x * 1.85, 1.35);`)
    // The way of the strands, made square and of length one: these pictures are stretched more one way than the other.
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n{ vec3 along = tbn[1] - normal * dot(tbn[1], normal); if (!(dot(along, along) > 1e-10)) along = vec3(0.0, 1.0, 0.001) - normal * normal.y; along = normalize(along); tbn[1] = along; tbn[0] = cross(along, normal); }')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + (0.5 - strand.x) * 0.3;')
    .replace('#include <aomap_fragment>', `float shy = abs(vLayer - ${fit.locks.indexOf('fuzz')}.0) < 0.5 ? 0.3 : 1.0; reflectedLight.indirectDiffuse *= vColor.r; reflectedLight.indirectSpecular *= vColor.r * strand.x * 1.2; reflectedLight.directSpecular = min(reflectedLight.directSpecular * vColor.r * (0.4 + strand.x) * vec3(1.0, 0.92, 0.82), vec3(0.14) * shy); reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular, vec3(0.12) * shy); if (!(dot(reflectedLight.directSpecular, vec3(1.0)) >= 0.0)) reflectedLight.directSpecular = vec3(0.0);`)
}

const EYES = picture('people/eyes.webp', true)
/** Wet eyes. Eight irises lie beside each other in one picture. */
export const gaze = new MeshStandardMaterial({ vertexColors: true, roughness: 0.07, envMapIntensity: 1.5 })
gaze.onBeforeCompile = s => {
  s.uniforms.eyeOf = { value: EYES }
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vEye;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float i = mine(${IRIS}).x; vEye = (uv + vec2(mod(i, 4.0), 1.0 - floor(i / 4.0))) * vec2(0.25, 0.5); }`).replace('#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>\n${MINE}`)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D eyeOf; varying vec2 vEye;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= texture2D(eyeOf, vEye).rgb * 0.68;')
    .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= vColor.r;')
}

/** The same scanned surfaces as everything else, but each point can take one of its wearer's colours. */
export const cloth = surfaces(0.08)
const laid = cloth.onBeforeCompile
cloth.onBeforeCompile = (s, r) => {
  laid.call(cloth, s, r)
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float dye;').replace('#include <begin_vertex>', `#include <begin_vertex>\nif (dye > 0.5) vColor.rgb *= mine(${CLOTHES - 1} + int(dye + 0.5)).rgb;`).replace('#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>\n${MINE}`)
}
/** Whether graphics are set to low, when people wear lighter shapes. */
export const plainly = (): boolean => cloth.defines!.PLAIN !== undefined
