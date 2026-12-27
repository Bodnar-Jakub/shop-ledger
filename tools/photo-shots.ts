// What photos.ts can photograph. photo-page.ts loads it once the models are there.
import { takePictures } from './pictures'
import { goods } from '../src/three/items'
import { around, GameView } from '../src/three/view'
import { Person } from '../src/three/people'
import { Box3, Vector3, AmbientLight, Color, DirectionalLight, PerspectiveCamera, Scene, WebGLRenderer, Mesh, MeshStandardMaterial, ACESFilmicToneMapping } from 'three'
import { mesh, model, surfaces } from '../src/three/models'
import { NEWCOMER } from '../src/sim/folk'
import { tickShop } from '../src/sim/shop'
import { CLASSES } from '../src/sim/classes'
import { CATEGORIES, ITEMS } from '../src/sim/catalog'
const w = window as any
const stage = () => {
  const c = document.querySelector('canvas')!, r = new WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true }), s = new Scene(), a = new DirectionalLight('#ffe0b8', 3), b = new DirectionalLight('#9db8ff', 1)
  r.toneMapping = ACESFilmicToneMapping; r.setSize(1500, 640, false); s.background = new Color('#4a443e'); a.position.set(2, 3, 4); b.position.set(-4, 2, -2); s.add(a, b, new AmbientLight('#b8a898', 1.1))
  return { c, r, s, cam: new PerspectiveCamera(30, 1500 / 640, 0.05, 50) }
}
/** Faces close by, a walk in steps, and what people do with their hands. */
w.study = () => {
  const { c, r, s, cam } = stage(), out: Record<string, string> = {}, shot = (n: string, who: Person[], from: number[], to: number[]) => { s.add(...who.map(p => p.root)); cam.position.set(from[0], from[1], from[2]); cam.lookAt(to[0], to[1], to[2]); r.render(s, cam); out[n] = c.toDataURL(); for (const p of who) p.dispose() }
  const row = (n: number, gap: number, make: (i: number) => Person, pose: (p: Person, i: number) => void) => Array.from({ length: n }, (_, i) => { const p = make(i); p.root.position.x = (i - (n - 1) / 2) * gap; pose(p, i); return p })
  const still = (p: Person, act = {}, turn = 0.3, speed = 0, frames = 60) => { p.root.rotation.y = turn; for (let n = 0; n < 90; n++) p.animate(0.03, 0, act); for (let n = 0; n < frames; n++) p.animate(0.03, speed, act) }
  shot('faces1', row(7, 0.5, i => new Person([0, 11, 12, 13, 14, 15, 16][i], i ? 'customer' : 'keeper', 'townsfolk', i % 2 === 1), p => still(p)), [0, 1.62, 2.75], [0, 1.6, 0])
  shot('faces2', row(7, 0.5, i => new Person(21 + i, 'customer', CLASSES[i], i % 2 === 0), p => still(p, {}, -0.35)), [0, 1.66, 2.75], [0, 1.62, 0])
  shot('town1', row(11, 0.82, i => new Person(31 + i, 'customer', 'townsfolk', i % 2 === 0), p => still(p)), [0, 1.4, 8.4], [0, 0.95, 0])
  shot('town2', row(11, 0.82, i => new Person(51 + i, 'customer', CLASSES[1 + (i % 6)], i % 2 === 0), p => still(p)), [0, 1.4, 8.4], [0, 1, 0])
  shot('back', row(11, 0.82, i => (i ? new Person(51 + i, i === 10 ? 'hero' : 'customer', CLASSES[1 + (i % 6)], i % 2 === 0) : new Person(0, 'keeper')), p => still(p, {}, 3.5)), [0, 1.4, 8.4], [0, 1, 0])
  shot('crew', row(9, 0.95, i => new Person(i, i < 6 ? 'goblin' : i < 8 ? 'golem' : 'hero'), (p, i) => still(p, i === 1 || i === 7 ? { carry: i === 7 ? 0.3 : 0.18 } : {}, 0.3, i === 2 || i === 6 ? 2 : 0)), [0, 1.3, 8], [0, 0.95, 0])
  const bodies = ['porter', 'smith', 'guardian', 'porter', 'smith', 'guardian'] as const, close = (name: string, turn: number) => shot(name, row(6, 1.7, i => new Person(i, 'golem', 'townsfolk', false, bodies[i]), (p, i) => still(p, i === 3 ? { carry: 0.3 } : i === 4 ? { work: 'hammer' } : {}, turn, i === 5 ? 1.5 : 0)), [0, 1.6, 8.4], [0, 1.25, 0])
  close('golems', 0.45); close('golemsback', 3.6)
  shot('goblins', row(5, 0.45, i => new Person(i, 'goblin'), p => still(p, {}, 0.35)), [0, 1.1, 2.6], [0, 0.85, 0])
  const strip = (name: string, speed: number, kind: 'keeper' | 'goblin' | 'customer', soft = false) => shot(name, row(9, 0.98, () => new Person(3, kind, 'townsfolk', soft), (p, i) => { still(p, {}, Math.PI / 2, speed, 60); (p as any).stride = i / 9; p.animate(0.0001, speed) }), [0, 1.1, 8.8], [0, 0.9, 0])
  strip('walk', 1.4, 'keeper'); strip('brisk', 2.4, 'customer', true); strip('jog', 3, 'keeper'); strip('run', 5.2, 'keeper'); strip('scurry', 6, 'goblin')
  const acts: any[] = [{ carry: 0.24 }, { carry: 0.1 }, { pose: 'wait' }, { pose: 'cross' }, { pose: 'glad' }, { work: 'hammer' }, { work: 'stir' }, { inspect: true }, { reach: 1.7, far: 1 }, { reach: 0.4, far: 1 }]
  shot('acts', row(10, 0.92, i => new Person(71 + i, 'customer', 'townsfolk', i % 2 === 0), (p, i) => { const a = { ...acts[i] }; if (a.reach) { const y = a.reach; p.root.rotation.y = 0.7; p.root.updateMatrixWorld(); a.reach = p.root.localToWorld(new Vector3(0.1, y, 0.6)) } still(p, a, 0.7) }), [0, 1.4, 8.6], [0, 0.95, 0])
  shot('talk', row(9, 0.95, i => new Person(81, 'customer', 'townsfolk', false), (p, i) => { p.root.rotation.y = 0.5; for (let n = 0; n < 40 + i * 77; n++) p.animate(0.03, 0, { pose: 'talk', speaking: true }) }), [0, 1.4, 8.6], [0, 0.95, 0])
  return out
}
/** Every item, one kind to a picture, with its number of triangles. */
w.items = () => {
  const { c, r, s, cam } = stage(), out: Record<string, string> = {}, m = surfaces(0.24)
  cam.position.set(0, 0.62, 2.45); cam.lookAt(0, 0.3, 0); cam.fov = 26; cam.updateProjectionMatrix()
  CATEGORIES.forEach(k => {
    const all = ITEMS.filter(i => i.category === k).map((it, i) => { const q = mesh(goods(it.id), m); q.position.set((i % 5 - 2) * 0.46, i < 5 ? 0.42 : -0.12, 0); q.rotation.y = -0.45; s.add(q); return q })
    r.render(s, cam); out[k] = c.toDataURL(); s.remove(...all)
  })
  console.warn(ITEMS.map(i => { const g = goods(i.id); return `${i.id} ${(g.getAttribute('position').count + (g.userData.glass?.getAttribute('position').count ?? 0)) / 3}` }).join(', '))
  return out
}
w.sheet = () => { const from = performance.now(), sheet = takePictures(); console.warn('ms', Math.round(performance.now() - from), 'bytes', sheet.length); return { sheet } }
w.lineup = () => {
  const c = document.querySelector('canvas')!, r = new WebGLRenderer({ canvas: c, antialias: true }), out: Record<string, string> = {}
  r.toneMapping = ACESFilmicToneMapping; r.setSize(1500, 640, false)
  const light = (s: Scene) => { s.background = new Color('#3a3430'); const a = new DirectionalLight('#ffe0b8', 3.2); a.position.set(2, 3, 4); const b = new DirectionalLight('#9db8ff', 1.2); b.position.set(-4, 2, -2); s.add(a, b, new AmbientLight('#b8a898', 1.1)) }
  const s = new Scene(), cam = new PerspectiveCamera(30, 1500 / 640, 0.1, 50); light(s)
  const who: any[] = [[0, 'keeper'], [0, 'hero'], [1, 'hero'], [3, 'customer'], [330, 'customer'], [702, 'customer'], [1003, 'customer'], [1322, 'customer'], [2, 'goblin'], [6, 'goblin'], [0, 'golem']]
  const trades: any[] = CLASSES.slice(1).flatMap(t => [[3, 'customer', t], [1322, 'customer', t]])
  who.forEach(([l, k], i) => { const p = new Person(l, k); p.root.position.x = -4.6 + i * 0.9; p.root.rotation.y = 0.35; for (let n = 0; n < 40; n++) p.animate(0.03, i === 6 ? 2.6 : 0, i === 5 ? { carry: 0.24 } : {}); s.add(p.root) })
  cam.position.set(0, 1.5, 9); cam.lookAt(0, 1.05, 0); r.render(s, cam); out.front = c.toDataURL()
  cam.position.set(-2.6, 1.7, 3.4); cam.lookAt(-2.6, 1.35, 0); r.render(s, cam); out.close = c.toDataURL()
  cam.position.set(1.2, 1.6, -3.8); cam.lookAt(0.2, 1.2, 0); r.render(s, cam); out.back = c.toDataURL()
  const u = new Scene(); light(u)
  trades.forEach(([l, k, t], i) => { const p = new Person(l, k, t); p.root.position.x = -4.7 + i * 0.85; p.root.rotation.y = 0.35; for (let n = 0; n < 40; n++) p.animate(0.03, 0); u.add(p.root) })
  cam.position.set(0, 1.5, 9); cam.lookAt(0, 1.15, 0); r.render(u, cam); out.trades = c.toDataURL()
  cam.position.set(1.2, 1.7, -9); cam.lookAt(0, 1.15, 0); r.render(u, cam); out.tradesback = c.toDataURL()
  const f = new Scene(); light(f)
  for (let i = 0; i < 22; i++) { const p = new Person(NEWCOMER + [3, 330, 702, 1003, 1322, 1750, 2204, 2590, 3011, 3477, 3902][i % 11] + (i > 10 ? 4217 : 0), 'customer', i < 11 ? 'townsfolk' : CLASSES[1 + (i % 6)]); p.root.position.set(-4.6 + (i % 11) * 0.92, i < 11 ? 1.05 : -1.05, 0); p.root.rotation.y = 0.35; for (let n = 0; n < 40; n++) p.animate(0.03, 0); f.add(p.root) }
  cam.position.set(0, 1.1, 9.6); cam.lookAt(0, 1.05, 0); r.render(f, cam); out.newcomers = c.toDataURL()
  return out
}
w.shoot = (s: any, spots: any[], quality: any) => {
  const c = document.querySelector('canvas')!, v = new GameView(c, quality) as any
  v.reset()
  const out: Record<string, string> = {}
  let at = s.tick
  for (const [name, x, z, yaw, pitch, feed, when] of spots) {
    v.position = [x, z]; v.yaw = yaw; v.pitch = pitch; v.player.root.rotation.y = yaw + Math.PI; v.distance = 3; v.side = 0.6
    // Lets the street fill up first, without drawing each step.
    v.eyes.set(x, 1.6, z)
    if (when) v.street.time = when
    for (let i = 0; i < 60; i++) v.street.update(s, 0.1, v.position, v.eyes, v.camera.position, true, true, () => {}, () => {})
    for (let i = 0; i < 70; i++) v.night.update(s, at, 0.1, v.position, v.eyes, v.camera.position)
    for (let i = 0; i < 4; i++) { v.render(s, (at += 0.01), 0.3, false, 1); }
    if (feed) { v.fed?.(feed); for (let i = 0; i < 4; i++) v.render(s, at, 0.27, false, 1) }
    if (name === 'title') v.backdrop(0.05)
    if (name === 'counter') { v.earned(141); v.render(s, at, 0.3, false, 1); v.earned(1204); v.earned(-60); v.render(s, at, 0.3, false, 1) }
    out[name] = c.toDataURL('image/png')
    out['draws ' + name] = `${c.dataset.draws} calls, ${Math.round(v.renderer.info.render.triangles / 1000)}k triangles`
  }
  return out
}
/** Plays on from a saved shop, one drawn frame at a time, and photographs customers from close by as they choose, carry and haggle. */
w.live = (s: any) => {
  const c = document.querySelector('canvas')!, v = new GameView(c, 'low') as any, out: Record<string, string> = {}, dt = 1 / 30, seen: Record<string, number> = {}
  v.reset(); v.position = [-7.6, -5.6]
  let part = 0, frames = 0
  const jumps: string[] = [], last = new Map<number, number[]>()
  const snap = (name: string, at: Vector3, turn: number, far: number, high: number) => {
    const cam = new PerspectiveCamera(36, 960 / 540, 0.05, 60)
    cam.position.set(at.x + Math.sin(turn) * far, high + 0.35, at.z + Math.cos(turn) * far); cam.lookAt(at.x, high, at.z)
    v.renderer.render(v.stage.scene, cam); out[name] = c.toDataURL()
  }
  while (frames++ < 30 * 40) {
    part += dt * 4
    while (part >= 1) { tickShop(s); part-- }
    v.render(s, s.tick + part, dt, false, 1)
    for (const q of s.world.customers) {
      const k = v.walkers.get(q.id); if (!k) continue
      const p = k.person.root.position, was = last.get(q.id), kind = q.state === 'browsing' ? (k.seen ? 'inspect' : q.until - s.tick - part < 4.1 ? 'reach' : '') : q.haggle && q.place === 0 ? 'haggle' : q.place === 0 ? 'counter' : q.place > 0 ? 'wait' : q.state === 'leaving' ? 'leave' : 'walk'
      if (was && Math.hypot(p.x - was[0], p.z - was[1]) > 5.5 * dt) jumps.push(`${q.state} ${q.place} ${Math.hypot(p.x - was[0], p.z - was[1]).toFixed(2)}`)
      last.set(q.id, [p.x, p.z])
      if (kind) seen[kind] ??= 0
      if (kind && ++seen[kind] === 14) snap(kind, p, k.person.root.rotation.y + (kind === 'reach' ? 1.35 : kind === 'inspect' ? -1.5 : 0.8), kind === 'inspect' ? 2 : 2.7, 1.2)
    }
  }
  console.warn(JSON.stringify(seen), 'jumps', jumps.length, jumps.slice(0, 8).join('; '))
  return out
}

/** Any models, in the light of the shop: `tools/photos.ts <folder> model file:node,file:node@low`. Each from the front, the side and close by. */
w.model = (names: string) => {
  const { c, r, s, cam } = stage(), out: Record<string, string> = {}, m = surfaces(0.12)
  s.environment = around(r); s.environmentIntensity = 0.8
  for (const name of names.split(',')) {
    const [file, node] = name.split(':'), q = mesh(model(file, node), m), box = new Box3().setFromObject(q), at = box.getCenter(new Vector3()), far = box.getSize(new Vector3()).length()
    s.add(q)
    const cells = [[0.5, 0.35, 1.75], [2.2, 0.25, 1.75], [0.25, 0.15, 0.9]] as const
    r.setScissorTest(true)
    cells.forEach(([turn, up, near], i) => { cam.aspect = 500 / 640; cam.updateProjectionMatrix(); cam.near = 0.01; cam.position.set(at.x + Math.sin(turn) * far * near * 1.3, at.y + up * far, at.z + Math.cos(turn) * far * near * 1.3); cam.lookAt(at); r.setViewport(i * 500, 0, 500, 640); r.setScissor(i * 500, 0, 500, 640); r.render(s, cam) })
    out[`${file}-${node}`.replace(/\W/g, '_')] = c.toDataURL(); s.remove(q)
    console.warn(name, (q.geometry.getAttribute('position')?.count ?? 0) / 3, 'triangles', box.getSize(new Vector3()).toArray().map(x => x.toFixed(3)).join(' x '))
  }
  return out
}
