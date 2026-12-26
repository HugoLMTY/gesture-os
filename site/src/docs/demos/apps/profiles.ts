import { defineDemo } from '../define'

export default defineDemo({
  height: 240,
  html: (s) => `
    <p class="hint">${s.t('The screen is a tablet. Tick the box to make it a phone: the example changes the profile live.', 'L’écran est une tablette. Cochez la case pour en faire un téléphone : l’exemple change de profil en direct.')}</p>
    <label><input type="checkbox" id="phone" /> ${s.t('Narrow screen', 'Écran étroit')}</label>
    <ul id="log"></ul>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    label { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; cursor: pointer; }
    input { width: 22px; height: 22px; }
    #log { font: 12px/1.8 'IBM Plex Mono', monospace; padding-left: 16px; overflow-wrap: anywhere; }
  `,
  ambient: (s) => {
    const log = s.root.querySelector<HTMLElement>('#log')!
    const line = (text: string) => (log.appendChild(document.createElement('li')).textContent = text)
    // The file of the app, with one key that does not exist: `checkProfile` says so.
    const appFile = { maxAlive: 6, grid: { columns: 10 }, colour: 'red' }
    const warn = (message: string) => line(`warn: ${message}`)
    const box = s.root.querySelector<HTMLInputElement>('#phone')!
    // Stands for `matchMedia('(max-width: 600px)')`: the box drives it.
    const phoneQuery = { matches: false, onchange: null as (() => void) | null }
    box.onchange = () => {
      phoneQuery.matches = box.checked
      phoneQuery.onchange?.()
    }
    const log_ = console.log
    console.log = (...parts: unknown[]) => { log_(...parts); line(`profile: ${parts.join(' · maxAlive ')}`) }
    return { appFile, warn, phoneQuery }
  },
})
