/** The fonts of the interface, for words painted on things in the shop. Almendra has no digits here: they come from the next font in line. */
export const TITLE = '"Almendra", "Alegreya Sans", Georgia, serif', BODY = '"Alegreya Sans", "Segoe UI", sans-serif'

/** Paint is not redrawn when a font arrives late, so the fonts are fetched before anything is drawn. The game starts without them if they fail. */
export function fontsReady(): Promise<unknown> {
  const all = [`700 40px ${TITLE}`, `400 40px ${BODY}`, `italic 400 40px ${BODY}`, `700 40px ${BODY}`].map(f => document.fonts.load(f, 'Aa 1'))
  return Promise.race([Promise.allSettled(all), new Promise(done => setTimeout(done, 2000))])
}
