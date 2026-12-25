import { byId } from './catalog'
import { EFFECTS } from './cellar'
import { loanLimit } from './costs'
import { FRIEND, GRUDGE } from './folk'
import { CHEERY, LEAVING } from './goblins'
import { netByDay, SOLD } from './reports'
import { themedKind } from './stands'
import { DAY, dayOf } from './state'
import { broke, newToday, reach, step } from './trials'
import type { GameState } from './types'

/** Tricky achievements that show in how the shop stands, looked at every tick. */
export function watch(s: GameState): void {
  const w = s.world!, t = w.trials, now = t.today
  if (now.bare && w.shelves.some(x => x.some(Boolean))) now.bare = false
  if (now.idle && !(w.helpers.length && w.helpers.every(h => h.job === 'rest'))) now.idle = false
  const kind = themedKind(w)
  if (kind !== now.theme) { now.theme = kind; now.themed = 0 }
  if (kind) now.themed++
  if (w.effects.some(e => !EFFECTS[e.id].good)) now.cursed++
  if (s.reputation <= 15 && !t.run.hated) step(s, 'hated', 2)
  if (s.reputation >= 85 && t.run.hated) reach(s, 'hated')
  broken(s)
  if (s.tick % 15) return
  for (const [name, r] of Object.entries(w.folk)) {
    if (r.regard <= GRUDGE) { if (!t.grudges.includes(name)) t.grudges.push(name) }
    else if (r.regard >= FRIEND && t.grudges.includes(name)) { t.grudges = t.grudges.filter(n => n !== name); reach(s, 'second') }
  }
  for (const h of w.helpers) if (h.kind === 'goblin') {
    if (h.soul.mood < LEAVING) { if (!t.low.includes(h.id)) t.low.push(h.id) }
    else if (h.soul.mood >= CHEERY && t.low.includes(h.id)) reach(s, 'talked')
  }
  t.low = t.low.filter(id => w.helpers.some(h => h.id === id && h.soul.mood < CHEERY))
}
/** Not a coin left. Also looked at after everything the player does, since time may stand still. */
export function broken(s: GameState): void { if (s.gold === 0) reach(s, 'nothing') }

/** Looks back on the day that has just ended, before anything of the new one happens. */
export function dayEnds(s: GameState): void {
  const w = s.world!, t = w.trials, was = t.today, day = dayOf(s.tick) - 1
  t.today = newToday(day + 1, true)
  delete t.run.oneman
  delete t.run.dining
  if (!was.whole || was.day !== day) return
  const sold = s.ledger.filter(e => SOLD.has(e.cause.kind) && dayOf(e.tick) === day), net = netByDay(s)[day - 1].net
  const other = sold.filter(e => byId(e.cause.item!).category !== 'food'), food = sold.length - other.length
  if (sold.length && !other.length) {
    if (net >= 1000) reach(s, 'onetrick')
    else if (net >= 500) broke(s, 'onetrick', `Earned ${net} of 1,000 with food alone`, true)
  } else if (other.length && net >= 1000 && food >= other.length) broke(s, 'onetrick', `Sold ${byId(other[0].cause.item!).name}, which is not food`, true)
  const dear = sold.filter(e => e.amount >= (e.cause.cogs ?? 0))
  if (sold.length >= 30 && !dear.length) reach(s, 'charity')
  else if (sold.length >= 10 && dear.length < sold.length / 2) broke(s, 'charity', dear.length ? `Sold ${byId(dear[0].cause.item!).name} without a loss` : `Made ${sold.length} of 30 sales at a loss`, true)
  if (was.bare) {
    if (net >= 500) reach(s, 'bare')
    else if (net >= 150) broke(s, 'bare', `Earned ${net} of 500 with bare shelves`, true)
  }
  if (was.cursed * 2 >= DAY) {
    if (net >= 1000) reach(s, 'proud')
    else if (net >= 300) broke(s, 'proud', `Earned ${net} of 1,000 while cursed`, true)
  }
  // The first tick of a new game is never seen.
  if (was.themed >= DAY - 1) reach(s, 'themed')
  else if (was.themed * 2 >= DAY) broke(s, 'themed', 'The shelves held one kind for only part of the day', true)
  if (was.idle && net > 0) step(s, 'holiday', 3)
  else broke(s, 'holiday', was.idle ? 'A day of rest without a profit' : w.helpers.length ? 'Somebody went back to work' : 'There is nobody left to rest')
}

/** Once the night's bills are paid. */
export function nightEnds(s: GameState): void {
  const nights = s.world!.trials.run.brink ?? 0
  if (s.gold < 0) { if (nights < 4) step(s, 'brink', 5) }
  else if (nights >= 4) reach(s, 'brink')
  else broke(s, 'brink', `Back above 0 after ${nights} of 4 nights`)
  if (s.loan > 0 && s.loan >= loanLimit(s)) step(s, 'borrowed', 10)
  else broke(s, 'borrowed', s.loan ? 'The bank would have lent more' : 'The loan was paid back')
}
