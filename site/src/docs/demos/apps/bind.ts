import { createApps } from 'gesture-os/apps'
import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: (s) => `
    <p class="hint">${s.t('You draw the application yourself: it is bound, then dropped. These are the calls that happened.', 'Vous dessinez l’application vous-même : elle est liée, puis abandonnée. Voici les appels qui ont eu lieu.')}</p>
    <div id="scene"></div>
    <ol id="log"></ol>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    #scene { min-height: 64px; display: grid; place-items: center; border: 1px dashed var(--border); border-radius: 12px; }
    #log { font: 12px/1.8 'IBM Plex Mono', monospace; padding-left: 24px; overflow-wrap: anywhere; }
  `,
  ambient: (s) => {
    const apps = createApps()
    const sceneEl = s.root.querySelector<HTMLElement>('#scene')!
    const log = s.root.querySelector<HTMLElement>('#log')!
    const line = (text: string) => (log.appendChild(document.createElement('li')).textContent = text)
    apps.on('state', ({ previous, state }) => line(`state: ${previous} → ${state}`))
    const buildScene = (el: HTMLElement, state: unknown) => {
      line(`buildScene(el, ${JSON.stringify(state)})`)
      el.textContent = s.t('A scene of your own', 'Une scène à vous')
      return {
        pause: () => line('pause()'),
        resume: () => line('resume()'),
        camera: () => { line('camera()'); return { zoom: 1 } },
        dispose: () => { line('dispose()'); el.textContent = s.t('Scene dropped', 'Scène abandonnée') },
      }
    }
    return { apps, sceneEl, buildScene }
  },
})
