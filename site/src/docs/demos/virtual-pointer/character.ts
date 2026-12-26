import { createGestures, createVirtualPointer } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 440,
  html: (s) => `
    <p class="hint">${s.t('Walk the character with the mouse or a finger. The action key is the button below, or Space: a short press interacts, a long one opens a wheel. Escape cancels.', 'Promenez le personnage à la souris ou au doigt. La touche d’action est le bouton ci-dessous, ou Espace : un appui court agit, un long ouvre une roue. Échap annule.')}</p>
    <div id="field">
      <div class="object" data-object="chest" style="left: 14%; top: 22%">${s.t('Chest', 'Coffre')}</div>
      <div class="object" data-object="lever" style="left: 62%; top: 55%">${s.t('Lever', 'Levier')}</div>
      <div class="player"></div>
      <div class="bar" hidden><i></i></div>
      <div class="wheel" hidden></div>
    </div>
    <button type="button" class="action">${s.t('Action (hold)', 'Action (maintenir)')}</button>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    #field { position: relative; flex: 1; min-height: 0; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; }
    .object { position: absolute; display: grid; place-items: center; width: 80px; height: 64px; border: 2px solid var(--border); border-radius: 12px; background: var(--card); }
    .object[data-near] { border-color: var(--primary); }
    .player { position: absolute; left: 50%; top: 40%; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%; background: var(--primary); pointer-events: none; }
    .bar { position: fixed; width: 64px; height: 8px; margin: -28px 0 0 -32px; overflow: hidden; border-radius: 4px; background: var(--border); pointer-events: none; }
    .bar i { display: block; height: 100%; background: var(--primary); }
    .wheel { position: absolute; left: 50%; bottom: 12px; translate: -50% 0; padding: 12px 20px; border: 1px solid var(--primary); border-radius: 999px; background: var(--card); white-space: nowrap; }
    .bar[hidden], .wheel[hidden] { display: none; }
    .action { min-height: 48px; border: 2px solid var(--border); border-radius: 12px; background: var(--card); color: var(--foreground); cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  `,
  ambient: (s) => {
    const field = s.root.querySelector<HTMLElement>('#field')!
    const avatar = field.querySelector<HTMLElement>('.player')!
    const bar = field.querySelector<HTMLElement>('.bar')!
    const wheel = field.querySelector<HTMLElement>('.wheel')!
    const action = s.root.querySelector<HTMLElement>('.action')!

    const objectAt = (x: number, y: number) =>
      [...field.querySelectorAll<HTMLElement>('.object')].find((el) => {
        const box = el.getBoundingClientRect()
        return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
      }) ?? null
    const gestures = createGestures()
    const pointer = createVirtualPointer(gestures, { targetAt: objectAt })

    const player = {
      get screenX() { const box = avatar.getBoundingClientRect(); return box.left + box.width / 2 },
      get screenY() { const box = avatar.getBoundingClientRect(); return box.top + box.height / 2 },
    }
    const walk = (e: PointerEvent) => {
      const box = field.getBoundingClientRect()
      avatar.style.left = `${e.clientX - box.left - field.clientLeft}px`
      avatar.style.top = `${e.clientY - box.top - field.clientTop}px`
      const near = objectAt(player.screenX, player.screenY)
      for (const el of field.querySelectorAll('.object')) el.toggleAttribute('data-near', el === near)
    }
    field.addEventListener('pointermove', walk)
    field.addEventListener('pointerdown', walk)

    const keys = { action: false, escape: false }
    action.addEventListener('pointerdown', () => {
      wheel.hidden = true
      keys.action = true
    })
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, () => (keys.action = false))
    addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) wheel.hidden = true
        keys.action = true
      } else if (e.key === 'Escape') keys.escape = true
    })
    addEventListener('keyup', (e) => {
      if (e.code === 'Space') keys.action = false
      if (e.key === 'Escape') keys.escape = false
    })

    const interact = (target: unknown) => s.say(`interact(${(target as HTMLElement).dataset.object})`)
    const openWheel = (target: unknown) => {
      wheel.textContent = `${(target as HTMLElement).textContent}: ${s.t('open · look · take', 'ouvrir · regarder · prendre')}`
      wheel.hidden = false
      s.say(`openWheel(${(target as HTMLElement).dataset.object})`)
    }
    const showBar = (x: number, y: number, progress: number) => {
      bar.hidden = false
      bar.style.left = `${x}px`
      bar.style.top = `${y}px`
      bar.querySelector<HTMLElement>('i')!.style.width = `${progress * 100}%`
    }
    const hideBar = () => (bar.hidden = true)
    return { gestures, pointer, player, keys, interact, openWheel, showBar, hideBar }
  },
})
