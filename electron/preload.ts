import { contextBridge, ipcRenderer } from 'electron'

function ask(channel: string, ...args: string[]): unknown {
  const r = ipcRenderer.sendSync(channel, ...args) as { ok: boolean; value?: unknown; error?: string }
  if (!r.ok) throw new Error(r.error)
  return r.value
}
contextBridge.exposeInMainWorld('saves', {
  list: () => ask('saves:list'),
  read: (slot: string) => ask('saves:read', slot),
  write: (slot: string, text: string) => { ask('saves:write', slot, text) },
})
