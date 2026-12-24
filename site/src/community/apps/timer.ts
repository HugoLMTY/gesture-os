// House example: a countdown. It shows how to keep state: `snapshot()` says what to keep when the application is
// suspended, and it comes back in `ctx.state`. While the application is not on screen, the countdown waits.
import type { AppDefinition } from 'gesture-os/apps'

interface State { total: number; left: number; running: boolean }
interface Services { locale?: string }

const MINUTES = [1, 3, 5]
const WORDS = {
  en: { start: 'Start', pause: 'Pause', reset: 'Reset', done: 'Time is up' },
  fr: { start: 'Démarrer', pause: 'Pause', reset: 'Remettre à zéro', done: 'C’est fini' },
}
const CSS = `
.x-timer { height: 100%; display: grid; place-content: center; justify-items: center; gap: min(14px, 4cqh); padding: 8px; color: var(--foreground); }
.x-timer strong { font-size: min(64px, 24cqh); font-weight: 650; line-height: 1; font-variant-numeric: tabular-nums; }
.x-timer div { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.x-timer button { min-width: 64px; min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 22px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.x-timer button[aria-pressed='true'], .x-timer button[data-main] { background: var(--primary); border-color: var(--primary); color: var(--primary-foreground); }
`

export const timer: AppDefinition<State, Services> = {
  id: 'timer',
  name: 'Timer',
  icon: 'timer',
  mount(el, ctx) {
    let { total, left, running } = ctx.state ?? { total: 180_000, left: 180_000, running: false }
    let end = 0 // when the countdown reaches zero, while it runs
    let shown = true // false while paused: `left` is then what counts
    let ticking: ReturnType<typeof setInterval> | undefined

    const root = document.createElement('div')
    root.className = 'x-timer'
    root.innerHTML = `<style>${CSS}</style><div></div><strong role="timer"></strong><div><button type="button" data-main></button><button type="button"></button></div>`
    const [presets, actions] = root.querySelectorAll('div') as unknown as [HTMLElement, HTMLElement]
    const clock = root.querySelector('strong')!
    const [main, reset] = actions.querySelectorAll('button') as unknown as [HTMLButtonElement, HTMLButtonElement]
    const choices = MINUTES.map((minutes) => {
      const button = presets.appendChild(document.createElement('button'))
      button.type = 'button'
      button.textContent = `${minutes} min`
      button.onclick = () => {
        total = left = minutes * 60_000
        running = false
        draw()
      }
      return button
    })
    el.append(root)

    const remaining = () => (running && shown ? Math.max(0, end - Date.now()) : left)
    function draw() {
      const words = ctx.services?.locale === 'fr' ? WORDS.fr : WORDS.en
      const ms = remaining()
      if (running && ms === 0) [running, left] = [false, 0]
      const seconds = Math.ceil(ms / 1000)
      const text = ms ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : words.done
      if (clock.textContent !== text) clock.textContent = text
      clock.style.fontSize = ms ? '' : '32px'
      main.textContent = running ? words.pause : words.start
      reset.textContent = words.reset
      choices.forEach((button, i) => button.setAttribute('aria-pressed', String(total === MINUTES[i]! * 60_000)))
    }
    main.onclick = () => {
      left = remaining()
      running = !running
      if (running && left === 0) left = total
      end = Date.now() + left
      draw()
    }
    reset.onclick = () => {
      left = total
      running = false
      draw()
    }

    const stop = () => clearInterval(ticking)
    const start = () => {
      stop()
      shown = true
      end = Date.now() + left
      draw()
      ticking = setInterval(draw, 200)
    }
    start()

    return {
      // Off screen: stop, and keep what was left.
      pause() {
        left = remaining()
        shown = false
        stop()
      },
      resume: start,
      snapshot: () => ({ total, left, running }),
      unmount() {
        stop()
        root.remove()
      },
    }
  },
}
