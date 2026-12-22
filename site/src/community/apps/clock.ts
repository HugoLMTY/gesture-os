// House example: a clock. It shows the two things most applications need: size itself from its own box, and stop its
// timer while it is not on screen.
import type { AppDefinition } from 'gesture-os/apps'

/** What the host may pass in `createApps({ services })`. */
interface Services { locale?: string }

export const clock: AppDefinition<undefined, Services> = {
  id: 'clock',
  name: 'Clock',
  icon: 'clock',
  mount(el, ctx) {
    const root = document.createElement('div')
    root.style.cssText = 'height:100%;display:grid;place-content:center;justify-items:center;gap:8px;text-align:center;color:var(--foreground)'
    const time = root.appendChild(document.createElement('strong'))
    time.style.cssText = 'font-weight:650;line-height:1;letter-spacing:-0.03em;font-variant-numeric:tabular-nums;white-space:nowrap'
    const date = root.appendChild(document.createElement('span'))
    date.style.cssText = 'color:var(--muted-foreground);padding:0 16px'
    el.append(root)

    const draw = () => {
      const lang = ctx.services?.locale ?? 'en' // read each time: the host may change language
      const now = new Date()
      time.textContent = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(now)
      date.textContent = new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(now)
    }
    // The box of this application, never the window's.
    const size = (box = ctx.box()) => {
      time.style.fontSize = `${Math.max(24, Math.min(box.width / 7, box.height / 3))}px`
    }
    let timer: ReturnType<typeof setInterval> | undefined
    const stop = () => clearInterval(timer)
    const start = () => {
      stop()
      draw()
      timer = setInterval(draw, 1000)
    }
    size()
    start()

    return {
      pause: stop,
      resume: start,
      resize: size,
      unmount() {
        stop()
        root.remove()
      },
    }
  },
}
