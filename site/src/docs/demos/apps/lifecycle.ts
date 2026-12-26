import { createApps, createAppStage } from 'gesture-os/apps'
import { defineDemo } from '../define'

export default defineDemo({
  height: 420,
  html: (s) => `
    <p class="hint">${s.t('The calls of the example, in order: the hooks it went through. Reset plays them again.', 'Les appels de l’exemple, dans l’ordre : les hooks traversés. « Réinitialiser » les rejoue.')}</p>
    <div id="host"></div>
    <ol id="log"></ol>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    #host { position: relative; height: 40px; }
    #host [data-gos-state="paused"] { display: none; }
    #log { font: 12px/1.8 'IBM Plex Mono', monospace; padding-left: 24px; }
  `,
  ambient: (s) => {
    const apps = createApps()
    const log = s.root.querySelector<HTMLElement>('#log')!
    const line = (text: string) => (log.appendChild(document.createElement('li')).textContent = text)
    createAppStage(s.root.querySelector<HTMLElement>('#host')!, apps)
    apps.on('state', ({ previous, state }) => line(`state: ${previous} → ${state}`))
    const startTicking = (tick: () => void) => {
      line('startTicking()')
      tick()
      const timer = setInterval(tick, 500)
      return () => { clearInterval(timer); line('stop()') }
    }
    const drawThumbnail = (n: number) => {
      line(`drawThumbnail(${n})`)
      return 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>'
    }
    return { apps, startTicking, drawThumbnail }
  },
})
