import { createPanels } from 'gesture-os/panels'
import { defineDemo, type DemoStage } from '../define'

const hint = (s: DemoStage) =>
  s.t('Pull the corner grip: never narrower than the content. “Wider” grows to the right, so move the panel left first.',
    'Tirez la poignée du coin : jamais plus étroite que son contenu. « Élargir » agrandit vers la droite : décalez d’abord la fenêtre à gauche.')

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="col">
      <p class="hint">${hint(s)}</p>
      <div><button type="button" class="btn" id="wider">${s.t('Wider', 'Élargir')}</button></div>
      <div class="area">
        <div id="inspector" class="panel">
          <div class="bar">${s.t('Inspector', 'Inspecteur')}</div>
          <div class="body">
            <p style="white-space: nowrap">${s.t('Material: brushed steel', 'Matière : acier brossé')}</p>
            <p>${s.t('This text wraps as the panel narrows, the line above does not.', 'Ce texte passe à la ligne quand la fenêtre rétrécit, la ligne du dessus non.')}</p>
          </div>
          <button type="button" class="grip" aria-label="${s.t('Resize', 'Redimensionner')}"></button>
        </div>
      </div>
    </div>`,
  css: `
    .panel { position: absolute; top: 0; left: 0; min-width: 0; }
    .panel:not([data-gos-ready]) { visibility: hidden }
    .panel:not([data-gos-visible]) { display: none }
    .panel[data-gos-collapsed] .body, .panel[data-gos-collapsed] .grip { display: none }
    .panel[data-gos-animate]:not([data-gos-dragging]):not([data-gos-resizing]) { transition: transform .24s }
    .panel { display: flex; flex-direction: column; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 8px 24px rgb(0 0 0 / .18); }
    .panel:not([data-gos-visible]) { display: none }
    .panel .bar { display: flex; flex: none; gap: 6px; align-items: center; justify-content: space-between; min-height: 44px; padding: 0 0 0 14px; border-radius: 11px 11px 0 0; background: var(--muted); font-weight: 600; cursor: grab; user-select: none; -webkit-user-select: none; touch-action: none; }
    .panel[data-gos-pinned] .bar { cursor: default }
    .panel .body { flex: 1; min-height: 0; padding: 4px 14px; overflow: auto; font-size: 13px; }
    .panel .grip { align-self: flex-end; flex: none; width: 44px; height: 32px; border: 0; background: none; color: var(--muted-foreground); cursor: nwse-resize; touch-action: none; }
    .panel .grip::after { content: '◢' }
    .area { position: relative; height: 100%; border: 1px dashed var(--border); border-radius: 12px; }
    .btn { min-height: 44px; min-width: 44px; padding: 0 14px; margin: 0 6px 8px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    .btn:disabled { opacity: .45; cursor: default }
    .btn[aria-pressed="true"] { background: var(--primary); color: var(--primary-foreground) }
    .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
    .col { display: flex; flex-direction: column; height: 100% }
    .col .area { flex: 1; min-height: 0; height: auto }
    .panel { max-width: calc(100% - 16px) }
  `,
  ambient: (s) => {
    const panels = createPanels()
    const root = s.root.querySelector<HTMLElement>('#inspector')!
    const bar = root.querySelector<HTMLElement>('.bar')!
    const grip = root.querySelector<HTMLButtonElement>('.grip')!
    const body = root.querySelector<HTMLElement>('.body')!
    const wider = s.root.querySelector<HTMLButtonElement>('#wider')!
    return { panels, root, bar, grip, body, wider }
  },
  mastok: {
    height: 512,
    css: `
      #demo > div > button, #demo > div > nav button, #demo > div > div > nav button { min-height: 44px; min-width: 44px; padding: 0 14px; margin: 0 6px 8px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
      #demo > div button:disabled { opacity: .45; cursor: default }
      #demo > div > p { margin: 0 0 8px; min-height: 20px; font-size: 13px }
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
    `,
    ambient: () => ({}),
  },
})
