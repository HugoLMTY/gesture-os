// House example: slow drifting dots on a canvas. It shows how a moving application behaves: sized by `ctx.box()`, the
// host's colours read from CSS variables, stopped by `pause`, one still frame under reduced motion.
import type { AppDefinition } from 'gesture-os/apps'

/** `paused`: the host's own pause button. */
interface Services { paused?: boolean }

export const drift: AppDefinition<undefined, Services> = {
  id: 'drift',
  name: 'Drift',
  icon: 'sparkles',
  mount(el, ctx) {
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'display:block;width:100%;height:100%'
    canvas.setAttribute('aria-hidden', 'true')
    el.append(canvas)
    const paint = canvas.getContext('2d')!
    // Places are in 0..1 of the box, so a resize keeps them.
    const dots = Array.from({ length: 46 }, () => ({
      x: Math.random(), y: Math.random(), dx: (Math.random() - 0.5) * 18, dy: (Math.random() - 0.5) * 18, r: 1.5 + Math.random() * 2.5,
    }))
    let { width, height } = ctx.box()

    function draw() {
      const style = getComputedStyle(el)
      const line = style.getPropertyValue('--foreground')
      const dot = style.getPropertyValue('--chart-4') || line
      paint.clearRect(0, 0, width, height)
      paint.lineWidth = 1
      dots.forEach((a, i) => {
        for (const b of dots.slice(i + 1)) {
          const far = Math.hypot((a.x - b.x) * width, (a.y - b.y) * height) / 110
          if (far >= 1) continue
          paint.globalAlpha = (1 - far) * 0.3
          paint.strokeStyle = line
          paint.beginPath()
          paint.moveTo(a.x * width, a.y * height)
          paint.lineTo(b.x * width, b.y * height)
          paint.stroke()
        }
        paint.globalAlpha = 1
        paint.fillStyle = dot
        paint.beginPath()
        paint.arc(a.x * width, a.y * height, a.r, 0, Math.PI * 2)
        paint.fill()
      })
    }
    function size(box = ctx.box()) {
      ;({ width, height } = box)
      const ratio = window.devicePixelRatio || 1
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      paint.setTransform(ratio, 0, 0, ratio, 0, 0)
      draw()
    }

    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let running = true // false between pause and resume
    let seen = true // false while scrolled out of view
    let frame = 0
    let last = 0
    function step(now: number) {
      const seconds = Math.min(0.05, (now - last) / 1000 || 0)
      last = now
      if (!ctx.services?.paused) {
        for (const d of dots) {
          d.x = (d.x + (d.dx * seconds) / (width || 1) + 1) % 1
          d.y = (d.y + (d.dy * seconds) / (height || 1) + 1) % 1
        }
      }
      draw()
      frame = requestAnimationFrame(step)
    }
    function update() {
      cancelAnimationFrame(frame)
      last = 0
      if (running && seen && !reduced.matches) frame = requestAnimationFrame(step)
      else draw()
    }
    reduced.addEventListener('change', update)
    const view = new IntersectionObserver((entries) => {
      seen = entries.at(-1)!.isIntersecting
      update()
    })
    view.observe(canvas)
    // A still picture must follow a change of theme.
    const theme = new MutationObserver(draw)
    for (const node of [document.documentElement, document.body]) theme.observe(node, { attributes: true })
    size()
    update()

    return {
      pause() {
        running = false
        update()
      },
      resume() {
        running = true
        update()
      },
      resize: size,
      unmount() {
        cancelAnimationFrame(frame)
        reduced.removeEventListener('change', update)
        view.disconnect()
        theme.disconnect()
        canvas.remove()
      },
    }
  },
}
