import type { Handoff, Target } from 'gesture-os/handoff'
declare const handoff: Handoff
declare const list: HTMLElement
// ---8<---
function draw(targets: Target[]) {
  list.replaceChildren(...targets.map((t) => {
    const button = document.createElement('button')
    button.textContent = t.kind === 'bridge' ? `${t.name} (another account)` : t.name
    button.onclick = () => void handoff.send(t.id)
    return button
  }))
}
draw(handoff.targets())
handoff.on('targets', draw)                                    // a screen came, left or changed
handoff.on('received', (e) => console.info(`A ${e.kind} came from ${e.peer.name}`))
