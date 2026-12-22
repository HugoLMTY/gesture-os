// The smallest host: one registry, one element, one application.
import { createApps } from 'gesture-os/apps'
import app from '../src/index'

const screen = document.querySelector<HTMLElement>('#screen')!
const status = document.querySelector('#status')!

const apps = createApps({
  // The box of the application's element: what `ctx.box()` answers.
  box: (_run, el) => {
    const width = el?.offsetWidth ?? 0
    const height = el?.offsetHeight ?? 0
    return { width, height, landscape: width >= height }
  },
})
apps.register(app)
apps.on('state', ({ state }) => (status.textContent = state))
apps.on('error', ({ phase, error }) => console.error(phase, error))
new ResizeObserver(() => apps.resize()).observe(screen)

async function open() {
  screen.hidden = false
  const opened = apps.open(app.id)
  apps.attach(app.id, screen) // `mount` is called here the first time, and after a suspend
  await opened
}
function home() {
  apps.home() // `pause`
  screen.hidden = true
}

document.querySelector('#open')!.addEventListener('click', () => void open())
document.querySelector('#home')!.addEventListener('click', home)
document.querySelector('#suspend')!.addEventListener('click', () => {
  home()
  apps.suspend(app.id) // `snapshot`, then `unmount`
})
void open()
