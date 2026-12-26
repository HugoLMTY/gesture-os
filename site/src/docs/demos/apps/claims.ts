import { createCommands, attachKeys } from 'gesture-os'
import { createApps, createAppStage, type Apps } from 'gesture-os/apps'
import { defineDemo } from '../define'

let registry: Apps

export default defineDemo({
  height: 320,
  html: (s) => `
    <p class="help">${s.t('Press Space with the player in front, then at home: the same key, two answers. Click in this frame first.', 'Appuyez sur Espace avec le lecteur devant, puis à l’accueil : la même touche, deux réponses. Cliquez d’abord dans ce cadre.')}</p>
    <button type="button" id="open">${s.t('Open the player', 'Ouvrir le lecteur')}</button>
    <button type="button" id="home">${s.t('Home', 'Accueil')}</button>
    <div id="host"></div>
    <p id="hint" role="status"></p>`,
  css: `
    .help { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    button { min-height: 44px; margin-right: 8px; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #host { position: relative; height: 90px; margin-top: 8px; border: 1px solid var(--border); border-radius: 12px; }
    #host [data-gos-app] { position: absolute; inset: 0; display: grid; place-items: center; font-size: 32px; }
    #host [data-gos-app]:empty::after { content: '⏸'; }
    #host [data-gos-state="paused"] { display: none; }
    #hint { min-height: 22px; }
  `,
  ambient: (s) => {
    const os = createCommands({ bindings: { 'media.toggle': ['key:Space'], 'search.open': ['key:Space'] } })
    // The page's own shortcut is the example's: the demo only says when it took the key.
    const command = os.command
    os.command = (name, handler, opts) => {
      if (name !== 'search.open' || typeof handler !== 'function') return command(name, handler, opts)
      return command(name, (e) => {
        const taken = handler(e)
        if (taken !== false) s.say(s.t('The page’s search took Space', 'La recherche de la page a pris Espace'))
        return taken
      }, opts)
    }
    registry = createApps({ commands: os })
    attachKeys(window, os)
    const hint = s.root.querySelector<HTMLElement>('#hint')!
    return { apps: registry, os, hint }
  },
  ready: (stage) => {
    createAppStage(stage.root.querySelector<HTMLElement>('#host')!, registry)
    const button = (id: string, press: () => void) => {
      const el = stage.root.querySelector<HTMLButtonElement>(id)!
      // The focus is given back to the page, or Space would press the button again.
      el.onclick = () => { press(); el.blur() }
    }
    button('#open', () => void registry.open('player'))
    button('#home', () => registry.home())
  },
})
