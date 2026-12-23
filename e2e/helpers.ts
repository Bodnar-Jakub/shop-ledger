import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, type ElectronApplication, type Page } from 'playwright'

export const dataDir = () => mkdtempSync(join(tmpdir(), 'shop-ledger-'))

export async function launch(data: string): Promise<{ app: ElectronApplication; page: Page; errors: string[] }> {
  const packaged = process.env.PACKAGED_APP
  const env: Record<string, string> = { ...(process.env as Record<string, string>), SHOP_LEDGER_DATA: data }
  delete env.NODE_OPTIONS
  delete env.ELECTRON_RUN_AS_NODE
  const app = await _electron.launch(packaged ? { executablePath: packaged, args: ['--no-sandbox'], env } : { args: ['--no-sandbox', process.cwd()], env })
  const page = await app.firstWindow()
  page.setDefaultTimeout(5000)
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.waitForSelector('#app > *')
  return { app, page, errors }
}

export async function newGame(page: Page, seed = 42): Promise<void> {
  await page.getByLabel('Seed').fill(String(seed))
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Skip guide' }).click()
}

/** Reads a number such as "Gold 1,240" from an element. */
export const number = async (page: Page, id: string) => Number((await page.getByTestId(id).innerText()).replace(/[^\d-]/g, ''))

export async function resize(app: ElectronApplication, width: number, height: number): Promise<void> {
  await app.evaluate(({ BrowserWindow }, [w, h]) => { const x = BrowserWindow.getAllWindows()[0]; x.setMinimumSize(200, 200); x.setContentSize(w, h) }, [width, height])
}
