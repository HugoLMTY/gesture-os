// Drives examples/air/ in headless Chromium with real mouse moves and reads the DOM. Run by hand, not by `npm test`:
//   npm run build && node examples/air/check.cjs [folder for screenshots]
// Needs Playwright with a Chromium (`require('playwright')`). It serves the repository itself.
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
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
const OFFSET = 160

async function run(browser, scheme, shots) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 }, colorScheme: scheme })
  const problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text()) })
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) problems.push(`${r.status()} ${r.url()}`) })
  await page.goto(`http://127.0.0.1:${server.address().port}/examples/air/index.html`)
  await page.waitForSelector('#item-add')

  const centre = async (selector) => {
    const r = await page.locator(selector).boundingBox()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }
  /** Moves the real mouse so that the drawn cursor is at this point. */
  const aim = (p, steps = 1) => page.mouse.move(p.x - OFFSET, p.y, { steps })
  const click = async (selector) => { await aim(await centre(selector)); await page.mouse.down(); await page.mouse.up() }
  const read = (fn, arg) => page.evaluate(fn, arg)
  const attr = (selector) => read((s) => document.querySelector(s).getAttribute('data-gos-air'), selector)
  const events = () => read(() => window.demoEvents.splice(0))
  const text = (selector) => page.locator(selector).textContent()
  const ok = (name) => console.log(`  ok  ${name}`)

  console.log(`${scheme} theme`)
  await aim(await centre('#hello'))
  assert.equal(await attr('#hello'), 'over')
  assert.equal(await read(() => document.querySelector('#hello').matches(':hover')), false)
  assert.equal(await text('#name'), 'Say hello')
  ok('the hovered button has data-gos-air="over" (and no real :hover); the ring names it')
  await page.mouse.down()
  assert.equal(await attr('#hello'), 'down')
  assert.equal(await read(() => document.activeElement.id), 'hello')
  if (shots) await page.screenshot({ path: path.join(shots, `air-${scheme}.png`) })
  await page.mouse.up()
  assert.equal(await attr('#hello'), 'over')
  assert.deepEqual(await events(), ['hello clicked'])
  ok('a press marks it "down" and focuses it; the release clicks it once')

  await aim(await centre('#off'))
  assert.equal(await read(() => document.querySelector('#ring').classList.contains('control')), false)
  await click('#off')
  assert.deepEqual(await events(), [])
  ok('a disabled button is no control and takes no click')

  await click('#checklabel')
  assert.equal(await page.locator('#check').isChecked(), true)
  assert.deepEqual(await events(), ['checkbox true'])
  await click('#check')
  assert.equal(await page.locator('#check').isChecked(), false)
  assert.deepEqual(await events(), ['checkbox false'])
  ok('the checkbox toggles by its label and by itself')

  const range = await page.locator('#range').boundingBox()
  const atShare = (share) => ({ x: range.x + range.width * share, y: range.y + range.height / 2 })
  await aim(atShare(0.75))
  await page.mouse.down()
  assert.equal(await page.locator('#range').inputValue(), '75')
  assert.equal(await text('#level'), '75')
  await aim(atShare(0.25), 5)
  assert.equal(await text('#level'), '25')
  await aim({ x: range.x + range.width + 100, y: range.y + 60 }, 3)
  assert.equal(await text('#level'), '100')
  await page.mouse.up()
  assert.deepEqual(await events(), ['range 100'])
  ok('the range takes the aimed value, follows a drag (also outside it) and says change once')

  await click('#link')
  assert.equal(await read(() => location.hash), '#anchor')
  ok('the anchor link navigates')

  await click('#square')
  assert.deepEqual(await events(), ['square tap'])
  await page.mouse.down()
  await sleep(450)
  await page.mouse.up()
  assert.deepEqual(await events(), ['square hold'])
  const before = await page.locator('#square').boundingBox()
  const from = await centre('#square')
  await aim(from)
  await page.mouse.down()
  await aim({ x: from.x + 120, y: from.y + 10 }, 6)
  await page.mouse.up()
  const after = await page.locator('#square').boundingBox()
  assert.ok(Math.abs(after.x - before.x - 120) < 2 && Math.abs(after.y - before.y - 10) < 2, `${after.x - before.x},${after.y - before.y}`)
  assert.deepEqual(await events(), ['square drag 120,10'])
  ok('the attached square gets tap, hold and drag, and moved by 120,10')
  const from2 = await centre('#square')
  await aim(from2)
  await page.mouse.down()
  await sleep(450)
  await aim({ x: from2.x - 60, y: from2.y }, 4)
  await page.mouse.up()
  assert.deepEqual(await events(), ['square holdDrag -60,0'])
  ok('a held press then a move is a holdDrag')

  await click('#item-add')
  await sleep(50)
  assert.equal(await text('#count'), '1')
  await sleep(400)
  await click('#item-add')
  assert.equal(await text('#count'), '2')
  await click('#item-info')
  assert.deepEqual(await events(), ['info tapped'])
  ok('a layout item gets its tap: the counter goes up once per press')

  const canvas = await page.locator('#canvas').boundingBox()
  const dot = { x: canvas.x + 90, y: canvas.y + 70 }
  await aim(dot)
  assert.equal(await read(() => document.querySelector('#canvas').getAttribute('data-gos-air')), null)
  await page.mouse.down()
  await page.mouse.up()
  assert.deepEqual(await events(), ['canvas tap'])
  const alpha = await read(() => {
    const c = document.querySelector('#canvas')
    const s = c.width / c.getBoundingClientRect().width
    return c.getContext('2d').getImageData(90 * s, 70 * s, 1, 1).data[3]
  })
  assert.equal(alpha, 255)
  ok('over the canvas the fallback pointer taps: a dot is drawn')

  const home = await centre('#pill')
  await aim(home)
  await page.mouse.down()
  assert.equal(await page.locator('#pill').count(), 0)
  const tray = await page.locator('#tray').boundingBox()
  const away = { x: tray.x + tray.width / 2, y: tray.y - 200 }   // far outside the tray
  await aim(away, 8)
  const held = await centre('#ghost')
  assert.ok(Math.abs(held.x - away.x) < 2 && Math.abs(held.y - away.y) < 2, `ghost at ${held.x},${held.y}`)
  await page.mouse.up()
  assert.equal(await page.locator('#ghost').count(), 0)
  const put = await centre('#pill')
  assert.ok(Math.abs(put.x - away.x) < 2 && Math.abs(put.y - away.y) < 2, `pill at ${put.x},${put.y}`)
  await aim(home, 4)
  assert.deepEqual(await centre('#pill'), put)
  assert.deepEqual(await events(), ['pill put down'])
  ok('the torn off pill follows the cursor out of its tray (capturePointer) and is put down at the release')

  await aim(await centre('#hello'))
  await page.keyboard.down('Space')
  await page.keyboard.up('Space')
  assert.deepEqual(await events(), ['hello clicked'])
  await read(() => window.dispatchEvent(new Event('blur')))
  assert.equal(await attr('#hello'), null)
  assert.equal(await read(() => document.querySelectorAll('[data-gos-air]').length), 0)
  ok('Space presses; leave() takes every mark away')

  // a picture with the cursor on a control
  await aim(await centre('#item-add'))
  if (shots) await page.screenshot({ path: path.join(shots, `air-${scheme}-hover.png`) })

  assert.deepEqual(problems, [])
  ok('no page error, console error or warning')
  await page.close()
}

server.listen(0, '127.0.0.1', async () => {
  const shots = process.argv[2]
  if (shots) fs.mkdirSync(shots, { recursive: true })
  let browser
  try {
    browser = await chromium.launch()
    for (const scheme of ['light', 'dark']) await run(browser, scheme, shots)
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally {
    await browser?.close()
    server.close()
  }
})
