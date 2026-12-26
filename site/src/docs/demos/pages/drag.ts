import { defineDemo } from '../define'

export default defineDemo({
  height: 360,
  html: (s) => `
    <div id="viewport">
      <div id="track">
        <section><h2 data-pages-grab>A</h2><p>${s.t('Drag the title up or down, or turn the wheel.', 'Faites glisser le titre vers le haut ou le bas, ou tournez la molette.')}</p><div class="map">${s.t('A map keeps its own drags', 'Une carte garde ses propres gestes')}</div></section>
        <section><h2 data-pages-grab>B</h2></section>
        <section><h2 data-pages-grab>C</h2></section>
      </div>
    </div>`,
  css: `
    #viewport { height: 100%; overflow: hidden; border: 1px solid var(--border); border-radius: 12px; user-select: none; -webkit-user-select: none; }
    #track { height: 300%; }
    section { height: calc(100% / 3); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 16px; text-align: center; }
    [data-pages-grab] { margin: 0; padding: 8px 32px; min-height: 44px; border: 1px solid var(--border); border-radius: 999px; cursor: grab; touch-action: none; }
    .map { padding: 16px; border: 1px dashed var(--border); border-radius: 12px; color: var(--muted-foreground); font-size: 13px; }
  `,
  ambient: (s) => {
    const viewport = s.root.querySelector<HTMLElement>('#viewport')!
    const track = s.root.querySelector<HTMLElement>('#track')!
    return { viewport, track }
  },
  mastok: { ambient: () => ({}), height: 432, html: '', css: '#demo h2 { text-align: center; user-select: none; -webkit-user-select: none; cursor: grab; } .map { text-align: center; padding: 16px; }' },
})
