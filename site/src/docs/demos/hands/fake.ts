import { defineDemo } from '../define'
import { KIT_CSS, find } from '../handoff/lib/kit'

export default defineDemo({
  height: 300,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('This example runs by itself on drawn frames. Here is what it logs.', 'Cet exemple tourne seul sur des images dessinées. Voici ce qu’il journalise.')}</p>
      <p data-log></p>
    </div>`,
  css: `${KIT_CSS} [data-log] { margin: 0; overflow-wrap: anywhere; }`,
  ambient: (s) => {
    const line = find(s.root, '[data-log]')
    console.log = (...parts: unknown[]) => {
      line.textContent = `console.log: ${parts.map((p) => JSON.stringify(p)).join(' ')}`
    }
    return {}
  },
})
