import { expect, test } from 'vitest'
import { RELICS } from '../src/sim/relics'
import { drawn } from '../src/ui/RelicIcon'
test('every relic has a drawing of its own', () => expect(RELICS.filter(r => !drawn(r.id))).toEqual([]))
