/** Balance numbers adjusted against simulated games. See docs/balance.md. */
export const TUNE = {
  missionBase: 30,
  missionPerPoint: 1.5,
  /** Size of lots, orders and price swings. */
  dealSize: 0.28,
  /** New deals per tick once the pool is spent, about 6 a day. */
  dealRegen: 1 / 135,
  /** Higher means customers lean toward cheaper goods. */
  thrift: 0.95,
  rent: 34,
  /** Inherited debt, paid in five rising steps. */
  milestones: [1000, 3500, 9000, 19000, 34000],
}
