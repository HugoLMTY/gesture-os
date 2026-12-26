import { defineDemo } from '../define'

const cards = [
  { x: 20, y: 30, name: 'A' },
  { x: 170, y: 120, name: 'B' },
  { x: 40, y: 200, name: 'C' },
]

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="demo">
      <p class="hint">${s.t(
        'Drag the background to move the plan (the wheel moves it too); pinch, Ctrl + wheel or the button zooms. A card is dragged by itself.',
        'Glissez le fond pour déplacer le plan (la molette aussi) ; pincez, Ctrl + molette ou le bouton pour zoomer. Une carte se glisse toute seule.',
      )}</p>
      <button type="button">${s.t('Zoom in', 'Agrandir')}</button>
      <svg role="img" aria-label="${s.t('A plan with three cards', 'Un plan avec trois cartes')}">
        <g>${cards.map((c) => `<g data-card data-x="${c.x}" data-y="${c.y}" transform="translate(${c.x} ${c.y})"><rect width="120" height="64" rx="10"/><text x="60" y="38">${c.name}</text></g>`).join('')}</g>
      </svg>
    </div>`,
  css: `
    .demo { display: flex; flex-direction: column; gap: 10px; height: 100%; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    button { align-self: start; min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
    svg { flex: 1; min-height: 0; width: 100%; border: 1px solid var(--border); border-radius: 12px; cursor: grab; user-select: none; -webkit-user-select: none; }
    rect { fill: var(--card); stroke: var(--primary); stroke-width: 2; }
    text { fill: var(--foreground); text-anchor: middle; font-size: 18px; }
    [data-card] { cursor: move; }
  `,
  ambient: (s) => {
    const svg = s.root.querySelector('svg')!
    const plan = svg.querySelector('g')!
    const zoomIn = s.root.querySelector('button')!
    const cardUnder = (x: number, y: number) => {
      const box = svg.getBoundingClientRect()
      return !!document.elementFromPoint(box.left + x, box.top + y)?.closest('[data-card]')
    }
    // The cards are the page's: dragging one keeps to the zoom of the plan.
    for (const card of svg.querySelectorAll<SVGGElement>('[data-card]')) {
      card.addEventListener('pointerdown', (e) => {
        const k = Number(/scale\(([\d.]+)/.exec(plan.getAttribute('transform') ?? '')?.[1] ?? 1)
        const x = Number(card.dataset.x)
        const y = Number(card.dataset.y)
        card.setPointerCapture(e.pointerId)
        card.onpointermove = (m) => {
          card.dataset.x = String(x + (m.clientX - e.clientX) / k)
          card.dataset.y = String(y + (m.clientY - e.clientY) / k)
          card.setAttribute('transform', `translate(${card.dataset.x} ${card.dataset.y})`)
        }
        card.onpointerup = card.onpointercancel = () => (card.onpointermove = null)
      })
    }
    return { svg, plan, zoomIn, cardUnder }
  },
})
