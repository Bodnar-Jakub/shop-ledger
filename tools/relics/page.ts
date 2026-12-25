import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { reseed, THREE, Thing } from './kit'
import { MODELS, shrine } from './models'

const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap
const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture
/** Candles from above and the front, and cold moonlight along the edges. */
function stage(k: number): THREE.Scene {
  const s = new THREE.Scene(); s.environment = env; s.environmentIntensity = 0.55
  const key = new THREE.DirectionalLight('#ffd9a3', 3.3); key.position.set(-3 * k, 5 * k, 6 * k); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); const c = key.shadow.camera; c.left = c.bottom = -2.6 * k; c.right = c.top = 2.6 * k; c.far = 20 * k; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02 * k; key.shadow.radius = 4
  const cold = new THREE.DirectionalLight('#7fa6ff', 2.6); cold.position.set(5 * k, 3 * k, -4 * k); const warm = new THREE.DirectionalLight('#ff8a45', 1.1); warm.position.set(-5 * k, -1 * k, -2 * k); s.add(key, cold, warm); return s
}
/** Drawn at twice the size and made smaller, which softens every edge. */
function shoot(s: THREE.Scene, cam: THREE.Camera, w: number, h: number): string {
  r.setSize(w * 2, h * 2, false); r.setClearColor(0, 0); r.render(s, cam); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(r.domElement, 0, 0, w, h); return c.toDataURL('image/webp', 0.9)
}
Object.assign(window, {
  ids: Object.keys(MODELS),
  object(id: string, size: number): string {
    reseed(id.length * 31 + id.charCodeAt(0)); const t = new Thing(); MODELS[id](t); const s = stage(1), pivot = new THREE.Group(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 60); pivot.add(t); s.add(pivot); cam.position.set(0, 1.9, 8.4); cam.lookAt(0, 0, 0); cam.updateMatrixWorld()
    // Moved and scaled until its outline, as the camera sees it, fills the picture.
    for (let n = 0; n < 3; n++) { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; pivot.updateMatrixWorld(true); const v = new THREE.Vector3(); t.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const a = m.geometry.attributes.position, step = Math.max(1, Math.floor(a.count / 1500)); for (let i = 0; i < a.count; i += step) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y) } }); const k = 1.88 / Math.max(x1 - x0, y1 - y0), half = Math.tan(12 * Math.PI / 180) * 8.6; t.position.x -= ((x0 + x1) / 2) * half / pivot.scale.x; t.position.y -= ((y0 + y1) / 2) * half / pivot.scale.x; pivot.scale.multiplyScalar(k) }
    return shoot(s, cam, size, size)
  },
  shrine(level: number, w: number): string { reseed(level); const t = new Thing(); shrine(t, level); const s = stage(3), h = w * 1.25, cam = new THREE.OrthographicCamera(-4.15, 4.15, 5.3, -5.075, 0.1, 60); cam.position.set(0, 0, 20); s.add(t); return shoot(s, cam, w, h) },
})
