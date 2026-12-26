import { defineDemo } from '../define'
import { moveHint, shell, stageCss } from './lib/page'

export default defineDemo({
  height: 600,
  html: (s) =>
    shell(s.t, `${moveHint(s.t)} ${s.t('“New note” opens a window; what you write is kept after a reload, and Reset clears it.', '« New note » ouvre une fenêtre ; ce que vous écrivez est gardé au rechargement, et Réinitialiser l’efface.')}`),
  css: stageCss,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    return { host, toast: s.say }
  },
  mastok: {
    height: 632,
    html: '',
    ambient: () => ({}),
    // The component is 100dvh tall: here it takes the frame's padding into account.
    css: '#demo > div, #demo > div > div { height: 100% !important; } [data-gos-space-body] textarea { width: 100%; height: 100%; }',
  },
})
