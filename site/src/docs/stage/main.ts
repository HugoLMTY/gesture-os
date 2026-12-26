/**
 * One live example alone on its page: `stage.html?live=<guide>/<name>&variant=gos|mastok&lang=en|fr&theme=light|dark`.
 * The harness puts the markup and the styles down and gives the names, then the example's own file runs.
 */
import '@fontsource-variable/sora'
import '@fontsource-variable/ibm-plex-sans'
import '@fontsource/ibm-plex-mono/400.css'
import '../../css/theme.css'
import './stage.css'
import { demos } from 'virtual:gos-demos'
import { examples } from 'virtual:gos-demo-examples'
import { LOG_ROW, reusedImplicitly, type Demo, type DemoStage, type ExampleModule, type MastokParts } from '../demos/define'

declare global {
  // Read by the examples, as examples-vite.ts rewrote them.
  var __gosDemo: { take: (example: string, names: string[]) => Record<string, unknown> }
}

const harnesses = import.meta.glob<{ default: Demo }>('../demos/*/*.ts')

const query = new URLSearchParams(location.search)
const id = query.get('live') ?? ''
const variant = query.get('variant') === 'mastok' ? 'mastok' : 'gos'
const lang = query.get('lang') === 'fr' ? 'fr' : 'en'
const t = (en: string, fr: string) => (lang === 'fr' ? fr : en)
document.documentElement.lang = lang

const root = document.querySelector<HTMLElement>('#demo')!
const line = document.querySelector<HTMLElement>('#say')!

// The row of the lines: there from the start when the demo is known to say something (or already did, `&log=1`).
line.style.height = `${LOG_ROW}px`
const declared = variant === 'mastok' ? demos[id]?.mastokLog : demos[id]?.log
line.hidden = !(declared || query.get('log') === '1')

let quiet: ReturnType<typeof setTimeout> | undefined
function say(text: string) {
  if (line.hidden) {
    line.hidden = false
    // The card makes the frame taller by the row, so the demo keeps its height.
    if (parent !== window) parent.postMessage({ gosLog: true }, location.origin)
  }
  line.textContent = text
  // The text goes away by itself, its row stays.
  clearTimeout(quiet)
  quiet = setTimeout(() => (line.textContent = ''), 4000)
}

/** In plain words, over the demo: a blank box tells nothing. */
function fail(error: unknown) {
  const box = document.querySelector('.stage-error') ?? document.body.appendChild(document.createElement('div'))
  box.className = 'stage-error'
  box.setAttribute('role', 'alert')
  const title = document.createElement('strong')
  title.textContent = t('This example stopped with an error.', 'Cet exemple s’est arrêté sur une erreur.')
  const detail = document.createElement('code')
  detail.textContent = error instanceof Error ? error.message : String(error)
  box.replaceChildren(title, detail)
}

addEventListener('error', (event) => {
  if (!event.message?.startsWith('ResizeObserver loop')) fail(event.error ?? event.message)
})
addEventListener('unhandledrejection', (event) => fail(event.reason))

// The page around the frame changes theme without reloading it.
addEventListener('message', (event) => {
  const theme = (event.data as { gosTheme?: string } | null)?.gosTheme
  if (event.origin !== location.origin || (theme !== 'light' && theme !== 'dark')) return
  document.body.classList.toggle('body--light', theme === 'light')
  document.body.classList.toggle('body--dark', theme === 'dark')
})

/**
 * What an example saves stays under its own prefix: it survives a reload of the frame, it never meets the site's own
 * keys, and the card's Reset clears it.
 */
function ownStorage(prefix: string) {
  let real: Storage
  try {
    real = window.localStorage
  } catch {
    return
  }
  const keys = () => Object.keys(real).filter((key) => key.startsWith(prefix))
  const own: Storage = {
    get length() {
      return keys().length
    },
    key: (index) => keys()[index]?.slice(prefix.length) ?? null,
    getItem: (key) => real.getItem(prefix + key),
    setItem: (key, value) => real.setItem(prefix + key, value),
    removeItem: (key) => real.removeItem(prefix + key),
    clear: () => keys().forEach((key) => real.removeItem(key)),
  }
  Object.defineProperty(window, 'localStorage', { configurable: true, value: own })
}

function logToStage() {
  const log = console.log.bind(console)
  console.log = (...parts: unknown[]) => {
    log(...parts)
    say(parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' '))
  }
}

async function run() {
  const harness = harnesses[`../demos/${id}.ts`]
  const load = examples[id]?.[variant]
  if (!harness || !load) throw new Error(t(`There is no live example “${id}” (${variant}).`, `Il n’y a pas d’exemple en direct « ${id} » (${variant}).`))
  ownStorage(`gos-demo:${id}:${variant}:`)
  logToStage()

  const demo = (await harness()).default
  if (import.meta.env.DEV && variant === 'mastok') {
    const reused = reusedImplicitly(demo)
    if (reused.length)
      console.warn(`Demo ${id}: the Mastok variant reuses the GestureOS variant's ${reused.join(' and ')}. Write \`inherit: true\` in its \`mastok\` part if that is meant.`)
  }
  const stage: DemoStage = { root, variant, lang, t, say }
  const mastok: MastokParts = (variant === 'mastok' && demo.mastok) || {}
  const parts = variant === 'mastok' ? mastok : demo

  const style = document.head.appendChild(document.createElement('style'))
  style.textContent = [demo.css, variant === 'mastok' ? mastok.css : ''].filter(Boolean).join('\n')
  const html = parts.html ?? ''
  root.innerHTML = typeof html === 'function' ? html(stage) : html

  const ambient = (parts.ambient ?? demo.ambient)?.(stage) ?? {}
  globalThis.__gosDemo = {
    take(example, names) {
      const missing = names.filter((name) => !(name in ambient))
      if (missing.length) throw new Error(`docs/examples/${example}: the harness does not supply ${missing.join(', ')}`)
      return ambient
    },
  }

  const module = (await load()) as ExampleModule
  if (variant === 'mastok') {
    const [{ createApp, h }, { createMastok }] = await Promise.all([import('vue'), import('mastok')])
    const app = createApp({ render: () => h(module.default!, mastok.props ?? {}) })
    app.use(createMastok({ locale: lang }))
    app.config.errorHandler = (error) => {
      console.error(error)
      fail(error)
    }
    mastok.app?.(app, stage)
    let mount = root.querySelector<HTMLElement>('[data-demo-mount]')
    if (!mount) {
      mount = root.appendChild(document.createElement('div'))
      mount.dataset.demoMount = ''
    }
    app.mount(mount)
  }
  ;(parts.ready ?? demo.ready)?.(stage, module)
  document.body.dataset.ready = ''
}

run().catch((error) => {
  console.error(error)
  fail(error)
})
