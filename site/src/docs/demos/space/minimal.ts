import { defineDemo } from '../define'
import { shell, stageCss } from './lib/page'

export default defineDemo({
  height: 520,
  html: (s) => shell(s.t, s.t('Drag the window by its top strip; drag an edge or a corner to resize it.', 'Glissez la fenêtre par sa bande du haut ; glissez un bord ou un coin pour la redimensionner.')),
  // Without a frame of its own, the top 36 px of a window move it: a strip shows them.
  css: `
    ${stageCss}
    .stage [data-gos-kind="window"]::before { content: '⠿'; flex: none; height: 36px; line-height: 36px; text-align: center; background: var(--muted); cursor: grab; }
    .stage [data-gos-kind="window"] > textarea { flex: 1; min-height: 0; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    return { host }
  },
  mastok: {
    height: 632,
    html: '',
    css: '[data-gos-space-body] textarea { width: 100%; height: 100%; }',
    ambient: () => ({}),
  },
})
