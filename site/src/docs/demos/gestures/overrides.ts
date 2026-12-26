import { attach, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: (s) => `
    <p class="hint">${s.t('Try each: a quick click, then a long press released. The slider never becomes a long press and always taps, however long you press; the red button needs 1.2 s, the plain one 0.3 s. Released in between, a press does nothing.', 'Essayez sur chacun un clic bref, puis un appui long relâché. La réglette ne devient jamais un appui long et donne toujours un clic, même après un appui long ; le bouton rouge demande 1,2 s, le bouton simple 0,3 s. Relâché entre les deux, un appui ne fait rien.')}</p>
    <div id="board">
      <div class="slider">${s.t('Slider', 'Réglette')}</div>
      <div class="danger">${s.t('Delete', 'Supprimer')}</div>
      <div class="plain">${s.t('Plain', 'Simple')}</div>
    </div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    #board { flex: 1; display: grid; gap: 12px; align-content: center; justify-items: center; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    #board > div { display: grid; place-items: center; width: min(240px, 90%); height: 48px; border: 2px solid var(--border); border-radius: 12px; background: var(--card); cursor: pointer; }
    #board > .danger { border-color: var(--destructive); }
  `,
  ambient: (s) => {
    const gestures = createGestures()
    attach(s.root.querySelector<HTMLElement>('#board')!, gestures)
    const tell = (e: { type: string; target?: unknown }) => {
      const name = (e.target as Element).textContent!.trim()
      s.say(`${e.type}: ${name}`)
      return true
    }
    gestures.on('tap', tell)
    gestures.on('hold', tell)
    gestures.on('drag', (e) => tell(e))
    return { gestures }
  },
})
