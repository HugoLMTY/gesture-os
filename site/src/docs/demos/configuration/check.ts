import { defineDemo } from '../define'

// A config file with mistakes in it, so that there is something to report.
const APP = {
  press: { holdMs: -1, tapPx: 8, hold: 300 },
  marquee: { crossing: 'sideways' },
  panel: { snapPx: 12 },
  panels: { snapPx: 'wide' },
  grid: { colour: 'red' },
}

export default defineDemo({
  height: 640,
  html: (s) => `
    <p class="hint">${s.t('This gesture-os.config.json has mistakes. Below, the warnings the code printed.', 'Ce gesture-os.config.json contient des erreurs. En dessous, les avertissements que le code a affichés.')}</p>
    <pre class="file"></pre>
    <ul id="log"></ul>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 12px; }
    pre { margin: 0 0 8px; padding: 10px; overflow: auto; border: 1px solid var(--border); border-radius: 10px; font-size: 12px; }
    #log { margin: 0; padding-left: 18px; font: 12px/1.6 'IBM Plex Mono', ui-monospace, monospace; overflow-wrap: anywhere; }
  `,
  ambient: (s) => {
    s.root.querySelector('.file')!.textContent = JSON.stringify(APP, null, 2)
    const list = s.root.querySelector<HTMLElement>('#log')!
    const warn = console.warn.bind(console)
    console.warn = (...parts: unknown[]) => {
      list.appendChild(document.createElement('li')).textContent = parts.join(' ')
      warn(...parts)
    }
    const app = APP
    return { app }
  },
})
