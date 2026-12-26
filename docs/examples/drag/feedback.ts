declare function move(id: string, into: string): void
// ---8<---
// <ul id="library">…</ul> <p id="status" role="status"></p>
// CSS: [data-gos-drag] { background: conic-gradient(#8884 calc(var(--hold, 0) * 1turn), transparent 0) }
import { createDrag } from 'gesture-os/drag'

const status = document.querySelector<HTMLElement>('#status')!
const say = (text: string) => { status.textContent = text }

createDrag(document.querySelector<HTMLElement>('#library')!, {
  onHoldProgress: ({ source, progress, phase }) =>            // a finger waiting for its hold
    source.style.setProperty('--hold', String(phase === 'end' ? 0 : progress)),
  onStart: ({ source }) => say(`Carrying ${source.textContent}`),
  onOver: ({ target, accepted }) =>                           // only when something changes
    say(target ? `${accepted ? 'Into' : 'Not into'} ${target.dataset.id}` : 'Outside'),
  onDrop: ({ source, target }) => {
    move(source.dataset.id!, target.dataset.id!)
    say('Moved')
  },
  onCancel: ({ reason }) => say(`Nothing moved (${reason})`),
})
