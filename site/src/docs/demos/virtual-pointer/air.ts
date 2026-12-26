import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: (s) => `
    <button type="button" class="play">Play</button>
    <div id="ring"></div>
    <p class="hint">${s.t('The code plays the hand: it moves to the button, pinches and releases, then leaves. The button gets the events a real press would send. Reset runs it again.', 'Le code joue la main : elle va sur le bouton, pince et relâche, puis s’en va. Le bouton reçoit les événements d’un vrai appui. Réinitialiser le relance.')}</p>
    <ol id="log"></ol>`,
  css: `
    .play { position: fixed; left: 90px; top: 58px; width: 120px; height: 44px; border: 2px solid var(--border); border-radius: 12px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #ring { position: fixed; left: 150px; top: 80px; z-index: 1; width: 56px; height: 56px; translate: -50% -50%; border: 2px dashed var(--primary); border-radius: 50%; pointer-events: none; }
    #ring.ready { border-style: solid; }
    .hint { position: absolute; left: 16px; right: 16px; top: 120px; margin: 0; color: var(--muted-foreground); font-size: 12px; }
    #log { position: absolute; left: 16px; top: 190px; margin: 0; padding-left: 20px; font: 12px/1.6 'IBM Plex Mono', ui-monospace, monospace; }
  `,
  ambient: (s) => {
    const ring = s.root.querySelector<HTMLElement>('#ring')!
    const log = s.root.querySelector<HTMLElement>('#log')!
    const play = s.root.querySelector<HTMLElement>('.play')!
    const line = (text: string) => Object.assign(document.createElement('li'), { textContent: text })
    const note = (text: string) => void log.appendChild(line(text))
    // What the ring was told to say, kept: the example's hand leaves at once and empties it.
    new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) if (node.textContent) log.prepend(line(`ring: ${node.textContent}`))
    }).observe(ring, { childList: true })
    for (const type of ['pointerdown', 'pointerup', 'click'] as const) play.addEventListener(type, () => note(type))
    // Client pixels: the middle of the button.
    const x = 150
    const y = 80
    return { ring, x, y }
  },
})
