import { Mesh, SkinnedMesh, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { CLASSES } from '../src/sim/classes'
import { FOLK, lookOf, softOf } from '../src/sim/folk'
import type { GameState } from '../src/sim/types'
import type { Kind } from '../src/three/looks'
import { Person } from '../src/three/people'
import { BONES } from '../src/three/rig'

const skins = (p: Person) => { const all: SkinnedMesh[] = []; p.root.traverse(o => { if (o instanceof SkinnedMesh) all.push(o) }); return all }
const skin = (p: Person) => skins(p)[0]
const triangles = (p: Person) => skins(p).filter(m => m.geometry.getAttribute('normal')).reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3, 0)
const place = (p: Person, bone: string) => { p.root.updateMatrixWorld(true); return p.root.getObjectByName(bone)!.getWorldPosition(new Vector3()) }
const KINDS: [Kind, number][] = [['keeper', 0], ['goblin', 3], ['golem', 1], ['hero', 2], ['customer', 5]]

test('everybody is one whole shape, without holes in the numbers', () => {
  for (const [kind, look, trade] of [...KINDS.map(([k, l]) => [k, l, 'townsfolk'] as const), ...CLASSES.flatMap(c => [1, 2, 3, 4, 5, 6].map(l => ['customer', l * 7919, c] as const))]) {
    const p = new Person(look, kind, trade, look % 2 === 1), name = `${kind} ${look} ${trade}`, human = kind !== 'goblin' && kind !== 'golem'
    // Skin, eyes, hair, hands, clothes and a light shape for the shadow. A goblin has five such parts, a golem its body and its shadow.
    expect(skins(p).length, name).toBe(human ? 6 : kind === 'goblin' ? 5 : 2)
    for (const { geometry: g } of skins(p)) {
      for (const a of ['position', 'skinWeight', ...['normal', 'color'].filter(x => g.getAttribute(x))]) expect((g.getAttribute(a).array as Float32Array).every(Number.isFinite), `${name} ${a}`).toBe(true)
      const w = g.getAttribute('skinWeight'), i = g.getAttribute('skinIndex')
      for (let n = 0; n < w.count; n += 13) { expect(w.getX(n) + w.getY(n) + w.getZ(n) + w.getW(n)).toBeCloseTo(1, 3); for (const x of [i.getX(n), i.getY(n), i.getZ(n), i.getW(n)]) expect(x).toBeLessThan(BONES.length) }
    }
    expect(triangles(p), name).toBeLessThan(human ? 62_000 : kind === 'goblin' ? 95_000 : 50_000)
    p.dispose()
  }
}, 30_000)
test('a foot on the ground stays where it is while the body moves on', () => {
  for (const [kind, look] of KINDS) for (const speed of kind === 'goblin' ? [1, 2] : [1, 1.6, 2.4, 3, 5.2]) {
    const p = new Person(look, kind), dt = 1 / 120, last: Record<string, Vector3> = {}
    let slid = 0, planted = 0, low = 9
    for (let i = 0; i < 480; i++) {
      p.root.position.z += speed * dt
      p.animate(dt, speed)
      if (i < 120) continue
      for (const b of ['footL', 'footR']) {
        const at = place(p, b), was = last[b]
        low = Math.min(low, at.y)
        // Down flat: the ankle is as low as it gets.
        if (was && at.y < ankle(kind) + 0.006 && was.y < ankle(kind) + 0.006) { slid += Math.abs(at.z - was.z); planted += speed * dt }
        last[b] = at
      }
    }
    expect(planted, `${kind} at ${speed}`).toBeGreaterThan(0.1)
    expect(slid / planted, `${kind} at ${speed} slides`).toBeLessThan(0.12)
    expect(low, `${kind} at ${speed} sinks`).toBeGreaterThan(ankle(kind) * 0.9 - 0.012)
  }
})
const ankle = (k: Kind) => ({ keeper: 0.09, goblin: 0.065, golem: 0.12, hero: 0.092, customer: 0.094 })[k]
test('standing still, both feet stay put whatever the rest does', () => {
  const p = new Person(4, 'customer'), poses = ['', 'browse', 'talk', 'wait', 'cross', 'glad'] as const
  for (let i = 0; i < 60; i++) p.animate(0.03, 0)
  const from = place(p, 'footL')
  for (const pose of poses) for (let i = 0; i < 90; i++) { p.animate(0.03, 0, { pose }); expect(place(p, 'footL').distanceTo(from), pose).toBeLessThan(0.02) }
})
test('a hand reaches what it goes for, on every board of a shelf', () => {
  for (const soft of [true, false]) for (const y of [0.4, 1.06, 1.72]) for (const x of [-0.4, 0, 0.4]) {
    const p = new Person(9, 'customer', 'townsfolk', soft), to = new Vector3(x, y, 0.62)
    for (let i = 0; i < 90; i++) p.animate(0.03, 0, { reach: to, far: 1 })
    // Palm and fingers cover the last stretch.
    expect(Math.min(place(p, 'handL').distanceTo(to), place(p, 'handR').distanceTo(to)), `${soft} ${x} ${y}`).toBeLessThan(0.27)
  }
})
test('both hands hold what is carried, also on the move', () => {
  for (const [kind, look] of KINDS) {
    const half = kind === 'golem' ? 0.3 : kind === 'goblin' ? 0.18 : 0.24, p = new Person(look, kind)
    for (let i = 0; i < 200; i++) {
      p.animate(1 / 60, 2, { carry: half })
      if (i < 90) continue
      const l = place(p, 'handL'), r = place(p, 'handR'), box = p.load.getWorldPosition(new Vector3())
      expect(l.x, kind).toBeGreaterThan(half * 0.85); expect(r.x, kind).toBeLessThan(-half * 0.85)
      for (const h of [l, r]) { expect(Math.abs(h.y - box.y), kind).toBeLessThan(0.3); expect(Math.abs(h.z - box.z), kind).toBeLessThan(0.18) }
    }
  }
})
test('people let go of everything when they leave', () => {
  for (const [kind, look] of KINDS) {
    const p = new Person(look, kind), before = skin(p).skeleton, worn = new Set(skins(p).map(m => m.geometry)), human = kind !== 'goblin' && kind !== 'golem'
    let own = 0, shared = 0
    p.root.traverse(o => { if (o instanceof Mesh) o.geometry.addEventListener('dispose', () => { if (worn.has(o.geometry)) shared++; else own++ }) })
    p.dispose()
    expect(own, kind).toBeGreaterThan(0)
    // Clothes and faces are worn by others too, and stay.
    if (human) expect(shared, kind).toBe(0)
    expect(before.boneTexture, kind).toBeNull()
  }
})
test('the same clothes are made once, and everyone in town still looks different', () => {
  const a = new Person(12), b = new Person(12), seen = new Set<string>()
  expect(skins(a).map(m => m.geometry)).toEqual(skins(b).map(m => m.geometry))
  for (const f of FOLK) { const p = new Person(lookOf({ seed: 5 } as GameState, f), 'customer', 'townsfolk', softOf(f)); seen.add(skins(p).map(m => m.geometry.uuid).join() + [...skin(p).skeleton.boneMatrices!.slice(BONES.length * 16)].map(x => x.toFixed(2)).join()); p.dispose() }
  expect(seen.size).toBe(FOLK.length)
})
test('half the town has softer faces', () => { expect(FOLK.filter(softOf).length).toBe(40) })
test('steps in a long dress are shorter, and still do not slide', () => {
  const p = new Person(3, 'customer', 'mage', true), dt = 1 / 120
  let slid = 0, planted = 0, was = place(p, 'footL')
  for (let i = 0; i < 480; i++) {
    p.root.position.z += 2.4 * dt
    p.animate(dt, 2.4)
    const at = place(p, 'footL')
    if (i > 120 && at.y < 0.1 && was.y < 0.1) { slid += Math.abs(at.z - was.z); planted += 2.4 * dt }
    was = at
  }
  expect(planted).toBeGreaterThan(0.3)
  expect(slid / planted).toBeLessThan(0.12)
})
test('golems of every body are whole, stand on their feet and hold what they carry', () => {
  for (const body of ['porter', 'smith', 'guardian'] as const) {
    const p = new Person(1, 'golem', 'townsfolk', false, body), g = skin(p).geometry
    expect((g.getAttribute('position').array as Float32Array).every(Number.isFinite), body).toBe(true)
    expect((g.index?.count ?? g.getAttribute('position').count) / 3, body).toBeLessThan(50_000)
    g.computeBoundingBox()
    expect(Math.abs(g.boundingBox!.min.y), body).toBeLessThan(0.02)
    for (let i = 0; i < 120; i++) p.animate(1 / 60, 0, { carry: 0.3 })
    for (const b of ['footL', 'footR']) expect(Math.abs(place(p, b).y - 0.12), `${body} ${b}`).toBeLessThan(0.02)
    const box = p.load.getWorldPosition(new Vector3())
    for (const h of [place(p, 'handL'), place(p, 'handR')]) { expect(Math.abs(h.x), body).toBeGreaterThan(0.25); expect(Math.abs(h.y - box.y), body).toBeLessThan(0.3) }
    p.dispose()
  }
})
