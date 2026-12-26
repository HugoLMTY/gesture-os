import { createMemoryHub } from 'gesture-os/transport'
import { defineDemo } from '../define'
import { KIT_CSS } from '../handoff/lib/kit'

const NAMES = ['Tablet', 'Phone', 'Television']

export default defineDemo({
  height: 360,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('Three simulated screens; the example chose the first two. “Reset” sends again.', 'Trois écrans simulés ; l’exemple a choisi les deux premiers. « Réinitialiser » renvoie le message.')}</p>
      <div class="screens">${NAMES.map((name) => `<section class="kit-screen kit-other"><strong>${name}</strong><p data-screen="${name}">${s.t('Nothing received.', 'Rien reçu.')}</p></section>`).join('')}</div>
    </div>`,
  css: `${KIT_CSS} .screens { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; flex: 1; min-height: 0; } .screens p { font-size: 12px; }`,
  ambient: (s) => {
    const hub = createMemoryHub()
    const link = hub.join({ name: 'Desk' })
    const chosen = new Set<string>()
    for (const name of NAMES) {
      const screen = hub.join({ name, id: name })
      if (chosen.size < 2) chosen.add(screen.self.id)
      screen.on('app:notes', (msg) => {
        s.root.querySelector(`[data-screen="${name}"]`)!.textContent = `${msg.type} ${JSON.stringify(msg.body)}, to: ${JSON.stringify(msg.to)}`
      })
    }
    return { link, chosen }
  },
})
