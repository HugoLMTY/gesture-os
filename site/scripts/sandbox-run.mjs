// Builds projects of the sandbox and opens them in a real browser: any console or page error fails, and each brick that
// has a probe below is used as a person would. Not in CI: it needs Playwright and its Chromium, which the site does not
// depend on (`npm i -g playwright`, or set NODE_PATH to where it is).
//
//   node scripts/sandbox-run.mjs [--tabs 2] [--out .sandbox-run] ['presence~mastok~relay' …]
//
// A selection is written as in the address of the page. With none: everything together, with and without Mastok.
// With `~relay` the project's server.mjs is started too (port 8787), and `--tabs` is 2.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { build, preview } from 'vite'
import { parseSelection } from '../src/docs/sandbox/compose.ts'
import { bricks, outFolder, slug, writeProject } from './sandbox-lib.mjs'

const require = createRequire(import.meta.url)
let chromium
try {
  ;({ chromium } = require('playwright'))
} catch {
  // A global install is not on the module path by itself.
  const { execSync } = await import('node:child_process')
  ;({ chromium } = require(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright')))
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { tabs: { type: 'string', default: '1' }, out: { type: 'string', default: '.sandbox-run' } },
})
const all = bricks.filter((b) => !b.hidden).map((b) => b.id)
const selections = positionals.length
  ? positionals.map(parseSelection)
  : ['core', 'mastok'].map((flavour) => ({ bricks: all, flavour, link: 'tabs' }))

function check(truth, what) {
  if (!truth) throw new Error(what)
  console.log(`  ok  ${what}`)
}

const probes = {
  async gestures([page]) {
    const note = page.locator('#gestures .zone-note')
    const box = page.locator('#gestures .gestures-box').first()
    await box.scrollIntoViewIfNeeded()
    const at = async () => {
      const b = await box.boundingBox()
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    }
    const start = await at()
    await page.mouse.click(start.x, start.y)
    check((await note.textContent()) === 'Selected One.', 'gestures: a tap selects')

    await page.mouse.down()
    await page.waitForTimeout(900)
    await page.mouse.up()
    check(await page.locator('#gestures .gestures-menu').isVisible(), 'gestures: a long press opens the menu')

    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.waitForTimeout(900)
    await page.mouse.move(start.x + 60, start.y + 40, { steps: 8 })
    await page.mouse.up()
    const moved = await at()
    check(Math.round(moved.x - start.x) === 60 && Math.round(moved.y - start.y) === 40, 'gestures: hold then drag moves the box')

    await page.mouse.down()
    await page.waitForTimeout(900)
    await page.mouse.move(moved.x + 50, moved.y + 50, { steps: 8 })
    await page.keyboard.press('Escape')
    await page.mouse.up()
    const back = await at()
    check(Math.round(back.x - moved.x) === 0 && Math.round(back.y - moved.y) === 0, 'gestures: Escape puts the box back')
  },

  async presence(pages) {
    if (pages.length < 2) return
    const [first, second] = pages
    const name = await second.evaluate(() => sessionStorage.getItem('screen-name'))
    const board = second.locator('#presence .presence-board')
    await board.scrollIntoViewIfNeeded()
    const b = await board.boundingBox()
    await second.mouse.move(b.x + 40, b.y + 40)
    await second.mouse.move(b.x + 120, b.y + 80, { steps: 10 })
    const cursor = first.locator('#presence :is(.presence-cursor, .mp-cursor)', { hasText: name })
    await cursor.waitFor({ state: 'visible', timeout: 10_000 })
    check(true, `presence: the second tab's cursor, “${name}”, shows in the first`)
  },

  async commands([page]) {
    const zone = page.locator('#commands')
    const note = zone.locator('.zone-note')
    const lines = zone.locator('.commands-list li')
    await zone.scrollIntoViewIfNeeded()
    const before = await lines.count()
    await zone.locator('.commands-run', { hasText: 'Add a line' }).click()
    check((await lines.count()) === before + 1, 'commands: the button adds a line')
    check((await note.textContent()).includes('“add”, from the button'), 'commands: the note names the command and the button')
    await page.keyboard.press('n')
    check((await lines.count()) === before + 2, 'commands: N adds a line')
    check((await note.textContent()).includes('“add”, from key:N'), 'commands: the note names the key')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Control+z')
    check((await lines.count()) === before + 2, 'commands: Backspace removes, Mod+Z brings it back')

    // Bound only when the gestures block is in the project.
    if ((await zone.locator('.commands-all').textContent()).includes('mouse:rightClick')) {
      await zone.locator('.commands-page').click({ button: 'right' })
      check((await lines.count()) === before + 3, 'commands: a right click adds a line')
      check((await note.textContent()).includes('mouse:rightClick'), 'commands: the note names the gesture')
    }
  },

  async drag([page]) {
    const zone = page.locator('#drag')
    const columns = zone.locator('.drag-column')
    const card = columns.nth(0).locator('.drag-card', { hasText: 'Order seeds' })
    await zone.scrollIntoViewIfNeeded()
    const from = await card.boundingBox()
    const to = await columns.nth(1).boundingBox()
    await page.mouse.move(from.x + 20, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, to.y + to.height - 20, { steps: 12 })
    await page.mouse.up()
    await columns.nth(1).locator('.drag-card', { hasText: 'Order seeds' }).waitFor()
    check((await zone.locator('.zone-note').textContent()) === 'Dropped “Order seeds” in Doing, at place 2.', 'drag: a card dragged to Doing is there')

    // Above the first card of its own column: reordered.
    const moved = await columns.nth(1).locator('.drag-card', { hasText: 'Order seeds' }).boundingBox()
    const first = await columns.nth(1).locator('.drag-card').first().boundingBox()
    await page.mouse.move(moved.x + 20, moved.y + moved.height / 2)
    await page.mouse.down()
    await page.mouse.move(first.x + 30, first.y + 4, { steps: 12 })
    await page.mouse.up()
    await page.waitForTimeout(400)
    check((await columns.nth(1).locator('.drag-card').first().textContent()).includes('Order seeds'), 'drag: a card is reordered')

    await columns.nth(1).locator('.drag-card', { hasText: 'Order seeds' }).locator('.drag-move').click()
    await page.getByRole('dialog').getByText('Done', { exact: true }).click()
    await columns.nth(2).locator('.drag-card', { hasText: 'Order seeds' }).waitFor()
    check(true, 'drag: “Move to…” moves it without dragging')
    await page.waitForTimeout(400)
  },

  async hands([page]) {
    const zone = page.locator('#hands')
    const state = zone.locator('.hands-state')
    await zone.scrollIntoViewIfNeeded()
    check((await state.textContent()) === 'Camera off.', 'hands: nothing starts by itself')
    // Allowed, on a machine with no camera.
    await page.context().grantPermissions(['camera'])
    await zone.locator('.hands-start').click()
    await zone.getByText('No camera on this device.').waitFor({ timeout: 10_000 })
    check(await zone.locator('.hands-start').isEnabled(), 'hands: no camera is said in words, and Start is offered again')
    const lamp = zone.locator('.hands-target', { hasText: 'Lamp' })
    await lamp.click()
    check((await lamp.getAttribute('aria-pressed')) === 'true', 'hands: a switch answers a click')
    check((await zone.locator('.zone-note').textContent()) === 'Lamp switched on.', 'hands: the note says so')
  },
}

const out = outFolder(values.out)
const browser = await chromium.launch()
let failures = 0

for (const selection of selections) {
  const name = slug(selection)
  const dir = join(out, name)
  console.log(name)
  let server, relay, context
  const errors = []
  try {
    const project = writeProject(dir, selection)
    const configFile = existsSync(join(dir, 'vite.config.ts')) ? join(dir, 'vite.config.ts') : false
    await build({ root: dir, configFile, logLevel: 'error' })
    if (project.files.some((f) => f.path === 'server.mjs')) {
      relay = spawn(process.execPath, ['server.mjs'], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] })
      await new Promise((done, fail) => {
        relay.stdout.on('data', done)
        relay.on('exit', (code) => fail(new Error(`server.mjs exited with ${code}`)))
      })
    }
    server = await preview({ root: dir, configFile, logLevel: 'error', preview: { port: 5300 } })
    const url = server.resolvedUrls.local[0]

    context = await browser.newContext({ viewport: { width: 1000, height: 800 } })
    const pages = []
    for (let i = 0; i < (relay ? 2 : Number(values.tabs)); i++) {
      const page = await context.newPage()
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(url)
      pages.push(page)
    }
    await pages[0].waitForSelector('.zone, .empty')
    for (const id of project.bricks) {
      if (!probes[id]) continue
      await pages[0].bringToFront()
      await probes[id](pages)
    }
    await pages[0].waitForTimeout(500)
    await pages[0].screenshot({ path: join(out, `${name}.png`), fullPage: true })
    check(!errors.length, 'no console or page error')
  } catch (error) {
    failures++
    console.error(`  FAIL ${error.message}${errors.length ? `\n  ${errors.join('\n  ')}` : ''}`)
  } finally {
    await context?.close()
    await server?.close()
    relay?.kill()
  }
}

await browser.close()
console.log(failures ? `sandbox-run: ${failures} of ${selections.length} failed` : `sandbox-run: ${selections.length} projects run; screenshots in ${out}`)
process.exit(failures ? 1 : 0)
