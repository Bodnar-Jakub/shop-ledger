import { ACESFilmicToneMapping, AmbientLight, Box3, BufferGeometry, DirectionalLight, Mesh, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { ITEMS } from '../src/sim/catalog'
import { goods } from '../src/three/items'
import { glass, surfaces } from '../src/three/models'
import { around } from '../src/three/view'
import { ACROSS } from '../src/ui/Pic'

/** Twice as large as they are ever shown, so they stay sharp on fine screens. */
const SIZE = 112
/** Long thin things lie across the picture, which shows them larger. */
const TILTED = new Set(['dagger', 'iron_sword', 'steel_sword', 'runeblade', 'spear', 'halberd', 'war_axe', 'mace', 'short_bow', 'longbow'])

/** Photographs every item once, side by side in the order of the catalogue, from the very models that stand on the shelves. */
export function takePictures(): string {
  const canvas = document.createElement('canvas'), rows = Math.ceil(ITEMS.length / ACROSS)
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }), scene = new Scene(), material = surfaces(0.16)
  try {
    renderer.setSize(ACROSS * SIZE, rows * SIZE, false)
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.25
    renderer.setScissorTest(true)
    const key = new DirectionalLight('#ffe6c4', 3.4), rim = new DirectionalLight('#a9c0ff', 1.6)
    key.position.set(-2, 3, 4)
    rim.position.set(4, 1.5, -2)
    scene.environment = around(renderer)
    scene.environmentIntensity = 1.1
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 10), box = new Box3(), size = new Vector3(), middle = new Vector3()
    camera.position.set(0, 0.7, 2)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    const item = new Mesh(goods(ITEMS[0].id), material), clear = new Mesh(new BufferGeometry(), glass), none = clear.geometry
    item.matrixAutoUpdate = false
    item.add(clear)
    scene.add(key, rim, new AmbientLight('#c9b8a4', 0.9), item)
    ITEMS.forEach((it, i) => {
      item.geometry = goods(it.id)
      clear.geometry = item.geometry.userData.glass ?? none
      const tilted = TILTED.has(it.id)
      item.rotation.set(0, tilted ? -0.35 : -0.5, tilted ? -0.72 : 0, 'ZXY')
      item.position.set(0, 0, 0)
      item.updateMatrix()
      // Framed as the camera sees it.
      const p = item.geometry.getAttribute('position'), v = new Vector3()
      box.makeEmpty()
      for (let k = 0; k < p.count; k++) box.expandByPoint(v.fromBufferAttribute(p, k).applyMatrix4(item.matrix).applyMatrix4(camera.matrixWorldInverse))
      box.getCenter(middle)
      const half = (Math.max(box.getSize(size).x, size.y) / 2) * 1.07
      Object.assign(camera, { left: middle.x - half, right: middle.x + half, top: middle.y + half, bottom: middle.y - half })
      camera.updateProjectionMatrix()
      item.matrixWorldNeedsUpdate = true
      const x = (i % ACROSS) * SIZE, y = (rows - 1 - Math.floor(i / ACROSS)) * SIZE
      renderer.setViewport(x, y, SIZE, SIZE)
      renderer.setScissor(x, y, SIZE, SIZE)
      renderer.render(scene, camera)
    })
    return canvas.toDataURL('image/png')
  } finally {
    scene.environment?.dispose()
    material.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
