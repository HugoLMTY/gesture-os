// An application for GestureOS: it counts the time you keep it on screen.
// It is small on purpose, and does everything an application is expected to do. Change what it draws, keep its manners.
import type { AppDefinition } from 'gesture-os/apps'

/** What is kept when the application is suspended. JSON values only. */
export interface State {
  seconds: number
}

// The colours are the host's CSS variables; the fallbacks are for a host that sets none.
const CSS = `
.my-app { height: 100%; display: grid; place-content: center; justify-items: center; gap: 12px; padding: 12px; color: var(--foreground, #111); font-family: system-ui, sans-serif; }
.my-app output { font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; }
.my-app small { color: var(--muted-foreground, #666); font-size: 14px; }
.my-app button { min-height: 44px; padding: 0 20px; border: 1px solid var(--border, #ccc); border-radius: 22px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
`

export const app: AppDefinition<State> = {
  id: 'my-app', // change it: lower case, digits and dashes, unique on the screens that install it
  name: 'On screen',
  icon: 'hourglass', // a Lucide name, https://lucide.dev
  mount(el, ctx) {
    // `ctx.state` is what `snapshot()` gave last time, or undefined for a fresh start.
    let seconds = ctx.state?.seconds ?? 0

    const style = document.createElement('style')
    style.textContent = CSS
    const root = document.createElement('div')
    root.className = 'my-app'
    const count = root.appendChild(document.createElement('output'))
    const caption = root.appendChild(document.createElement('small'))
    caption.textContent = 'on screen'
    const reset = root.appendChild(document.createElement('button'))
    reset.type = 'button'
    reset.textContent = 'Start again'
    el.append(style, root) // only ever inside `el`

    const draw = () => {
      count.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
    }
    // Size from your own box, never from the window: you may be a small window on a wall.
    const size = (box = ctx.box()) => {
      count.style.fontSize = `${Math.max(24, Math.min(box.width / 4, box.height / 3))}px`
    }
    const onReset = () => {
      seconds = 0
      draw()
    }
    reset.addEventListener('click', onReset)

    let timer: ReturnType<typeof setInterval> | undefined
    const stop = () => clearInterval(timer)
    const start = () => {
      stop()
      timer = setInterval(() => {
        seconds++
        draw()
      }, 1000)
    }
    size()
    draw()
    start() // the host calls `pause` right after if the application is not in front

    return {
      pause: stop,
      resume: start,
      resize: size,
      snapshot: () => ({ seconds }),
      // Leave nothing behind: timers, listeners, elements.
      unmount() {
        stop()
        reset.removeEventListener('click', onReset)
        root.remove()
        style.remove()
      },
    }
  },
}

export default app
