/** Balance numbers adjusted against simulated games. See docs/balance.md. */
export const TUNE = {
  missionBase: 30,
  missionPerPoint: 6,
  rent: 34,
  /** Inherited debt, paid in five rising steps. */
  milestones: [800, 2200, 5000, 10000, 18000],
}
