// Drives examples/crossing/ in Chromium, two windows of one context, with Playwright's mouse under a real Pointer Lock.
// Run by hand, not by `npm test`:
//   npm run build && node examples/crossing/check.cjs [folder for screenshots]
// Needs Playwright with a Chromium (`require('playwright')`). It serves the repository itself.
//
// Headless Chromium gives wrong `movementX` under Pointer Lock (the whole position, then its opposite), so the check
// runs a HEADED Chromium: on your display, or on a virtual one (it restarts itself under `xvfb-run` when there is no
// display). Without either it says so and moves the cursor by calling the API instead. The Escape key is sent to the
// X server (XTest, through python3): Playwright's own key never reaches the browser's "Escape releases the mouse".
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { execFileSync, spawnSync } = require('node:child_process')

const has = (cmd) => spawnSync('which', [cmd]).status === 0
if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.CROSSING_XVFB && has('xvfb-run')) {
  const r = spawnSync('xvfb-run', ['-a', '-s', '-screen 0 1280x900x24', process.execPath, __filename, ...process.argv.slice(2)],
    { stdio: 'inherit', env: { ...process.env, CROSSING_XVFB: '1' } })
  process.exit(r.status ?? 1)
}
const headed = process.platform !== 'linux' || !!process.env.DISPLAY
const { chromium } = require('playwright')

const root = path.resolve(__dirname, '../..')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' }
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname))
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end() }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const W = 900, H = 600
const scripted = []

/** A real Escape, from the X server. False when it cannot be sent. */
function xEscape() {
  const code = [
    'import ctypes',
    'x = ctypes.CDLL("libX11.so.6"); t = ctypes.CDLL("libXtst.so.6")',
    'x.XOpenDisplay.restype = ctypes.c_void_p; d = ctypes.c_void_p(x.XOpenDisplay(None))',
    'x.XStringToKeysym.restype = ctypes.c_ulong; x.XKeysymToKeycode.argtypes = [ctypes.c_void_p, ctypes.c_ulong]',
    'k = x.XKeysymToKeycode(d, x.XStringToKeysym(b"Escape"))',
    't.XTestFakeKeyEvent.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_int, ctypes.c_ulong]',
    't.XTestFakeKeyEvent(d, k, 1, 0); t.XTestFakeKeyEvent(d, k, 0, 0); x.XFlush(d); x.XCloseDisplay(d)',
  ].join('\n')
  try { execFileSync('python3', ['-I', '-c', code], { stdio: 'ignore' }); return true } catch { return false }
}

async function run(browser, scheme, shots) {
  const context = await browser.newContext({ viewport: { width: W, height: H }, colorScheme: scheme })
  const problems = []
  // headless: the wrong movementX would throw the guest straight back, so the mouse's moves count for nothing there
  if (!headed) await context.addInitScript(() => { for (const k of ['movementX', 'movementY']) Object.defineProperty(MouseEvent.prototype, k, { get: () => 0 }) })
  const open = async (side) => {
    const page = await context.newPage()
    page.on('pageerror', (e) => problems.push(`${side}: ${e.message}`))
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${side}: ${m.text()}`) })
    page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) problems.push(`${r.status()} ${r.url()}`) })
    await page.goto(`http://127.0.0.1:${server.address().port}/examples/crossing/index.html?side=${side}`)
    return page
  }
  const left = await open('left')
  const right = await open('right')
  for (const page of [left, right]) await page.waitForFunction(() => window.demoState?.().neighbours.length === 1, null, { polling: 100 })
  await left.bringToFront()
  const L = () => left.evaluate(() => window.demoState())
  const R = () => right.evaluate(() => window.demoState())
  const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 4000, polling: 20 }).catch(async (error) => {
    console.log("  state at the timeout:", JSON.stringify([await L(), await R()]))
    throw error
  })
  const settle = () => sleep(80)
  const ok = (name) => console.log(`  ok  ${name}`)
  const shot = async (name) => { if (shots) { await left.screenshot({ path: path.join(shots, `${name}-left-${scheme}.png`) }); await right.screenshot({ path: path.join(shots, `${name}-right-${scheme}.png`) }) } }

  // where the real mouse is, on the left page: under Pointer Lock only the differences count
  let at = { x: 0, y: 0 }
  const moveTo = async (x, y) => { at = { x, y }; await left.mouse.move(x, y) }
  let real = headed                                       // moves of the locked mouse give a usable movementX
  /** Moves the guest to a point of the right page. */
  const guestTo = async (x, y) => {
    const g = (await R()).guests[0]
    if (real) await moveTo(at.x + (x - g.x), at.y + (y - g.y))
    else await left.evaluate(([dx, dy]) => window.demo.crossing.move(dx, dy), [x - g.x, y - g.y])
    await until(right, ([x, y]) => { const g = window.demoState().guests[0]; return g && Math.abs(g.x - x) < 1.5 && Math.abs(g.y - y) < 1.5 }, [x, y])
  }
  const centre = async (selector) => {
    const r = await right.locator(selector).boundingBox()
    return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]
  }
  /** Against the right edge, from away from it. */
  const push = async () => { await moveTo(W / 2, 300); await moveTo(W - 1, 300) }
  /** Pushes until the state is one of those. Headless warps the pointer around the lock, which can cancel a try. */
  const pushUntil = async (states) => {
    for (let tries = headed ? 1 : 4; tries > 0; tries--) {
      await push()
      const done = await until(left, (s) => s.includes(window.demoState().state), states).then(() => true, (e) => { if (tries === 1) throw e; return false })
      if (done) return
    }
  }

  console.log(`${scheme} theme (${headed ? 'headed' : 'headless'})`)
  assert.equal((await L()).supported, true)
  await left.evaluate(() => { window.seen = []; for (const t of ['click', 'pointerdown', 'wheel']) document.addEventListener(t, (e) => window.seen.push(e.type)) })
  await moveTo(W / 2, 300)
  await left.mouse.down()
  await left.mouse.up()
  await left.evaluate(() => window.seen.splice(0))
  await moveTo(W - 20, 300)
  assert.equal((await L()).state, 'near')
  await shot('near')
  await moveTo(W - 1, 300)
  if (headed) await until(left, () => window.demoState().state === 'away')
  else await until(left, () => window.demoState().state === 'away').catch(() => pushUntil(['away']))
  assert.equal((await L()).locked, true)
  const g = (await R()).guests
  assert.equal(g.length, 1)
  assert.equal(g[0].x, 6)
  assert.ok(Math.abs(g[0].y - 300) < 4, `height ${g[0].y}`)
  ok('against the right edge for the dwell: the pointer is locked, the cursor is on the right page at the same height')

  if (real) {
    await moveTo(at.x + 120, at.y + 30)
    await settle()
    const moved = (await R()).guests[0]
    if (Math.abs(moved.x - 126) > 1 || Math.abs(moved.y - g[0].y - 30) > 1) {
      real = false
      console.log(`  !!  movementX is not usable here (guest at ${moved.x},${moved.y}): the moves below call crossing.move()`)
    } else ok('mouse moves arrive as movementX and move the guest by as much')
  }
  if (!real) scripted.push(`${scheme}: moves of the guest (crossing.move() from the page)`)

  await guestTo(...await centre('#one'))
  assert.equal(await right.locator('#one').getAttribute('data-gos-air'), 'over')
  await shot('away')
  await left.mouse.down()
  await left.mouse.up()
  await until(right, () => window.demoState().counts.one === 1)
  assert.equal((await L()).counts.one, 0)
  assert.deepEqual(await left.evaluate(() => window.seen.splice(0)), [])
  ok('a click is counted on the right page only; the left page hears nothing')

  const box = (await R()).box
  const from = await centre('#box')
  await guestTo(...from)
  await left.mouse.down()
  await guestTo(from[0] + 130, from[1] + 40)
  await left.mouse.up()
  await settle()
  const after = (await R()).box
  assert.deepEqual([after.left - box.left, after.top - box.top], [130, 40])
  ok('the box (capturePointer) is dragged by 130,40')

  const range = await right.locator('#range').boundingBox()
  await guestTo(Math.round(range.x + range.width * 0.75), Math.round(range.y + range.height / 2))
  await left.mouse.down()
  await left.mouse.up()
  await until(right, () => Math.abs(window.demoState().level - 75) <= 2)
  ok('the range takes the clicked value')

  await guestTo(...await centre('#list'))
  await left.mouse.wheel(0, 200)
  await until(right, () => window.demoState().scroll > 100)
  assert.deepEqual(await left.evaluate(() => window.seen.splice(0)), [])
  ok('the wheel scrolls the list of the right page')

  if (real) await moveTo(at.x - 2000, at.y)
  else await left.evaluate(() => window.demo.crossing.move(-2000, 0))
  await until(left, () => window.demoState().state === 'idle' && !window.demoState().locked)
  assert.equal((await R()).guests.length, 0)
  assert.equal(await right.locator('.guest').count(), 0)
  ok('pushed back through its edge, the cursor comes home: idle, unlocked, no guest')

  // against the edge again, without any click since the return
  await pushUntil(['away'])
  ok('it crosses again right after coming home (the page itself released the lock)')

  if (xEscape()) {
    await until(left, () => window.demoState().state === 'idle' && !window.demoState().locked)
    assert.equal((await R()).guests.length, 0)
    ok('Escape (sent to the X server) releases the lock: the cursor comes home')

    // right after a lock the person left, the browser refuses the next one until a click
    await push()
    await until(left, () => ['blocked', 'away'].includes(window.demoState().state))
    if ((await L()).state === 'blocked') {
      assert.match(await left.locator('#hint').textContent(), /click to cross/)
      await shot('blocked')
      assert.equal((await R()).guests.length, 0)
      await sleep(1400)                                  // Chromium's own pause after an Escape
      await left.evaluate(() => window.seen.splice(0))
      await left.mouse.down()
      await left.mouse.up()
      await until(left, () => window.demoState().state === 'away')
      assert.deepEqual(await left.evaluate(() => window.seen.splice(0)), [])
      ok('the browser refuses the lock: blocked, "click to cross"; the click crosses and is swallowed')
    } else console.log('  !!  the browser did not refuse the lock after Escape: "blocked" was not seen')
    await left.evaluate(() => window.demo.crossing.back())
  } else {
    scripted.push(`${scheme}: Escape and the refused lock (not checked: no python3 / XTest)`)
    await left.evaluate(() => document.exitPointerLock())
  }
  await until(left, () => window.demoState().state === 'idle' && !window.demoState().locked)

  // the right page sends a guest back
  await sleep(1400)
  await pushUntil(['blocked', 'away'])
  if ((await L()).state === 'blocked') { await left.mouse.down(); await left.mouse.up() }
  await until(left, () => window.demoState().state === 'away')
  await right.evaluate(() => window.demo.crossing.dismiss())
  await until(left, () => window.demoState().state === 'idle' && !window.demoState().locked)
  ok('dismissed by the right page: the lock is released')

  assert.deepEqual(problems, [])
  ok('no page error, console error or warning')
  await context.close()
}

server.listen(0, '127.0.0.1', async () => {
  const shots = process.argv[2]
  if (shots) fs.mkdirSync(shots, { recursive: true })
  let browser
  try {
    for (const scheme of ['light', 'dark']) {             // a browser each: a lock state does not carry over
      browser = await chromium.launch({ headless: !headed })
      await run(browser, scheme, shots)
      await browser.close()
    }
    console.log(scripted.length ? `\nNot driven by the real mouse:\n  ${scripted.join('\n  ')}` : '\nEvery move, press and wheel came from the mouse under Pointer Lock.')
    console.log('Not checked here: the refusal of a first crossing without any click (this Chromium grants the lock without one).')
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally {
    await browser?.close()
    server.close()
  }
})
