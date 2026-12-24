import type { SoundName } from './heard'

type Out = { ctx: BaseAudioContext; to: AudioNode; at: number }
let hiss: AudioBuffer | null = null
function noiseFor(ctx: BaseAudioContext): AudioBuffer {
  if (hiss?.sampleRate === ctx.sampleRate) return hiss
  hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const d = hiss.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return hiss
}
/** A quick rise and a natural fade. */
function shape({ ctx, to, at }: Out, after: number, long: number, loud: number): GainNode {
  const g = ctx.createGain(), t = at + after
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(loud, t + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, t + long)
  g.connect(to)
  return g
}
function tone(o: Out, hz: number, long: number, loud: number, after = 0, kind: OscillatorType = 'sine', slide = hz): void {
  const s = o.ctx.createOscillator(), t = o.at + after
  s.type = kind
  s.frequency.setValueAtTime(hz, t)
  if (slide !== hz) s.frequency.exponentialRampToValueAtTime(slide, t + long)
  s.connect(shape(o, after, long, loud))
  s.start(t)
  s.stop(t + long + 0.02)
}
function noise(o: Out, hz: number, long: number, loud: number, after = 0, kind: BiquadFilterType = 'lowpass', q = 1): void {
  const s = o.ctx.createBufferSource(), f = o.ctx.createBiquadFilter(), t = o.at + after
  s.buffer = noiseFor(o.ctx)
  f.type = kind
  f.frequency.value = hz
  f.Q.value = q
  s.connect(f).connect(shape(o, after, long, loud))
  s.start(t, Math.random() * 0.4)
  s.stop(t + long + 0.02)
}
/** Paper: air that swells and dies away while its colour slides from one pitch to another. */
function brush(o: Out, from: number, to: number, long: number, loud: number, after = 0): void {
  const s = o.ctx.createBufferSource(), f = o.ctx.createBiquadFilter(), g = o.ctx.createGain(), t = o.at + after
  s.buffer = noiseFor(o.ctx)
  f.type = 'bandpass'
  f.Q.value = 0.9
  f.frequency.setValueAtTime(from, t)
  f.frequency.exponentialRampToValueAtTime(to, t + long)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(loud, t + long * 0.35)
  g.gain.exponentialRampToValueAtTime(0.0001, t + long)
  s.connect(f).connect(g).connect(o.to)
  s.start(t, Math.random() * 0.4)
  s.stop(t + long + 0.02)
}
/** Metal and glass ring at uneven steps. */
const ring = (o: Out, hz: number, long: number, loud: number, after = 0) => [1, 2.76, 5.4].forEach((k, i) => tone(o, hz * k, long / (i + 1), loud / (i * 1.6 + 1), after))

/** Every sound, and the shortest time in seconds before it may play again, so a busy shop at 4x never rattles. */
const VOICES: Record<SoundName, [gap: number, play: (o: Out) => void]> = {
  coins: [0.35, o => { ring(o, 2100, 0.22, 0.12); ring(o, 2650, 0.25, 0.1, 0.07); noise(o, 6000, 0.05, 0.05, 0, 'highpass') }],
  crate: [0.6, o => { noise(o, 260, 0.22, 0.7); tone(o, 95, 0.2, 0.4, 0, 'sine', 55); noise(o, 900, 0.07, 0.15, 0.05) }],
  lift: [0.12, o => { noise(o, 1100, 0.11, 0.25, 0, 'bandpass'); tone(o, 170, 0.1, 0.12, 0, 'triangle', 230) }],
  place: [0.12, o => { noise(o, 420, 0.12, 0.5); tone(o, 150, 0.11, 0.25, 0, 'triangle', 90) }],
  grumble: [2, o => { tone(o, 150, 0.2, 0.13, 0, 'sawtooth', 120); tone(o, 125, 0.32, 0.13, 0.2, 'sawtooth', 82) }],
  build: [0.3, o => { for (const t of [0, 0.17, 0.34]) { noise(o, 1500, 0.06, 0.4, t, 'bandpass'); tone(o, 240, 0.08, 0.25, t, 'triangle', 170) } ring(o, 880, 0.6, 0.09, 0.5) }],
  milestone: [1, o => [523, 659, 784, 1047].forEach((hz, i) => { tone(o, hz, 0.9, 0.16, i * 0.13, 'triangle'); ring(o, hz, 0.6, 0.05, i * 0.13) })],
  night: [1, o => { ring(o, 330, 2.2, 0.16); ring(o, 330, 2.2, 0.12, 0.7) }],
  breakage: [0.5, o => { noise(o, 3800, 0.2, 0.35, 0, 'highpass'); for (const [hz, t] of [[2900, 0.02], [3700, 0.07], [2300, 0.12]]) ring(o, hz, 0.12, 0.08, t) }],
  return: [1, o => { tone(o, 196, 0.35, 0.16, 0, 'sawtooth'); tone(o, 294, 0.6, 0.16, 0.28, 'sawtooth') }],
  notice: [4, o => { noise(o, 2600, 0.09, 0.2, 0, 'bandpass'); noise(o, 700, 0.06, 0.4, 0.12) }],
  stopped: [1, o => { tone(o, 110, 0.7, 0.2, 0, 'sawtooth', 48); noise(o, 300, 0.4, 0.25, 0.1) }],
  scratch: [3, o => { for (let i = 0; i < 5; i++) noise(o, 900 + i * 120, 0.07, 0.3, i * 0.09 + Math.random() * 0.03, 'bandpass', 3) }],
  nothing: [0.3, o => chew(o)],
  spit: [0.3, o => { chew(o); noise(o, 700, 0.12, 0.5, 0.88, 'bandpass'); ring(o, 2100, 0.25, 0.12, 1.05); ring(o, 2500, 0.25, 0.1, 1.15) }],
  gift: [0.3, o => { chew(o); [659, 880, 1319].forEach((hz, i) => ring(o, hz, 0.7, 0.1, 0.9 + i * 0.12)) }],
  bless: [0.3, o => { chew(o); [392, 494, 587, 784].forEach((hz, i) => tone(o, hz, 1.6, 0.1, 0.9 + i * 0.06)) }],
  curse: [0.3, o => { chew(o); tone(o, 92, 1.5, 0.22, 0.9, 'sawtooth', 58); tone(o, 98, 1.5, 0.2, 0.9, 'sawtooth', 55); noise(o, 200, 1.2, 0.4, 0.9) }],
  hoard: [0.3, o => { chew(o); for (let i = 0; i < 16; i++) ring(o, 1700 + Math.random() * 1500, 0.25, 0.07, 0.9 + i * 0.06); [523, 659, 784, 1047].forEach((hz, i) => tone(o, hz, 1, 0.13, 1 + i * 0.12, 'triangle')) }],
  strike: [0.05, o => { ring(o, 1150, 0.5, 0.2); noise(o, 3000, 0.04, 0.3, 0, 'highpass') }],
  stir: [0.05, o => { ring(o, 1900, 0.18, 0.08); noise(o, 1300, 0.22, 0.18, 0, 'bandpass') }],
  miss: [0.05, o => { noise(o, 380, 0.12, 0.5); tone(o, 130, 0.14, 0.25, 0, 'triangle', 80) }],
  // A heavy cover falls open, and the leaves settle after it.
  ledger: [0.15, o => { tone(o, 118, 0.2, 0.26, 0, 'sine', 62); noise(o, 340, 0.13, 0.3); brush(o, 600, 1500, 0.3, 0.2, 0.06); brush(o, 1300, 800, 0.16, 0.1, 0.27) }],
  // One leaf, turned with a fingertip.
  page: [0.07, o => { brush(o, 850, 1700, 0.15, 0.2); tone(o, 290, 0.05, 0.05, 0, 'sine', 210) }],
  wood: [0.1, o => { noise(o, 330, 0.08, 0.28); tone(o, 105, 0.06, 0.12, 0, 'sine', 75) }],
  stone: [0.1, o => { noise(o, 850, 0.05, 0.2); tone(o, 140, 0.04, 0.08) }],
  dirt: [0.1, o => noise(o, 520, 0.09, 0.45, 0, 'bandpass', 0.7)],
  lute: [3, o => tune(o)],
  hooves: [0.4, o => { for (const t of [0, 0.19]) { noise(o, 1300, 0.04, 0.3, t, 'bandpass', 2); tone(o, 330, 0.05, 0.14, t, 'triangle', 190) } }],
  bark: [2, o => { for (const t of [0, 0.24]) { tone(o, 420, 0.11, 0.16, t, 'sawtooth', 190); noise(o, 900, 0.09, 0.22, t, 'bandpass') } }],
  cluck: [0.8, o => { for (const [t, hz] of [[0, 620], [0.11, 700], [0.2, 960]]) tone(o, hz, 0.07, 0.1, t, 'triangle', hz * 0.72) }],
  owl: [20, o => { tone(o, 392, 0.3, 0.09, 0, 'sine', 370); tone(o, 392, 0.16, 0.08, 0.5, 'sine', 380); tone(o, 385, 0.6, 0.09, 0.72, 'sine', 350) }],
}
/** A few plucked bars in a minor key, never quite the same. Where one ends, the next goes on. */
const SCALE = [220, 261.6, 293.7, 329.6, 392, 440, 523.3]
let note = 2
function tune(o: Out): void {
  const pluck = (hz: number, after: number, loud: number) => { tone(o, hz, 0.85, loud, after, 'triangle'); tone(o, hz * 2, 0.4, loud * 0.35, after); noise(o, 2400, 0.012, loud * 0.5, after, 'bandpass') }
  const bass = [110, 130.8, 98, 146.8][Math.floor(Math.random() * 4)]
  for (const [i, t] of [0, 0.38, 0.57, 0.76, 1.14, 1.52, 1.9, 2.09, 2.28].entries()) {
    note = Math.min(SCALE.length - 1, Math.max(0, note + [-1, 1, 1, -1, 2, -2, 0][Math.floor(Math.random() * 7)]))
    if (i % 4 === 0) pluck(bass * (i % 8 ? 1.5 : 1), t, 0.11)
    pluck(SCALE[note], t, 0.13)
  }
}
/** It takes 0.9 seconds to make up its mind, like the lid. */
function chew(o: Out): void { for (const t of [0.05, 0.25, 0.45, 0.63]) { noise(o, 480, 0.1, 0.5, t); tone(o, 105, 0.12, 0.25, t, 'triangle', 65) } }

/** Draws a sound into any audio graph, so it can also be measured without a speaker. */
export const voice = (name: SoundName, ctx: BaseAudioContext, to: AudioNode, at: number) => VOICES[name][1]({ ctx, to, at })

const MOST = 6
/** Quiet at the low end, where ears notice small steps. */
export const loudness = (volume: number) => (Math.min(10, Math.max(0, volume)) / 10) ** 2
let out: { ctx: AudioContext; gain: GainNode; since: number } | null = null, broken = false
const last = new Map<SoundName, number>()
let recent: number[] = []
/** How often each sound has played, for the tests. */
const played: Partial<Record<SoundName, number>> = {}

export function setVolume(volume: number): void { if (out) out.gain.gain.value = loudness(volume) }
/** Plays a sound now. Without a working speaker the game simply stays quiet. */
export function play(name: SoundName, volume: number, near = 1): void {
  if (broken || volume <= 0 || near <= 0.02) return
  const now = performance.now() / 1000
  if (now - (last.get(name) ?? -99) < VOICES[name][0]) return
  recent = recent.filter(t => now - t < 0.25)
  if (recent.length >= MOST) return
  try {
    if (!out) {
      const ctx = new AudioContext({ latencyHint: 'interactive' }), gain = ctx.createGain(), limit = ctx.createDynamicsCompressor()
      limit.threshold.value = -14
      gain.connect(limit).connect(ctx.destination)
      out = { ctx, gain, since: now }
    }
    // Sounds asked for while the speaker is asleep would all come at once later.
    if (out.ctx.state !== 'running') { void out.ctx.resume().catch(() => {}); if (out.ctx.currentTime > 0 || now - out.since > 0.5) return }
    setVolume(volume)
    const g = out.ctx.createGain()
    g.gain.value = Math.min(1, near)
    g.connect(out.gain)
    voice(name, out.ctx, g, out.ctx.currentTime + 0.005)
    setTimeout(() => g.disconnect(), 4000)
    last.set(name, now)
    recent.push(now)
    played[name] = (played[name] ?? 0) + 1
    document.documentElement.dataset.heard = JSON.stringify(played)
  } catch (e) { broken = true; console.warn(`No sound: ${String(e)}`) }
}
