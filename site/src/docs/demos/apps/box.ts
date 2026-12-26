import { createApps, createAppStage, elementBox, type Apps } from 'gesture-os/apps'
import { defineDemo } from '../define'

let registry: Apps

export default defineDemo({
  height: 360,
  html: (s) => `
    <button type="button" id="shape">${s.t('Change the shape of the box', 'Changer la forme du cadre')}</button>
    <div id="host"></div>`,
  css: `
    button { min-height: 44px; margin-bottom: 8px; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #host { position: relative; width: 100%; height: 120px; border: 1px solid var(--border); border-radius: 12px; transition: width .2s, height .2s; }
    #host.tall { width: 120px; height: 240px; }
    #host [data-gos-app] { position: absolute; inset: 0; display: grid; place-items: center; font-size: 28px; }
  `,
  ambient: (s) => {
    registry = createApps({ box: elementBox })
    s.root.querySelector<HTMLButtonElement>('#shape')!.onclick = () => s.root.querySelector('#host')!.classList.toggle('tall')
    return { apps: registry }
  },
  // The example registers; the demo opens it in a stage.
  ready: (stage) => {
    createAppStage(stage.root.querySelector<HTMLElement>('#host')!, registry)
    void registry.open('map')
  },
})
