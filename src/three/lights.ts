import { AdditiveBlending, BoxGeometry, DirectionalLight, HemisphereLight, Mesh, PointLight, Scene, Sprite, SpriteMaterial, Vector3 } from 'three'
import { FRONT } from '../sim/layout'
import { burning, lantern, mesh } from './models'
import { glow } from './textures'
import { HEIGHT, solid, solidDark } from './mason'

/** Lamps, moon and the light of the sky, indoors and out. */
export interface Lamp { light: PointLight; fire?: Mesh; halo: Sprite; power: number; phase: number; /** Where it hangs, and where its light is lent to while you are in the market. */ home?: Vector3; lent?: Vector3; /** Hung close to a wall there, so it burns lower. */ dim?: number; /** Not lit yet. */ out?: boolean }

/** Which lamps lend their light to the market, and where. They hang in rooms that cannot be seen from there, so it costs nothing extra to draw. */
export const LENT: Record<number, [number, number, number]> = { 1: [19.2, 2.75, 5.3], 2: [15.2, 2.4, FRONT + 4.55], 3: [21.3, 2.4, FRONT + 4.55], 5: [22.3, 2.45, FRONT + 0.75] }
/** The two on posts across the street, bought later. They stay lights without strength: taking lights away would stall the picture. */
const STREET_LAMPS = [7, 8]
/** How high the flames in the lanterns are. */
const FLAME = 0.11
export function buildLights(scene: Scene, dome: Mesh) {
  scene.add(new HemisphereLight('#62749e', '#33241a', 0.62))
  const moon = new DirectionalLight('#8fa8e0', 1.5)
  moon.position.set(9, 15, 11)
  Object.assign(moon.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 1, far: 44 })
  moon.shadow.bias = -0.0006
  moon.shadow.normalBias = 0.04
  scene.add(moon, moon.target)

  const halo = glow(), body = lantern()
  const lamps: Lamp[] = ([[-2.6, 2.5, 0.6, 27], [5.3, 2.35, 0.9, 23], [-2.4, 2.5, -6.4, 20], [6.9, 2.5, -4.35, 24], [-0.75, 2.5, FRONT + 0.4, 20], [2.2, 2.6, 4.3, 19], [-8.4, 2.5, -5.9, 18], [-6.4, 2.4, FRONT + 4.55, 30], [6.2, 2.4, FRONT + 4.55, 30]] as const).map(([x, y, z, power], i) => {
    const light = new PointLight('#ffc48c', power * 0.9, 15, 1.7)
    light.position.set(x, y - 0.02, z)
    const f = burning(FLAME)
    f.position.set(x, y - 0.065, z)
    const l = mesh(body, solid, false)
    l.position.set(x, y, z)
    const cord = new Mesh(new BoxGeometry(0.015, HEIGHT - y, 0.015), solidDark)
    cord.position.set(x, (HEIGHT + y) / 2 + 0.1, z)
    // The street lamps hang from their posts.
    cord.visible = z < FRONT + 4
    const h = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }))
    h.position.set(x, y, z)
    h.scale.setScalar(1.3)
    scene.add(light, f, l, cord, h)
    const lent = LENT[i]
    return { light, fire: f, halo: h, power, phase: i * 1.9, home: light.position.clone(), lent: lent && new Vector3(...lent), dim: i === 5 ? 0.35 : 1 }
  })

  {
    // The forge glows without a lantern.
    const light = new PointLight('#ff7a30', 20, 11, 1.8), h = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35 }))
    light.position.set(-10.7, 1.5, -7.7)
    h.position.set(-10.8, 1.05, -8.2)
    scene.add(light, h)
    lamps.push({ light, halo: h, power: 20, phase: 4.4 })
  }
  let away = 0
  return {
    lamps,
    /** Moves light and moon shadows along with you to the market and back. */
    stroll(out: boolean, dt: number, x: number): void {
      // The sky is far away from everywhere.
      dome.position.x = x
      away = Math.min(1, Math.max(0, away + (out ? dt : -dt) * 3))
      moon.position.x = away > 0.5 ? 27 : 9
      moon.target.position.x = away > 0.5 ? 18 : 0
      for (const l of lamps) if (l.lent) l.light.position.copy(away > 0.5 ? l.lent : l.home!)
    },
    opened(workshop: boolean, street: boolean): void { for (const i of STREET_LAMPS) { const l = lamps[i]; l.out = !street; l.fire!.visible = l.halo.visible = street } for (const l of lamps) if (l.light.position.z < 0 && l.light.position.x < -6) l.light.visible = workshop },
    flicker(t: number): void {
      for (const l of lamps) {
        const k = 1 + 0.05 * Math.sin(t * 7.3 + l.phase) + 0.035 * Math.sin(t * 13.7 + l.phase * 2)
        // Dark for a blink while it changes places.
        l.light.intensity = l.out ? 0 : l.power * 0.9 * k * (l.lent ? Math.abs(away * 2 - 1) * (away > 0.5 ? l.dim ?? 1 : 1) : 1)
        l.fire?.scale.setScalar(FLAME * (0.95 + (k - 1) * 2))
        l.halo.scale.setScalar(1.3 * k)
      }
    },
    shadows(count: number, size: number): void {
      moon.castShadow = count > 0
      // Without shadows the moon would shine straight through the roof.
      moon.intensity = count ? 1.5 : 0.3
      moon.shadow.mapSize.set(2048, 2048)
      lamps.forEach(({ light }, i) => {
        light.castShadow = i < count
        light.shadow.mapSize.set(size, size)
        light.shadow.bias = -0.004
        light.shadow.normalBias = 0.03
        light.shadow.radius = 4
        light.shadow.camera.near = 0.25
        light.shadow.map?.dispose()
        light.shadow.map = null
      })
    },
  }
}
