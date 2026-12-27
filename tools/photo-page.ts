// Runs in the browser for photos.ts: fetches surfaces and models first, as the game does.
import { loadGfx, pictured } from '../src/three/gfx'
void loadGfx(1024).then(async () => { await import('./photo-shots'); await pictured(); (window as any).ready = true })
