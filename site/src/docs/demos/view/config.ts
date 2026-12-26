import { defineDemo } from '../define'
import { createView, viewCss, viewHtml } from './lib/scene'

export default defineDemo({
  height: 420,
  html: (s) =>
    viewHtml(s.t(
      'The user’s settings say “pan”: a drag moves the view, the right button turns it, and nothing coasts after release. Double-click to come back.',
      'Les réglages de l’utilisateur disent « pan » : un glissement déplace la vue, le bouton droit la tourne, et rien ne continue après le relâchement. Double-cliquez pour revenir.',
    )),
  css: viewCss,
  ambient: (s) => {
    const canvas = s.root.querySelector('canvas')!
    const view = createView(canvas)
    // The application's own file: the user's settings, written in the example, win over it.
    const appConfig = { view: { drag: 'rotate', inertiaMs: 140 }, press: { tapPx: 6 } }
    return { canvas, camera: view.viewCamera, appConfig }
  },
})
