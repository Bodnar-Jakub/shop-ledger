import { Color, type ColorRepresentation, DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, Texture } from 'three'
import { picture } from './gfx'

// Materials for what is alive: skin with light in it, eyes, and fur. Each one is shared by everything that looks alike.

const made = new Map<string, MeshPhysicalMaterial | MeshStandardMaterial>()
const once = <M extends MeshPhysicalMaterial | MeshStandardMaterial>(key: string, make: () => M): M => { let m = made.get(key) as M | undefined; if (!m) made.set(key, (m = make())); return m }
const blank = new Texture()
/** Colour, relief, and rough / shade / thinness of a baked body: public/gfx/crew/<name>.*.webp. Ask early, they take a moment to arrive. */
export const baked = (name: string): [Texture, Texture, Texture] => (typeof document === 'undefined' ? [blank, blank, blank] : [picture(`crew/${name}.c.webp`, true), picture(`crew/${name}.n.webp`), picture(`crew/${name}.r.webp`)])

/** Skin from a baked picture. Light goes a little way round every edge and turns red there, and shines through where it is thin. `wet` is a film of water over it. */
export function skin(name: string, tint: ColorRepresentation, { wet = 0, blood = '#ff5a30', deep = 0.5 }: { wet?: number; blood?: string; deep?: number } = {}): MeshPhysicalMaterial {
  return once(`skin ${name} ${new Color(tint).getHexString()} ${wet} ${blood} ${deep}`, () => {
    const [map, normalMap, more] = baked(name), m = new MeshPhysicalMaterial({ map, normalMap, roughnessMap: more, color: tint, roughness: 1, vertexColors: true, specularIntensity: 0.7, clearcoat: wet, clearcoatRoughness: 0.18 })
    m.onBeforeCompile = s => {
      s.uniforms.blood = { value: new Color(blood) }
      s.uniforms.deep = { value: deep }
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 blood; uniform float deep; float thinAt = 0.0; float shadeAt = 1.0;')
        .replace('#include <roughnessmap_fragment>', 'vec4 more = texture2D(roughnessMap, vRoughnessMapUv); float roughnessFactor = roughness * more.r; shadeAt = more.g; thinAt = more.b;')
        .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
void RE_Direct_Skin(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in PhysicalMaterial material, inout ReflectedLight r) {
  RE_Direct_Physical(l, p, n, v, c, material, r);
  float at = dot(n, l.direction), wrap = max(0.0, (at + deep) / (1.0 + deep)) - max(0.0, at);
  vec3 through = pow(saturate(dot(v, -normalize(l.direction + n * 0.35))), 2.0) * thinAt * blood * 1.5 + max(0.0, -at) * thinAt * blood * 0.8;
  r.directDiffuse += l.color * (wrap * blood * 0.55 * mix(0.4, 1.0, shadeAt) + through) * BRDF_Lambert(material.diffuseColor);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin`)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= mix(vec3(shadeAt), vec3(1.0), blood * 0.25); reflectedLight.indirectSpecular *= shadeAt;')
    }
    m.customProgramCacheKey = () => `skin${wet > 0}`
    return m
  })
}

/** An eye. The mesh gives the place on its front as uv, and the red of its colour is 0 on the coloured part, which slides. `slit` narrows the pupil to an upright gap. */
export function eye(iris: ColorRepresentation, { slit = 0, white = '#d9cfb4', glow = 0 }: { slit?: number; white?: string; glow?: number } = {}): MeshPhysicalMaterial {
  return once(`eye ${new Color(iris).getHexString()} ${slit} ${white} ${glow}`, () => {
    const m = new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, vertexColors: true, envMapIntensity: 1.4 })
    m.defines = { ...m.defines, USE_UV: '' }
    m.userData.wide = { value: 0.36 }
    m.onBeforeCompile = s => {
      s.uniforms.iris = { value: new Color(iris) }; s.uniforms.white = { value: new Color(white) }; s.uniforms.slit = { value: slit }; s.uniforms.glow = { value: glow }; s.uniforms.wide = m.userData.wide
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
uniform vec3 iris; uniform vec3 white; uniform float slit; uniform float glow; uniform float wide; float lit = 0.0;
float eh(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
float en(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(eh(i), eh(i + vec2(1, 0)), f.x), mix(eh(i + vec2(0, 1)), eh(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <color_fragment>', `
{
  vec2 q = vUv; float r = length(q), a = atan(q.y, q.x);
  if (vColor.r < 0.5) {
    // Looking into it from the side, the coloured ring lies deeper than the clear front.
    vec3 look = normalize(vViewPosition); q += look.xy * -0.0; r = length(q);
    float hole = wide * mix(1.0, 0.62, slit), pupil = slit > 0.5 ? length(vec2(q.x / (hole * 0.42), q.y / 0.78)) : r / hole;
    float hair = en(vec2(a * 14.0, r * 2.2)) * 0.6 + en(vec2(a * 38.0 + 9.0, r * 4.0)) * 0.4;
    vec3 c = iris * mix(0.45, 1.55, hair) * mix(1.35, 0.55, smoothstep(0.35, 0.95, r));
    c = mix(c, iris * vec3(1.5, 1.05, 0.55), smoothstep(0.62, 0.36, r) * 0.6);
    c *= 1.0 - 0.8 * smoothstep(0.80, 1.0, r); c *= smoothstep(0.92, 1.12, pupil);
    c *= mix(1.25, 0.6, smoothstep(-0.5, 0.8, q.y));
    diffuseColor.rgb = c; lit = glow * smoothstep(0.9, 1.3, pupil) * (1.0 - smoothstep(0.8, 1.0, r));
  } else {
    float vein = pow(1.0 - abs(en(vec2(a * 9.0, r * 5.0)) * 2.0 - 1.0), 7.0) * smoothstep(0.55, 1.0, r);
    diffuseColor.rgb = white * mix(vec3(1.0), vec3(0.75, 0.32, 0.25), clamp(vein * 0.7 + smoothstep(0.75, 1.05, r) * 0.55, 0.0, 1.0)) * mix(0.55, 1.0, smoothstep(0.75, -0.1, q.y));
  }
}`)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * lit;
{ // A spark that is always there, from whichever lamp is nearest the one who looks.
  vec3 h = normalize(normalize(vViewPosition) + normalize(vec3(-0.45, 0.75, 0.75))); float s = pow(saturate(dot(normal, h)), 420.0);
  totalEmissiveRadiance += vec3(1.0, 0.9, 0.72) * s * 1.1;
}`)
    }
    m.customProgramCacheKey = () => 'eye'
    return m
  })
}
export const twoSided = DoubleSide
