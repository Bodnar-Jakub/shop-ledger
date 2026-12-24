import { DepthTexture, HalfFloatType, type PerspectiveCamera, type Scene, ShaderMaterial, UnsignedIntType, Vector2, type WebGLRenderer, WebGLRenderTarget } from 'three'
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js'

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
const DEPTH = `
uniform sampler2D tDepth; uniform vec2 lens; uniform vec2 range;
float far(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * range.x * range.y / (range.y + range.x - z * (range.y - range.x)); }
vec3 spot(vec2 uv) { float d = far(uv); return vec3((uv * 2.0 - 1.0) * lens * d, -d); }`

/** Draws the scene, then darkens corners and where things touch, worked out from depth alone at half size. */
export class ScenePass extends Pass {
  private readonly picture = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 })
  private readonly corners = new WebGLRenderTarget(1, 1)
  private readonly soft = new WebGLRenderTarget(1, 1)
  private readonly lens = new Vector2()
  private readonly range = new Vector2()
  private readonly find: ShaderMaterial
  private readonly blur: ShaderMaterial
  private readonly mix: ShaderMaterial
  private readonly quad = new FullScreenQuad()

  constructor(private readonly scene: Scene, private readonly camera: PerspectiveCamera) {
    super()
    this.picture.depthTexture = new DepthTexture(1, 1, UnsignedIntType)
    const depth = { tDepth: { value: this.picture.depthTexture }, lens: { value: this.lens }, range: { value: this.range } }
    const make = (uniforms: ShaderMaterial['uniforms'], fragmentShader: string) => new ShaderMaterial({ uniforms: { ...depth, ...uniforms }, vertexShader, fragmentShader, depthTest: false, depthWrite: false })
    this.find = make({ texel: { value: new Vector2() } }, `${DEPTH}
varying vec2 vUv; uniform vec2 texel;
void main() {
  vec3 p = spot(vUv);
  if (-p.z > 22.0) { gl_FragColor = vec4(1.0); return; }
  // The smaller step on each side keeps edges from bleeding into what is behind them.
  vec3 r = spot(vUv + vec2(texel.x, 0.0)) - p, l = p - spot(vUv - vec2(texel.x, 0.0)), u = spot(vUv + vec2(0.0, texel.y)) - p, d = p - spot(vUv - vec2(0.0, texel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, sum = 0.0;
  const float REACH = 0.55;
  for (int i = 0; i < 14; i++) {
    float k = (float(i) + 0.5) / 14.0, a = float(i) * 2.39996 + turn;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * k * REACH / (lens * -p.z) * 0.5;
    vec3 v = spot(uv) - p;
    float q = dot(v, v);
    sum += max(0.0, dot(v, n) - 0.025 + p.z * 0.004) / (q + 0.012) * max(0.0, 1.0 - q / (REACH * REACH)) * 0.36;
  }
  gl_FragColor = vec4(vec3(clamp(1.0 - sum * 0.42, 0.0, 1.0)), 1.0);
}`)
    this.blur = make({ tCorners: { value: this.corners.texture }, texel: { value: new Vector2() } }, `${DEPTH}
varying vec2 vUv; uniform sampler2D tCorners; uniform vec2 texel;
void main() {
  float d = far(vUv), sum = 0.0, all = 0.0;
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
    vec2 uv = vUv + vec2(float(x), float(y)) * texel;
    float w = max(0.001, 1.0 - abs(far(uv) - d) * 5.0);
    sum += texture2D(tCorners, uv).x * w; all += w;
  }
  gl_FragColor = vec4(vec3(sum / all), 1.0);
}`)
    this.mix = make({ tPicture: { value: this.picture.texture }, tCorners: { value: this.soft.texture } }, `${DEPTH}
varying vec2 vUv; uniform sampler2D tPicture; uniform sampler2D tCorners;
void main() {
  vec4 c = texture2D(tPicture, vUv);
  float shade = mix(texture2D(tCorners, vUv).x, 1.0, smoothstep(9.0, 20.0, far(vUv)));
  // Flames and glows make their own light, so nothing dims them.
  shade = mix(shade, 1.0, smoothstep(0.7, 1.8, dot(c.rgb, vec3(0.3, 0.6, 0.1))));
  gl_FragColor = vec4(c.rgb * mix(vec3(0.05, 0.035, 0.03), vec3(1.0), shade), c.a);
}`)
  }
  override setSize(w: number, h: number): void {
    this.picture.setSize(w, h)
    const x = Math.max(1, Math.round(w / 2)), y = Math.max(1, Math.round(h / 2))
    this.corners.setSize(x, y)
    this.soft.setSize(x, y)
    this.find.uniforms.texel.value.set(1 / x, 1 / y)
    this.blur.uniforms.texel.value.set(1 / x, 1 / y)
  }
  override render(renderer: WebGLRenderer, _write: WebGLRenderTarget, read: WebGLRenderTarget): void {
    const half = Math.tan((this.camera.fov * Math.PI) / 360)
    this.lens.set(half * this.camera.aspect, half)
    this.range.set(this.camera.near, this.camera.far)
    renderer.setRenderTarget(this.picture)
    renderer.clear()
    renderer.render(this.scene, this.camera)
    for (const [material, to] of [[this.find, this.corners], [this.blur, this.soft], [this.mix, read]] as const) {
      this.quad.material = material
      renderer.setRenderTarget(to)
      this.quad.render(renderer)
    }
  }
  override needsSwap = false
  override dispose(): void { this.picture.depthTexture?.dispose(); for (const x of [this.picture, this.corners, this.soft, this.find, this.blur, this.mix, this.quad]) x.dispose() }
}

/** Last touches on the finished picture: warm lights, cool shadows, darker edges and a trace of grain. */
export const GRADE = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
  vertexShader,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float time;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 0.97);
  c *= mix(vec3(0.94, 0.99, 1.09), vec3(1.0, 1.0, 0.985), smoothstep(0.04, 0.45, l));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
  vec2 v = vUv - 0.5;
  c *= 1.0 - smoothstep(0.12, 0.62, dot(v, v)) * 0.75;
  c += (fract(sin(dot(gl_FragCoord.xy + time * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.018;
  gl_FragColor = vec4(c, 1.0);
}`,
}
