import { post } from './ledger'
import { log } from './log'
import { perk } from './stars'
import { clamp } from './state'
import { TUNE } from './tuning'
import { fail, type GameState, OK, type Result } from './types'
import { MAX_PRICE } from './rules'
import { wholeNumber } from './validate'

export type LoanCommand = { type: 'takeLoan'; amount: number } | { type: 'repayLoan'; amount: number }

/** The 3D shop starts smaller and pays for its shelves and storage upgrades instead of districts. */
const soloRent = (s: GameState) => Math.round((1 - perk(s.world, 'thrifty')) * (23.2 + (s.upgrades.includes('rack') ? 4.8 : 0) + (s.upgrades.includes('vault') ? 9.6 : 0) + (s.world!.shelves.length - 1) * 6 + s.world!.shelves.filter(x => x.length > 6).length * 3))
export const rent = (s: GameState) => s.world ? soloRent(s) : Math.round(TUNE.rent + s.shop.capacity * 0.08 + s.shop.districts.length * 28 + (s.shop.shops - 1) * 70)
export const interest = (s: GameState) => Math.ceil(s.loan * 0.02)
export const loanLimit = (s: GameState) => 500 + s.campaign.milestone * 700
/** What someone is paid each night. Cousins ask less. */
export const wageOf = (s: GameState, k: { wage: number }) => Math.round(k.wage * (s.upgrades.includes('cousins') ? 2 / 3 : 1))
export const dailyBills = (s: GameState) => rent(s) + interest(s) + [...s.clerks, ...(s.world?.helpers ?? [])].reduce((a, k) => a + wageOf(s, k), 0)

export function payBills(s: GameState): void {
  const total = dailyBills(s)
  post(s, -rent(s), { kind: 'rent', note: 'Rent and upkeep' })
  for (const k of [...s.clerks, ...(s.world?.helpers ?? [])]) if (k.wage) post(s, -wageOf(s, k), { kind: 'wage', clerk: k.id, note: `Wage for ${k.name}` })
  if (s.loan) post(s, -interest(s), { kind: 'interest', note: 'Loan interest' })
  log(s, 'info', s.world && !s.world.helpers.length ? 'Paid rent and upkeep' : 'Paid rent, wages and interest', -total)
  s.reputation += (50 - s.reputation) * 0.02
  s.reputation = clamp(s.reputation, 0, 100)
}

export function applyLoan(s: GameState, c: LoanCommand): Result {
  const amount = wholeNumber(c.amount, 1, MAX_PRICE)
  if (amount === null) return fail('Amount must be a whole number of 1 or more.')
  if (c.type === 'takeLoan') {
    if (s.loan + amount > loanLimit(s)) return fail(`The bank lends you up to ${loanLimit(s)} in total.`)
    s.loan += amount
    post(s, amount, { kind: 'loan', note: 'Loan taken' })
    log(s, 'info', 'Loan taken', amount)
    return OK
  }
  if (!s.loan) return fail('You have no loan.')
  const paid = Math.min(amount, s.loan)
  if (paid > s.gold) return fail('Not enough gold.')
  s.loan -= paid
  post(s, -paid, { kind: 'loan', note: 'Loan repaid' })
  log(s, 'info', 'Loan repaid', -paid)
  return OK
}
