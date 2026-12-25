/** Plays shops at random and lists broken rules: npx tsx src/bots/fuzz.ts <from seed> <to seed>. */
import { ITEMS } from '../sim/catalog'
import { FEATS } from '../sim/feats'
import { RELICS, relicsFit } from '../sim/relics'
import { CORES, PERKS, tierId } from '../sim/stars'
import { RECIPES } from '../sim/craft'
import { MEALS, openTalents, TALENTS, wishText } from '../sim/goblins'
import { bedsUsed, BODIES, golemsOf, JOBS, plinths } from '../sim/helpers'
import { deserialize, serialize } from '../sim/save'
import { ALL_UPGRADES, applyShop, newShop, tickShop } from '../sim/shop'
import { addStock, units } from '../sim/stock'
import { inStore } from '../sim/world'
import { dayOf } from '../sim/state'
const [a, b] = process.argv.slice(2).map(Number), bad = new Map<string, string>(), count: Record<string, number> = {}
for (let seed = a; seed < b; seed++) {
  let s = newShop(seed), r = seed * 7919 + 1
  const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 2 ** 32), of = <T,>(x: readonly T[]) => x[Math.floor(rnd() * x.length)]
  s.gold = 300_000; s.startGold += 300_000 - 220; s.campaign.milestone = seed % 6
  // Some need one further down the list, so it takes a few rounds.
  const wanted = ALL_UPGRADES.filter(() => rnd() < 0.8)
  for (let i = 0; i < 4; i++) for (const u of wanted) if (!s.upgrades.includes(u.id)) applyShop(s, { type: 'upgrade', id: u.id })
  for (const c of CORES) for (let n = 1; n <= 3; n++) if (rnd() < 0.7) s.world!.feats[tierId(c.id, n)] = 0
  const flag = (k: string, x: string) => { if (!bad.has(k)) bad.set(k, `seed ${seed} day ${dayOf(s.tick)}: ${x}`) }
  for (let t = 0; t < 720 * 25; t++) {
    // Enough to go on with once the upgrades are bought.
    if (t % 720 === 0 && s.gold < 2000) { s.startGold += 2000; s.gold += 2000 }
    // Now and then a golem on purpose, or a crew full of goblins would never let one in.
    if (t % 360 === 0) applyShop(s, { type: 'buildGolem', body: of(BODIES) })
    if (t % 500 === 0) for (const g of golemsOf(s)) g.wear = Math.min(99, g.wear + 30)
    try { tickShop(s) } catch (e) { flag('crash tick', String((e as Error).stack).slice(0, 300)); break }
    if (rnd() < 0.05) {
      const w = s.world!, h = of(w.helpers)?.id ?? 'x', c: any = of([
        { type: 'talent', helper: h, id: of(TALENTS.flatMap(x => x.pair)).id }, { type: 'answer', helper: h, yes: rnd() < 0.5 }, { type: 'bonus', helper: h }, { type: 'setMeals', meals: of(MEALS) }, { type: 'setTurns', on: rnd() < 0.5 },
        { type: 'setJob', helper: h, job: of([...JOBS, 'any', 'rest']) }, { type: 'setJob', helper: h, job: of(JOBS) }, { type: 'hire', id: of(w.candidates)?.id ?? 'x' }, { type: 'buildGolem', body: of(BODIES) }, rnd() < 0.1 ? { type: 'dismiss', helper: h } : { type: 'serve' }, { type: 'setCraft', item: of(RECIPES).id, target: Math.floor(rnd() * 9) },
        { type: 'setHidden', item: of(ITEMS).id, hidden: rnd() < 0.3 }, { type: 'collect', id: of(FEATS).id }, { type: 'collectAll' }, { type: 'showRelic', place: Math.floor(rnd() * 6), id: rnd() < 0.3 ? null : of(RELICS).id }, { type: 'showRelic', place: Math.floor(rnd() * 5), id: of(Object.keys(w.relics.owned)) ?? null }, { type: 'buyPlace' }, { type: 'seenRelics' }, { type: 'buyPerk', id: of(PERKS).id }, { type: 'dropPerk', id: of(PERKS).id }, { type: 'setShowcase', item: rnd() < 0.2 ? null : of(ITEMS).id }, { type: 'handBack' }, { type: 'buyOut' }, { type: 'feed' }, { type: 'takeStore', item: of(ITEMS).id }, { type: 'stow' }, { type: 'order', item: of(ITEMS).id, qty: 1 + Math.floor(rnd() * 9) }])
      const ask = w.helpers.find(x => x.id === h)?.soul.ask?.id
      const before = serialize(s)
      let res
      try { res = applyShop(s, c) } catch (e) { flag(`crash ${c.type}`, String((e as Error).stack).slice(0, 300)); break }
      if (!res.ok && serialize(s) !== before) flag(`refused but changed ${c.type}`, JSON.stringify(c))
      if (!res.ok && c.type === 'buildGolem') count[`golem: ${res.error}`] = (count[`golem: ${res.error}`] ?? 0) + 1
      if (res.ok) { const k = c.type === 'answer' ? `answer ${ask} ${c.yes}` : c.type; count[k] = (count[k] ?? 0) + 1 }
      if (rnd() < 0.1) for (const x of w.helpers) x.soul.xp[of(JOBS)] += 200
      if (units(s) < s.shop.capacity - 20) addStock(s, of(ITEMS).id, 2, 10)
    }
    if (t % 40) continue
    const w = s.world!
    for (const i of ITEMS) if (inStore(s, i.id) < 0) flag('negative store', i.id)
    for (const h of w.helpers) {
      const o = h.soul
      if (!(o.mood >= 0 && o.mood <= 100)) flag('mood', String(o.mood))
      if (h.kind === 'golem' && (o.ask || o.talents.length || o.mood !== 50)) flag('golem soul', JSON.stringify(o))
      if (new Set(o.talents).size !== o.talents.length || TALENTS.some(x => x.pair.every(p => o.talents.includes(p.id)))) flag('talents', o.talents.join())
      if (o.ask && !wishText(h)) flag('text', o.ask.id)
      if (h.wage < 0 || !Number.isFinite(h.worth + h.spent + h.wage)) flag('money', h.name)
      openTalents(h)
    }
    if (!relicsFit(w.relics)) flag('relics', JSON.stringify(w.relics).slice(0, 200))
    if (bedsUsed(s) > w.slots || golemsOf(s).length > plinths(s)) flag('too many helpers', `${bedsUsed(s)}/${w.slots}, ${golemsOf(s).length}/${plinths(s)}`)
    if (w.helpers.filter(h => h.soul.ask).length > 1) flag('two wishes', '')
    if (new Set(w.helpers.map(h => h.name)).size !== w.helpers.length) flag('same name twice', w.helpers.map(h => h.name).join())
    if (t % 720 === 0) {
      const text = serialize(s), x = deserialize(text)
      if (!x.ok) flag('save refused', x.error)
      else { if (serialize(x.state) !== text) flag('save changed', ''); if (rnd() < 0.3) s = x.state }
    }
  }
}
console.log(JSON.stringify({ bad: [...bad], count }))
