import { addChampion, MAX_CONTACTS } from './champion'
import { post } from './ledger'
import { log } from './log'
import { MAX_PRICE } from './rules'
import { clamp } from './state'
import { TUNE } from './tuning'
import { fail, type GameState, OK, type Result } from './types'
import { wholeNumber } from './validate'

export interface Campaign { milestone: number; debtLeft: number; mode: 'campaign' | 'endless' | 'bankrupt'; warningDays: number; finishedAt?: number; /** The 3D shop pays its debt in steps of its own. */ goals?: number[] }
export type CampaignCommand = { type: 'payDebt'; amount: number } | { type: 'buyUpgrade'; id: string }

export const WARNING_DAYS = 5
export const MILESTONES = TUNE.milestones
export const goalsOf = (s: GameState) => s.campaign.goals ?? MILESTONES
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const TOTAL = sum(MILESTONES)

export interface Upgrade { id: string; name: string; text: string; cost: number; milestone: number; after?: string; effect(s: GameState): void }
const shelves = (id: string, name: string, more: number, cost: number, milestone: number, after?: string): Upgrade =>
  ({ id, name, text: `Storage +${more}`, cost, milestone, after, effect: s => { s.shop.capacity += more } })
const district = (id: string, name: string, cost: number, milestone: number): Upgrade =>
  ({ id, name, text: 'Reach a new district: more customers, higher upkeep', cost, milestone, effect: s => { s.shop.districts.push(id) } })
const slot = (id: string, name: string, cost: number, milestone: number, after?: string): Upgrade =>
  ({ id, name, text: 'Room for one more clerk', cost, milestone, after, effect: s => { s.shop.clerkSlots++ } })
const champion = (id: string, name: string, cost: number, milestone: number, after?: string): Upgrade =>
  ({ id, name, text: 'One more champion to send on missions', cost, milestone, after, effect: addChampion })

export const UPGRADES: Upgrade[] = [
  shelves('shelves1', 'Taller shelves', 60, 300, 0),
  { id: 'workshop', name: 'Workshop', text: 'Craft goods from materials and halve gear repairs', cost: 550, milestone: 0, effect: s => { s.shop.workshop = true } },
  slot('counter1', 'Second counter', 450, 0),
  shelves('shelves2', 'Back room', 100, 900, 1, 'shelves1'),
  district('harbor', 'Harbor district', 1100, 1),
  champion('champion2', 'Second champion', 1500, 1),
  slot('counter2', 'Third counter', 1300, 2, 'counter1'),
  shelves('shelves3', 'Cellar', 160, 2100, 2, 'shelves2'),
  district('temple', 'Temple district', 2600, 2),
  champion('champion3', 'Third champion', 3800, 3, 'champion2'),
  slot('counter3', 'Fourth counter', 3000, 3, 'counter2'),
  shelves('shelves4', 'Warehouse', 260, 4500, 3, 'shelves3'),
  district('oldtown', 'Old town', 5200, 3),
  { id: 'shop2', name: 'Second shop', text: 'Many more customers and larger deals', cost: 8000, milestone: 4, effect: s => { s.shop.shops++ } },
]

export const initCampaign = (s: GameState) => { s.campaign = { milestone: 0, debtLeft: TOTAL, mode: 'campaign', warningDays: 0 } }

/** Gold still needed to reach the next milestone. */
export function nextPayment(s: GameState): number {
  const goals = goalsOf(s), paid = sum(goals) - s.campaign.debtLeft
  let goal = 0
  for (let i = 0; i <= s.campaign.milestone && i < goals.length; i++) goal += goals[i]
  return Math.max(0, goal - paid)
}

/** Gives the 3D shop its own debt. What an older save has already paid still counts. */
export function setGoals(s: GameState, goals: number[]): void {
  const paid = sum(goalsOf(s)) - s.campaign.debtLeft
  s.campaign.goals = goals
  s.campaign.debtLeft = Math.max(0, sum(goals) - paid)
  if (s.campaign.mode === 'campaign') progress(s)
}

function progress(s: GameState): void {
  const { length } = goalsOf(s)
  while (s.campaign.milestone < length && nextPayment(s) === 0) {
    s.campaign.milestone++
    s.contacts = Math.min(MAX_CONTACTS, s.contacts + 1)
    s.reputation = clamp(s.reputation + 5, 0, 100)
    log(s, 'good', `Milestone ${s.campaign.milestone} of ${length} reached`)
  }
  if (s.campaign.milestone < length) return
  s.campaign.mode = 'endless'
  s.campaign.finishedAt = s.tick
  log(s, 'good', 'The debt is gone. The shop is truly yours.')
}

export function applyCampaign(s: GameState, c: CampaignCommand): Result {
  if (c.type === 'payDebt') {
    const amount = wholeNumber(c.amount, 1, MAX_PRICE)
    if (amount === null) return fail('Amount must be a whole number of 1 or more.')
    if (!s.campaign.debtLeft) return fail('The debt is already paid.')
    const paid = Math.min(amount, s.campaign.debtLeft)
    if (paid > s.gold) return fail('Not enough gold.')
    post(s, -paid, { kind: 'debt', note: 'Paid off inherited debt' })
    log(s, 'good', 'Paid off part of the debt', -paid)
    s.campaign.debtLeft -= paid
    progress(s)
    return OK
  }
  const u = UPGRADES.find(x => x.id === c.id)
  if (!u) return fail('Unknown upgrade.')
  if (s.upgrades.includes(u.id)) return fail('You already have this.')
  if (s.campaign.milestone < u.milestone) return fail(`Unlocks at milestone ${u.milestone}.`)
  if (u.after && !s.upgrades.includes(u.after)) return fail(`Needs ${UPGRADES.find(x => x.id === u.after)!.name} first.`)
  if (u.cost > s.gold) return fail('Not enough gold.')
  post(s, -u.cost, { kind: 'upgrade', ref: u.id, note: u.name })
  s.upgrades.push(u.id)
  u.effect(s)
  log(s, 'good', `Upgrade: ${u.name}`, -u.cost)
  return OK
}

export function checkBankruptcy(s: GameState): void {
  if (s.gold >= 0) { s.campaign.warningDays = 0; return }
  s.campaign.warningDays++
  if (s.campaign.warningDays >= WARNING_DAYS) {
    s.campaign.mode = 'bankrupt'
    log(s, 'bad', 'The shop has gone bankrupt')
  } else log(s, 'bad', `In the red. ${WARNING_DAYS - s.campaign.warningDays} days left to recover`)
}
