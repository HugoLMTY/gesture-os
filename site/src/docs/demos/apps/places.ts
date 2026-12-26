import type { AppDefinition, AppEmbed, AppPlacer } from 'gesture-os/apps'
import { createApps } from 'gesture-os/apps'
import { defineDemo } from '../define'

// What stands for the host until the example's application is registered (it is what the module exports).
let placer: AppPlacer | null = null
let real: AppEmbed | null = null

export default defineDemo({
  height: 320,
  html: (s) => `
    <p class="hint">${s.t('Drag the zone “player controls” out of the application and release it: the host takes it into its dock.', 'Tirez la zone « commandes » hors de l’application et relâchez : l’hôte la prend dans sa barre.')}</p>
    <div id="window"></div>
    <div id="dock"></div>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    #window { position: relative; height: 120px; border: 1px solid var(--border); border-radius: 12px; }
    #window [data-gos-app] { position: absolute; inset: 0; display: grid; place-items: center; }
    #window nav, #dock { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 60px; padding: 8px; border: 1px dashed var(--border); border-radius: 12px; }
    #window nav { min-width: 70%; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
    #dock { margin-top: 12px; }
  `,
  ambient: (s) => {
    const dockEl = s.root.querySelector<HTMLElement>('#dock')!
    let drawn: HTMLElement | null = null
    const drawDock = (el: HTMLElement) => {
      if (drawn && drawn !== el) drawn.replaceChildren(s.t('(moved to the host’s dock)', '(passée dans la barre de l’hôte)'))
      drawn = el
      el.replaceChildren(`${s.t('Player controls', 'Commandes')}  ⏮  ⏯  ⏭`)
    }
    const embed = {
      setPlacer(p: AppPlacer | null) {
        placer = p && {
          ...p,
          // A host that listens to pointers: the release of the pointer drops the zone.
          grab: (zone, o) => {
            const grab = p.grab(zone, o)
            addEventListener('pointerup', () => grab?.drop(), { once: true })
            return grab
          },
        }
      },
      place(zone: string, el: HTMLElement | null) { real?.place(zone, el) },
    } as AppEmbed
    return { embed, dockEl, drawDock }
  },
  ready: (stage, module) => {
    const apps = createApps()
    apps.register(module.player as AppDefinition)
    real = apps.embed('player', 'window')
    real.setPlacer(placer)
    const host = stage.root.querySelector<HTMLElement>('#window')!.appendChild(document.createElement('div'))
    host.setAttribute('data-gos-app', real.run)
    real.attach(host)
    real.setActive(true)
  },
})
