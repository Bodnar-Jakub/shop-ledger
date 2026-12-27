import { FRONT } from '../sim/layout'

/** Every lamp of the shop, the street and the market: plain numbers, shared by the game and by tools/gfx/light.ts, which works out how their light bounces about. */
export interface LampSpot { at: [x: number, y: number, z: number]; power: number; color: string; /** Which part of the world it lights. */ room: Room }
export type Room = 'shop' | 'store' | 'work' | 'yard' | 'street' | 'market'
const WARM = '#ffdcb4', DIM = '#ffd2a0'
export const FORGE_LAMP = 9
export const LAMPS: LampSpot[] = [
  { at: [-2.6, 2.48, 0.6], power: 25, color: WARM, room: 'shop' },
  { at: [5.3, 2.33, 0.9], power: 22, color: WARM, room: 'shop' },
  { at: [-2.4, 2.48, -6.4], power: 20, color: DIM, room: 'store' },
  { at: [6.9, 2.48, -4.35], power: 20, color: DIM, room: 'yard' },
  { at: [-0.75, 2.48, FRONT + 0.4], power: 17, color: DIM, room: 'street' },
  { at: [2.2, 2.58, 4.3], power: 18, color: WARM, room: 'shop' },
  { at: [-8.4, 2.48, -5.9], power: 16, color: DIM, room: 'work' },
  { at: [-6.4, 2.38, FRONT + 4.55], power: 24, color: DIM, room: 'street' },
  { at: [6.2, 2.38, FRONT + 4.55], power: 24, color: DIM, room: 'street' },
  // The forge glows without a lantern.
  { at: [-10.7, 1.5, -7.7], power: 17, color: '#ff8a44', room: 'work' },
  { at: [19.2, 2.75, 5.3], power: 20, color: DIM, room: 'market' },
  { at: [15.2, 2.4, FRONT + 4.55], power: 18, color: DIM, room: 'market' },
  { at: [21.3, 2.4, FRONT + 4.55], power: 21, color: DIM, room: 'market' },
  { at: [22.3, 2.45, FRONT + 0.75], power: 7, color: DIM, room: 'market' },
]
/** The two on posts across the street, bought later. */
export const STREET_LAMPS = [7, 8]
/** Light fades with the square of the distance, and is gone at this many metres. */
export const REACH = 14

/** Points at which bounced light is known. They lie in the middle of the walls, so that the next ones are clear of them on either side. */
export const GRID = { x: -12.5, y: 0.3, z: -10.5, step: [0.5, 0.55, 0.5], count: [86, 8, 54] } as const
/** How far off a surface its light is looked up, in metres. */
export const OFF = 0.35
/** Light that is in the bounced light but is no lamp: the night sky, the moon, windows seen from inside and from outside, and the fire across the street. */
export const SOURCES = ['sky', 'moon', 'cold', 'warm', 'fire'] as const
export const MOON_FROM = [9, 15, 11] as const
export const MOON_WAY = MOON_FROM.map(v => v / Math.hypot(...MOON_FROM))
export const FIRE_LAMP = [3.4, 0.55, FRONT + 3.75] as const
