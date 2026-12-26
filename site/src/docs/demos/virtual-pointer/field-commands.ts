import { createPointerField } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 280,
  html: (s) => `
    <p class="hint">${s.t('The actor “you” has a command layer of its own. Press the seat, wait a moment without moving, then release: a hold claims it.', 'L’acteur « you » a sa propre couche de commandes. Appuyez sur la place, attendez un instant sans bouger, puis relâchez : un appui long la prend.')}</p>
    <div class="seat">${s.t('Front seat: free', 'Place de devant : libre')}</div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    .seat { flex: 1; display: grid; place-items: center; border: 2px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; cursor: pointer; }
    .seat[data-claimed] { border-style: solid; border-color: var(--primary); }
  `,
  ambient: (s) => {
    const field = createPointerField<string>({ targetAt: () => 'front' })
    const seat = s.root.querySelector<HTMLElement>('.seat')!
    seat.addEventListener('pointerdown', (e) => {
      field.move('you', e.clientX, e.clientY)
      field.down('you')
    })
    seat.addEventListener('pointermove', (e) => field.move('you', e.clientX, e.clientY))
    seat.addEventListener('pointerup', () => field.up('you'))
    seat.addEventListener('pointercancel', () => field.cancel('you'))
    seat.addEventListener('contextmenu', (e) => e.preventDefault())
    const claim = (name: string, actor: string) => {
      seat.toggleAttribute('data-claimed', true)
      seat.textContent = s.t(`Front seat: taken by ${actor}`, `Place de devant : prise par ${actor}`)
      s.say(`claim(${name}, ${actor})`)
    }
    return { field, claim }
  },
  ready: (_stage, module) => {
    ;(module.watch as (actor: string) => void)('you')
  },
})
