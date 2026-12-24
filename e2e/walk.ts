import type { Page } from 'playwright'
import type { Point } from '../src/sim/layout'

export const at = async (page: Page): Promise<Point> => page.getByTestId('world').evaluate(c => [Number((c as HTMLElement).dataset.x), Number((c as HTMLElement).dataset.z)])
/** Walks with the real keys, one axis at a time. The camera starts facing -x, so W is -x and D is -z. */
export async function walkTo(page: Page, ...points: Point[]): Promise<void> {
  for (const to of points) for (const axis of [0, 1] as const) {
    for (let i = 0; ; i++) {
      const d = to[axis] - (await at(page))[axis]
      if (Math.abs(d) < 0.2) break
      // With slow frames one tap can overshoot forever, so close is good enough in the end.
      if (i > 15 && Math.abs(d) < 0.45) break
      if (i > 25) throw new Error(`Stuck at ${await at(page)} on the way to ${to}`)
      const key = axis === 0 ? (d < 0 ? 'KeyW' : 'KeyS') : (d < 0 ? 'KeyD' : 'KeyA')
      await page.keyboard.down(key)
      await page.waitForTimeout(Math.min(700, Math.max(40, Math.abs(d) * 260)))
      await page.keyboard.up(key)
    }
  }
}

/** Steps toward something until the game offers it, so slow drawing on a test machine cannot matter. */
export async function faceUntil(page: Page, key: string, offer: RegExp): Promise<void> {
  const prompt = page.getByTestId('prompt')
  for (let i = 0; i < 15; i++) {
    if (await prompt.count() && offer.test(await prompt.innerText())) return
    await page.keyboard.down(key)
    await page.waitForTimeout(200)
    await page.keyboard.up(key)
    await page.waitForTimeout(150)
  }
  throw new Error(`Never offered ${offer}. At ${await at(page)}, offered: ${await prompt.count() ? await prompt.innerText() : 'nothing'}`)
}
