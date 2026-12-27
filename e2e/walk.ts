import type { Page } from 'playwright'
import type { Point } from '../src/sim/layout'

/** Where the player stands. The game says so from its first drawn frame on; asked sooner, the answer would be no number, and a walk would never end. */
export const at = async (page: Page): Promise<Point> => page.locator('[data-testid=world][data-x]').evaluate(c => [Number((c as HTMLElement).dataset.x), Number((c as HTMLElement).dataset.z)])
const press = (page: Page, axis: 0 | 1, d: number, ms: number) => hold(page, axis === 0 ? (d < 0 ? 'KeyW' : 'KeyS') : (d < 0 ? 'KeyD' : 'KeyA'), ms)
async function hold(page: Page, key: string, ms: number): Promise<void> {
  await page.keyboard.down(key)
  // Counted in frames, as the game does, which never moves further than a tenth of a second in one. Letting go takes a frame too.
  await page.evaluate(ms => new Promise<void>(done => { let last = performance.now(), sum = 0; const f = () => { const now = performance.now(); sum += Math.min(100, now - last); last = now; if (sum >= ms) done(); else requestAnimationFrame(f) }; requestAnimationFrame(f) }), Math.max(1, ms - 60))
  await page.keyboard.up(key)
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => done())))
}
/** Walks with the real keys, one axis at a time. The camera starts facing -x, so W is -x and D is -z. */
export async function walkTo(page: Page, ...points: Point[]): Promise<void> {
  for (const to of points) for (const axis of [0, 1] as const) {
    for (let i = 0; ; i++) {
      const d = to[axis] - (await at(page))[axis]
      if (Math.abs(d) < 0.2) break
      // With slow frames one tap can overshoot forever, so close is good enough in the end.
      if (i > 15 && Math.abs(d) < 0.45) break
      if (i > 40) throw new Error(`Stuck at ${await at(page)} on the way to ${to}`)
      const before = await at(page)
      await press(page, axis, d, Math.min(700, Math.max(40, Math.abs(d) * 260)))
      // Caught on a door post: step sideways toward the middle of the way, as a person would.
      const now = await at(page), side = axis ? 0 : 1, off = to[side] - now[side]
      if (Math.abs(now[axis] - before[axis]) < 0.02 && Math.abs(off) > 0.05) await press(page, side, off, 60)
    }
  }
}

/** Steps toward something until the game offers it, so slow drawing on a test machine cannot matter. */
export async function faceUntil(page: Page, key: string, offer: RegExp): Promise<void> {
  const prompt = page.getByTestId('prompt')
  for (let i = 0; i < 15; i++) {
    if (await prompt.count() && offer.test(await prompt.innerText())) return
    // By the clock, a slow machine could let go before the game has drawn a single frame.
    await hold(page, key, 200)
    await page.waitForTimeout(150)
  }
  const seen = async (css: string) => (await page.locator(css).allInnerTexts()).map(x => x.replace(/\s+/g, ' ').slice(0, 90)).join(' | ')
  throw new Error(`Never offered ${offer}. At ${await at(page)}, offered: ${await prompt.count() ? await prompt.innerText() : 'nothing'}. Top: ${await seen('header')}. Windows: ${await seen('[role=dialog]')}. Notes: ${await seen('.stopped, .town article')}`)
}
