import { app, BrowserWindow, ipcMain, Menu, session } from 'electron'
import { join } from 'node:path'
import { SaveFiles } from './files'

// Tests use their own folder so they never touch real saves.
if (process.env.SHOP_LEDGER_DATA) app.setPath('userData', process.env.SHOP_LEDGER_DATA)
// No spell-check downloads, updates or other traffic from the browser engine.
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')
app.setName('Shop Ledger')
// The folder keeps its first name: saves are already there, and the 2D game keeps its own in "Shop Ledger".
if (!process.env.SHOP_LEDGER_DATA) app.setPath('userData', join(app.getPath('appData'), 'Shop Ledger 3D'))
const saves = new SaveFiles(join(app.getPath('userData'), 'saves'))

/** Answers on the event itself, so a save made while closing finishes in time. */
function answer(channel: string, fn: (...args: string[]) => unknown): void {
  ipcMain.on(channel, (e, ...args: unknown[]) => {
    try { e.returnValue = { ok: true, value: fn(...(args.map(String))) } } catch (err) { e.returnValue = { ok: false, error: String(err) } }
  })
}
answer('saves:list', () => saves.list())
answer('saves:read', slot => saves.read(slot))
answer('saves:write', (slot, text) => saves.write(slot, text))

function open(): void {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1180, minHeight: 700, backgroundColor: '#14181a', title: 'Shop Ledger',
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', e => e.preventDefault())
  win.webContents.on('before-input-event', (_e, key) => { if (key.type === 'keyDown' && key.key === 'F11' && !key.isAutoRepeat) win.setFullScreen(!win.isFullScreen()) })
  void win.loadFile(join(__dirname, '..', 'dist', 'index.html'))
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => BrowserWindow.getAllWindows()[0]?.focus())
  void app.whenReady().then(() => {
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null)
    session.defaultSession.setSpellCheckerEnabled(false)
    session.defaultSession.setSpellCheckerLanguages([])
    // The game is fully offline: nothing but its own files may load.
    session.defaultSession.webRequest.onBeforeRequest((d, done) => done({ cancel: !/^(file|devtools|data|blob):/.test(d.url) }))
    open()
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) open() })
  })
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
}
