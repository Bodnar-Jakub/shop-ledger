import { AlwaysDepth, Color, DepthTexture, HalfFloatType, type PerspectiveCamera, type Scene, ShaderMaterial, UnsignedIntType, Vector2, Vector3, type WebGLRenderer, WebGLRenderTarget } from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js'
import type { Glow } from './lights'
import './shade'

/** Things on this layer are drawn after the picture is finished, in their own colours: words, numbers and bars. */
export const OVER = 5
const LAMPS = 6, LEVELS = 6
const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
const DEPTH = `
varying vec2 vUv; uniform sampler2D tDepth; uniform vec2 lens; uniform vec2 range; uniform vec2 texel;
uniform vec3 lampAt[${LAMPS}]; uniform vec3 lampColor[${LAMPS}];
float far(vec2 uv) { float z = textureLod(tDepth, uv, 0.0).x * 2.0 - 1.0; return 2.0 * range.x * range.y / (range.y + range.x - z * (range.y - range.x)); }
vec3 spot(vec2 uv) { float d = far(uv); return vec3((uv * 2.0 - 1.0) * lens * d, -d); }
float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`

/** Draws the scene and finishes it: darker corners, small shadows where things stand, lamplight in the air, bloom, film curve, smooth edges. */
export class Finish {
  private readonly picture = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 })
  private readonly corners = new WebGLRenderTarget(1, 1)
  private readonly soft = new WebGLRenderTarget(1, 1)
  private readonly full = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false })
  private readonly toned = new WebGLRenderTarget(1, 1, { depthBuffer: false })
  private readonly down = Array.from({ length: LEVELS }, () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }))
  private readonly up = Array.from({ length: LEVELS - 1 }, () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }))
  private readonly lens = new Vector2()
  private readonly range = new Vector2()
  private readonly lampAt = Array.from({ length: LAMPS }, () => new Vector3())
  private readonly lampColor = Array.from({ length: LAMPS }, () => new Color())
  private readonly quad = new FullScreenQuad()
  private readonly all: ShaderMaterial[] = []
  private readonly find: ShaderMaterial
  private readonly blur: ShaderMaterial
  private readonly mix: ShaderMaterial
  private readonly shrink: ShaderMaterial
  private readonly grow: ShaderMaterial
  private readonly tone: ShaderMaterial
  private readonly last: ShaderMaterial

  constructor() {
    this.picture.depthTexture = new DepthTexture(1, 1, UnsignedIntType)
    const depth = { tDepth: { value: this.picture.depthTexture }, lens: { value: this.lens }, range: { value: this.range }, lampAt: { value: this.lampAt }, lampColor: { value: this.lampColor } }
    const make = (uniforms: ShaderMaterial['uniforms'], fragmentShader: string) => { const m = new ShaderMaterial({ uniforms: { ...depth, texel: { value: new Vector2() }, ...uniforms }, vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false }); this.all.push(m); return m }
    // Red: how much of the sky over a spot is open (ground-truth ambient occlusion). Green: whether something small stands between it and its nearest lamp.
    this.find = make({}, `${DEPTH}
const float REACH = 0.7;
void main() {
  vec3 p = spot(vUv);
  if (-p.z > 24.0) { gl_FragColor = vec4(1.0); return; }
  // The smaller step on each side keeps edges from bleeding into what is behind them.
  vec3 r = spot(vUv + vec2(texel.x, 0.0)) - p, l = p - spot(vUv - vec2(texel.x, 0.0)), u = spot(vUv + vec2(0.0, texel.y)) - p, d = p - spot(vUv - vec2(0.0, texel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d)), v = normalize(-p);
  float turn = noise(gl_FragCoord.xy), jump = noise(gl_FragCoord.yx + 17.0), open = 0.0;
  p += n * 0.004 * -p.z * 0.4;
  for (int s = 0; s < 3; s++) {
    float a = (float(s) + turn) * 1.0471976;
    vec3 way = vec3(cos(a), sin(a), 0.0), side = way - v * dot(way, v), axis = normalize(cross(way, v)), q = n - axis * dot(n, axis);
    float size = length(q) + 1e-5, cosN = clamp(dot(q, v) / size, 0.0, 1.0), lean = sign(dot(side, q)) * acos(cosN), low0 = cos(lean + 1.5707963), low1 = cos(lean - 1.5707963), h0 = low0, h1 = low1;
    vec2 span = way.xy * min(REACH / (lens * -p.z) * 0.5, vec2(0.25));
    for (int i = 0; i < 4; i++) {
      float k = (float(i) + jump) / 4.0; k = k * k + 0.008;
      vec3 x = spot(vUv + span * k) - p, y = spot(vUv - span * k) - p;
      float dx = length(x), dy = length(y);
      h0 = max(h0, mix(low0, dot(x, v) / dx, clamp(1.6 - 1.6 * dx / REACH, 0.0, 1.0)));
      h1 = max(h1, mix(low1, dot(y, v) / dy, clamp(1.6 - 1.6 * dy / REACH, 0.0, 1.0)));
    }
    float a0 = acos(clamp(h0, -1.0, 1.0)), a1 = -acos(clamp(h1, -1.0, 1.0));
    open += size * (cosN + 2.0 * a0 * sin(lean) - cos(2.0 * a0 - lean) + cosN + 2.0 * a1 * sin(lean) - cos(2.0 * a1 - lean)) * 0.25;
  }
  open = clamp(open / 3.0, 0.0, 1.0);
  float best = 0.0, sum = 1e-4, clear = 1.0; vec3 to = vec3(0.0);
  for (int i = 0; i < ${LAMPS}; i++) { vec3 w = lampAt[i] - p; float q = dot(w, w), e = lampColor[i].g * max(dot(w, n), 0.0) / (q * sqrt(q)); sum += e; if (e > best) { best = e; to = w / sqrt(q); } }
  if (best > 0.01 && -p.z < 9.0) {
    float step1 = 0.016 + 0.003 * -p.z;
    for (int i = 0; i < 8; i++) {
      vec3 x = p + to * step1 * (float(i) + 0.4 + jump);
      vec2 uv = x.xy / (lens * -x.z) * 0.5 + 0.5;
      float gap = -x.z - far(uv);
      if (gap > 0.004 - 0.002 * p.z && gap < 0.09) { clear = 1.0 - 0.75 * best / sum * (1.0 - float(i) / 9.0); break; }
    }
  }
  gl_FragColor = vec4(open, clear, 0.0, 1.0);
}`)
    this.blur = make({ tCorners: { value: null }, way: { value: new Vector2() } }, `${DEPTH}
uniform sampler2D tCorners; uniform vec2 way;
void main() {
  float d = far(vUv), all = 0.0; vec2 sum = vec2(0.0);
  for (int i = -3; i <= 3; i++) {
    vec2 uv = vUv + way * texel * float(i);
    float w = max(0.0005, 1.0 - abs(far(uv) - d) * 14.0 / (1.0 + 0.3 * d)) * (1.0 - abs(float(i)) * 0.2);
    sum += textureLod(tCorners, uv, 0.0).xy * w; all += w;
  }
  gl_FragColor = vec4(sum / all, 0.0, 1.0);
}`)
    // Alpha says how much of the light came straight from lamps: open sky does not matter to that part, small shadows do.
    this.mix = make({ tPicture: { value: this.picture.texture }, tCorners: { value: this.corners.texture }, air: { value: 0.00016 } }, `${DEPTH}
uniform sampler2D tPicture; uniform sampler2D tCorners; uniform float air;
void main() {
  vec4 c = textureLod(tPicture, vUv, 0.0);
  float d = far(vUv), all = 0.0; vec2 shade = vec2(0.0), at = vUv / texel - 0.5, f = fract(at), from = (floor(at) + 0.5) * texel;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1), uv = from + o * texel, k = mix(1.0 - f, f, o); float w = (k.x * k.y + 0.01) / (0.01 + abs(far(uv) - d)); shade += textureLod(tCorners, uv, 0.0).xy * w; all += w; }
  shade = mix(shade / all, vec2(1.0), smoothstep(12.0, 23.0, d));
  float open = shade.x * shade.x * (1.3 - 0.3 * shade.x);
  if (c.a < 0.99) c.rgb *= (1.0 - c.a) * open + c.a * mix(0.72, 1.0, shade.x) * shade.y;
  c.rgb = clamp(c.rgb, 0.0, 60.0);
  // Smoke and dust in the air, lit by the lamps: worked out exactly along the line of sight.
  vec3 way = vec3((vUv * 2.0 - 1.0) * lens, -1.0); float stretch = length(way), end = min(d, 40.0) * stretch; way /= stretch;
  for (int i = 0; i < ${LAMPS}; i++) { float b = dot(way, lampAt[i]), h = sqrt(max(dot(lampAt[i], lampAt[i]) - b * b, 0.02)); c.rgb += lampColor[i] * air * (atan((end - b) / h) + atan(b / h)) / h; }
  gl_FragColor = vec4(c.rgb, 1.0);
}`)
    this.shrink = make({ tFrom: { value: null }, first: { value: 0 } }, `varying vec2 vUv; uniform sampler2D tFrom; uniform vec2 texel; uniform float first;
vec4 got(float x, float y) { vec3 c = textureLod(tFrom, vUv + vec2(x, y) * texel, 0.0).rgb; return vec4(c, 1.0) / (1.0 + first * max(c.r, max(c.g, c.b))); }
void main() {
  vec4 c = 0.5 * (got(-1.0, -1.0) + got(1.0, -1.0) + got(-1.0, 1.0) + got(1.0, 1.0)) + 0.125 * (got(-2.0, -2.0) + got(2.0, -2.0) + got(-2.0, 2.0) + got(2.0, 2.0)) + 0.25 * (got(0.0, -2.0) + got(-2.0, 0.0) + got(2.0, 0.0) + got(0.0, 2.0)) + 0.5 * got(0.0, 0.0);
  gl_FragColor = vec4(c.rgb / c.a, 1.0);
}`)
    this.grow = make({ tFrom: { value: null }, tFine: { value: null } }, `varying vec2 vUv; uniform sampler2D tFrom; uniform sampler2D tFine; uniform vec2 texel;
vec3 got(float x, float y) { return textureLod(tFrom, vUv + vec2(x, y) * texel, 0.0).rgb; }
void main() {
  vec3 c = (got(-1.0, -1.0) + got(1.0, -1.0) + got(-1.0, 1.0) + got(1.0, 1.0)) * 0.0625 + (got(0.0, -1.0) + got(-1.0, 0.0) + got(1.0, 0.0) + got(0.0, 1.0)) * 0.125 + got(0.0, 0.0) * 0.25;
  gl_FragColor = vec4(mix(textureLod(tFine, vUv, 0.0).rgb, c, 0.62), 1.0);
}`)
    this.tone = make({ tFrom: { value: this.full.texture }, tBloom: { value: this.up[0].texture }, toneMappingExposure: { value: 1 } }, `varying vec2 vUv; uniform sampler2D tFrom; uniform sampler2D tBloom;
#include <tonemapping_pars_fragment>
void main() {
  vec3 c = mix(textureLod(tFrom, vUv, 0.0).rgb, textureLod(tBloom, vUv, 0.0).rgb, 0.065);
  vec2 v = vUv - 0.5;
  c = CustomToneMapping(c * (1.0 - 0.42 * smoothstep(0.12, 0.62, dot(v, v))));
  gl_FragColor = sRGBTransferOETF(vec4(c, 1.0));
}`)
    this.last = make({ tDiffuse: { value: this.toned.texture }, resolution: { value: new Vector2() }, time: { value: 0 }, tDepth: depth.tDepth }, `uniform sampler2D tDepth; uniform float time;
${FXAAShader.fragmentShader.replace('_SubpixelBlending = 1.0', '_SubpixelBlending = 0.55').replace('_RelativeThreshold = 0.063', '_RelativeThreshold = 0.1').replace(/void main\(\) \{[\s\S]*$/, '')}
void main() {
  vec3 c = ApplyFXAA(tDiffuse, resolution, vUv).rgb;
  // A trace of film grain, most in the half-dark. It also hides steps in dark gradients.
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c += (fract(sin(dot(gl_FragCoord.xy + time * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * mix(0.02, 0.008, l);
  gl_FragColor = vec4(c, 1.0);
  // What is drawn on top still goes behind walls.
  gl_FragDepth = textureLod(tDepth, vUv, 0.0).x;
}`)
    this.last.depthTest = this.last.depthWrite = true
    this.last.depthFunc = AlwaysDepth
  }

  setSize(w: number, h: number): void {
    const half = (n: number, by: number) => Math.max(1, Math.round(n / by)), x = half(w, 2), y = half(h, 2)
    for (const t of [this.picture, this.full, this.toned]) t.setSize(w, h)
    for (const t of [this.corners, this.soft]) t.setSize(x, y)
    for (const m of [this.find, this.blur, this.mix]) m.uniforms.texel.value.set(1 / x, 1 / y)
    this.down.forEach((t, i) => t.setSize(half(w, 2 ** (i + 1)), half(h, 2 ** (i + 1))))
    this.up.forEach((t, i) => t.setSize(half(w, 2 ** (i + 1)), half(h, 2 ** (i + 1))))
    this.last.uniforms.resolution.value.set(1 / w, 1 / h)
  }
  private run(renderer: WebGLRenderer, material: ShaderMaterial, to: WebGLRenderTarget | null): void { this.quad.material = material; renderer.setRenderTarget(to); this.quad.render(renderer) }

  render(renderer: WebGLRenderer, scene: Scene, over: Scene, camera: PerspectiveCamera, time: number, glows: Glow[]): void {
    const half = Math.tan((camera.fov * Math.PI) / 360)
    camera.updateMatrixWorld()
    this.lens.set(half * camera.aspect, half)
    this.range.set(camera.near, camera.far)
    glows.forEach((g, i) => { this.lampAt[i].copy(g.at).applyMatrix4(camera.matrixWorldInverse); this.lampColor[i].copy(g.color) })
    camera.layers.set(0)
    renderer.setRenderTarget(this.picture)
    renderer.clear()
    renderer.render(scene, camera)
    this.run(renderer, this.find, this.corners)
    this.blur.uniforms.tCorners.value = this.corners.texture; this.blur.uniforms.way.value.set(1, 0)
    this.run(renderer, this.blur, this.soft)
    this.blur.uniforms.tCorners.value = this.soft.texture; this.blur.uniforms.way.value.set(0, 1)
    this.run(renderer, this.blur, this.corners)
    this.run(renderer, this.mix, this.full)
    let from = this.full
    this.down.forEach((to, i) => { Object.assign(this.shrink.uniforms.tFrom, { value: from.texture }); this.shrink.uniforms.first.value = i ? 0 : 1; this.shrink.uniforms.texel.value.set(1 / from.width, 1 / from.height); this.run(renderer, this.shrink, to); from = to })
    for (let i = this.up.length - 1; i >= 0; i--) { this.grow.uniforms.tFrom.value = from.texture; this.grow.uniforms.tFine.value = this.down[i].texture; this.grow.uniforms.texel.value.set(1 / from.width, 1 / from.height); this.run(renderer, this.grow, this.up[i]); from = this.up[i] }
    this.tone.uniforms.toneMappingExposure.value = renderer.toneMappingExposure
    this.run(renderer, this.tone, this.toned)
    this.last.uniforms.time.value = time % 10
    this.run(renderer, this.last, null)
    const clear = renderer.autoClear
    renderer.autoClear = false
    camera.layers.set(OVER)
    renderer.render(over, camera)
    camera.layers.set(0)
    camera.layers.enable(OVER)
    renderer.autoClear = clear
  }
  dispose(): void { this.picture.depthTexture?.dispose(); for (const x of [this.picture, this.corners, this.soft, this.full, this.toned, ...this.down, ...this.up, ...this.all, this.quad]) x.dispose() }
}
