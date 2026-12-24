// Runs in the browser for photos.ts.
import { GameView } from '../src/three/view'
import { Person } from '../src/three/people'
import { AmbientLight, Color, DirectionalLight, PerspectiveCamera, Scene, WebGLRenderer, Mesh, MeshStandardMaterial, ACESFilmicToneMapping } from 'three'
import { goods, surfaces } from '../src/three/models'
import { NEWCOMER } from '../src/sim/folk'
import { CLASSES } from '../src/sim/classes'
import { ITEMS } from '../src/sim/catalog'
const w = window as any
w.lineup = () => {
  const c = document.querySelector('canvas')!, r = new WebGLRenderer({ canvas: c, antialias: true }), out: Record<string, string> = {}
  r.toneMapping = ACESFilmicToneMapping; r.setSize(1500, 640, false)
  const light = (s: Scene) => { s.background = new Color('#3a3430'); const a = new DirectionalLight('#ffe0b8', 3.2); a.position.set(2, 3, 4); const b = new DirectionalLight('#9db8ff', 1.2); b.position.set(-4, 2, -2); s.add(a, b, new AmbientLight('#b8a898', 1.1)) }
  const s = new Scene(), cam = new PerspectiveCamera(30, 1500 / 640, 0.1, 50); light(s)
  const who: any[] = [[0, 'keeper'], [0, 'hero'], [1, 'hero'], [3, 'customer'], [330, 'customer'], [702, 'customer'], [1003, 'customer'], [1322, 'customer'], [2, 'goblin'], [6, 'goblin'], [0, 'golem']]
  const trades: any[] = CLASSES.slice(1).flatMap(t => [[3, 'customer', t], [1322, 'customer', t]])
  who.forEach(([l, k], i) => { const p = new Person(l, k); p.root.position.x = -4.6 + i * 0.9; p.root.rotation.y = 0.35; for (let n = 0; n < 40; n++) p.animate(0.03, i === 6 ? 2.6 : 0, i === 5); s.add(p.root) })
  cam.position.set(0, 1.5, 9); cam.lookAt(0, 1.05, 0); r.render(s, cam); out.front = c.toDataURL()
  cam.position.set(-2.6, 1.7, 3.4); cam.lookAt(-2.6, 1.35, 0); r.render(s, cam); out.close = c.toDataURL()
  cam.position.set(1.2, 1.6, -3.8); cam.lookAt(0.2, 1.2, 0); r.render(s, cam); out.back = c.toDataURL()
  const u = new Scene(); light(u)
  trades.forEach(([l, k, t], i) => { const p = new Person(l, k, t); p.root.position.x = -4.7 + i * 0.85; p.root.rotation.y = 0.35; for (let n = 0; n < 40; n++) p.animate(0.03, 0, false); u.add(p.root) })
  cam.position.set(0, 1.5, 9); cam.lookAt(0, 1.15, 0); r.render(u, cam); out.trades = c.toDataURL()
  cam.position.set(1.2, 1.7, -9); cam.lookAt(0, 1.15, 0); r.render(u, cam); out.tradesback = c.toDataURL()
  const f = new Scene(); light(f)
  for (let i = 0; i < 22; i++) { const p = new Person(NEWCOMER + [3, 330, 702, 1003, 1322, 1750, 2204, 2590, 3011, 3477, 3902][i % 11] + (i > 10 ? 4217 : 0), 'customer', i < 11 ? 'townsfolk' : CLASSES[1 + (i % 6)]); p.root.position.set(-4.6 + (i % 11) * 0.92, i < 11 ? 1.05 : -1.05, 0); p.root.rotation.y = 0.35; for (let n = 0; n < 40; n++) p.animate(0.03, 0, false); f.add(p.root) }
  cam.position.set(0, 1.1, 9.6); cam.lookAt(0, 1.05, 0); r.render(f, cam); out.newcomers = c.toDataURL()
  const g = new Scene(); light(g); const m = surfaces(0.24)
  ITEMS.forEach((it, i) => { const q = new Mesh(goods(it.id), m); q.position.set(-1.65 + (i % 12) * 0.3, 0.75 - Math.floor(i / 12) * 0.36, 0); q.rotation.y = 0.4; g.add(q) })
  cam.position.set(0, 0.5, 3.6); cam.lookAt(0, 0.12, 0); r.render(g, cam); out.goods = c.toDataURL()
  return out
}
w.shoot = (s: any, spots: any[], quality: any) => {
  const c = document.querySelector('canvas')!, v = new GameView(c, quality) as any
  v.reset()
  const out: Record<string, string> = {}
  let at = s.tick
  for (const [name, x, z, yaw, pitch, feed] of spots) {
    v.position = [x, z]; v.yaw = yaw; v.pitch = pitch; v.player.root.rotation.y = yaw + Math.PI; v.distance = 3; v.side = 0.6
    for (let i = 0; i < 4; i++) { v.render(s, (at += 0.01), 0.3, false, 1); }
    if (feed) { v.fed?.(feed); for (let i = 0; i < 4; i++) v.render(s, at, 0.27, false, 1) }
    if (name === 'title') v.backdrop(0.05)
    if (name === 'counter') { v.earned(141); v.render(s, at, 0.3, false, 1); v.earned(1204); v.earned(-60); v.render(s, at, 0.3, false, 1) }
    out[name] = c.toDataURL('image/png')
    out['draws ' + name] = c.dataset.draws!
  }
  return out
}
