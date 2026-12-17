import { createApps, createAppStage, appCommands, elementBox, resolveProfile } from '../../dist/apps/index.js'
import { createCommands } from '../../dist/index.js'

const $ = (id) => document.getElementById(id)
const stage = $('stage')
const runsEl = $('runs')
const status = $('status')

const os = createCommands()
const apps = createApps({ commands: os, box: elementBox, profile: resolveProfile('tablet') })

// A counter. It lives only while it is in front (`keepAlive: false`): going home keeps `{ n }` and the next open gives it back.
apps.register({
  id: 'counter',
  name: 'Counter',
  keepAlive: false,
  mount(el, ctx) {
    let n = ctx.state?.n ?? 0
    el.innerHTML = '<div class="count"></div><button type="button">+1</button>'
    const out = el.querySelector('.count')
    const draw = () => { out.textContent = String(n) }
    const onClick = () => { n++; draw() }
    el.querySelector('button').addEventListener('click', onClick)
    draw()
    return { snapshot: () => ({ n }), unmount: () => { el.textContent = '' } }
  },
})

// A clock on a canvas, sized by the box of its own element; it stops drawing while it is paused.
apps.register({
  id: 'clock',
  name: 'Clock',
  mount(el, ctx) {
    const canvas = document.createElement('canvas')
    el.append(canvas)
    const g = canvas.getContext('2d')
    let frame = 0
    const size = (b) => {
      const side = Math.max(40, Math.min(b.width, b.height) * 0.7)
      canvas.width = canvas.height = Math.round(side)
    }
    const draw = () => {
      const s = canvas.width
      const now = new Date()
      g.clearRect(0, 0, s, s)
      g.strokeStyle = '#e8ecf4'
      g.lineWidth = s / 60
      g.lineCap = 'round'
      g.beginPath(); g.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2); g.stroke()
      const hand = (turn, len) => {
        const a = turn * Math.PI * 2 - Math.PI / 2
        g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + Math.cos(a) * s * len, s / 2 + Math.sin(a) * s * len); g.stroke()
      }
      hand(((now.getHours() % 12) + now.getMinutes() / 60) / 12, 0.22)
      hand((now.getMinutes() + now.getSeconds() / 60) / 60, 0.34)
      hand(now.getSeconds() / 60, 0.4)
      frame = requestAnimationFrame(draw)
    }
    size(ctx.box())
    draw()
    return {
      pause: () => cancelAnimationFrame(frame),
      resume: () => { cancelAnimationFrame(frame); draw() },
      resize: size,
      unmount: () => { cancelAnimationFrame(frame); canvas.remove() },
    }
  },
})

// The stage gives each run its own element; the commands are on the bus, with no key bound.
createAppStage(stage, apps)
appCommands(apps, os, { choice: true })

const run = (name, args) => os.run(name, args)
$('open-counter').addEventListener('click', () => run('app.open', { id: 'counter' }))
$('open-clock').addEventListener('click', () => run('app.open', { id: 'clock' }))
$('home').addEventListener('click', () => run('app.home'))
$('close').addEventListener('click', () => run('app.close'))
$('kiosk').addEventListener('click', () => {
  const on = $('kiosk').getAttribute('aria-pressed') !== 'true'
  $('kiosk').setAttribute('aria-pressed', String(on))
  apps.setProfile(resolveProfile(on ? 'kiosk' : 'tablet', on ? { kiosk: 'counter' } : {}))
})

const show = () => {
  const runs = apps.runs()
  runsEl.textContent = runs.length ? runs.map((r) => `${r.run}: ${r.state}`).join('   ') : 'no run'
  status.textContent = `front: ${apps.front() ?? 'none'} · profile: ${apps.profile.id}${apps.profile.kiosk ? ` (base: ${apps.profile.kiosk})` : ''}`
  $('home-view').hidden = apps.front() !== null
}
apps.on('runs', show)
apps.on('front', show)
apps.on('profile', show)
apps.on('error', (e) => console.error('app error', e))
show()

// Reachable from the console and from the checks.
window.__apps = apps
window.__os = os
