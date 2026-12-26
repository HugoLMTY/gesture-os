import { attach, attachKeys, createCommands, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 300,
  html: (s) => `
    <div id="board"><p>${s.t('Drag to turn the square; Escape during the drag puts it back. The Home key (click here first) resets it.', 'Glissez pour tourner le carré ; Échap pendant le glisser le remet. La touche Début (cliquez d’abord ici) le réinitialise.')}</p><div class="square">0°</div></div>`,
  css: `
    #board { display: flex; flex-direction: column; gap: 16px; align-items: center; justify-content: center; height: 100%; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; cursor: grab; user-select: none; -webkit-user-select: none; }
    #board p { margin: 0; padding: 0 16px; color: var(--muted-foreground); font-size: 12px; text-align: center; }
    .square { display: grid; place-items: center; width: 110px; height: 110px; border: 3px solid var(--primary); border-radius: 12px; background: var(--card); }
  `,
  ambient: (s) => {
    const square = s.root.querySelector<HTMLElement>('.square')!
    const gestures = createGestures()
    attach(s.root.querySelector<HTMLElement>('#board')!, gestures)
    const os = createCommands({ gestures, bindings: { orbit: ['mouse:drag', 'touch:drag', 'key:Home'] } })
    attachKeys(window, os)
    let angle = 0
    let from = 0
    const turn = (to: number) => {
      angle = to
      square.style.rotate = `${angle}deg`
      square.textContent = `${Math.round(angle)}°`
    }
    const view = {
      camera() {
        from = angle
        return angle
      },
      orbit: (dx: number, _dy: number) => turn(from + dx),
      restore(camera: unknown) {
        turn(camera as number)
        s.say('restore()')
      },
      reset() {
        turn(0)
        s.say('reset()')
      },
    }
    return { os, view }
  },
})
