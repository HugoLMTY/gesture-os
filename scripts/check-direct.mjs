// A real check of the direct path: starts the example relay, opens two pages in headless Chromium (Playwright, found
// by the environment: it is not a dependency of the package) and asserts that both report `direct` and that a
// message crosses. Run `npm run build` first. Exit 0 when it works, 1 otherwise. Not part of `npm test`.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
if (!existsSync(`${root}dist/transport/direct.js`)) { console.error('dist/ is missing: run `npm run build` first'); process.exit(1) }

const port = await new Promise((resolve, reject) => {
  const s = createServer().once('error', reject).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)) })
})
const server = spawn(process.execPath, [`${root}examples/relay/server.mjs`], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] })
const stop = () => server.kill()
process.on('exit', stop)
await new Promise((resolve, reject) => { server.stdout.on('data', (d) => { if (String(d).includes('example relay on')) resolve() }); server.once('exit', () => reject(new Error('the example relay did not start'))) })

let browser
let ok = false
try {
  // Playwright is not a dependency: ESM `import` ignores NODE_PATH, `require` honours it.
  const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)('playwright'))
  browser = await chromium.launch()
  const url = `http://127.0.0.1:${port}/direct/?account=check-${Date.now()}`
  const open = async () => {
    const page = await (await browser.newContext()).newPage()
    page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()) })
    page.on('pageerror', (e) => console.error('[page error]', e.message))
    await page.goto(url)
    return page
  }
  const a = await open()
  const b = await open()
  const routesOf = (page) => page.evaluate(() => window.gos.link.routes())
  const report = async (label) => console.log(label, JSON.stringify({ a: await routesOf(a), b: await routesOf(b) }))
  const both = (page) => page.waitForFunction(() => { const r = Object.values(window.gos.link.routes()); return r.length === 1 && r[0] === 'direct' }, null, { timeout: 15000 })
  try { await Promise.all([both(a), both(b)]) } catch (err) {
    await report('routes after 15 s:')
    throw new Error('the two pages did not both reach `direct`')
  }
  await report('routes:')
  await a.evaluate(() => window.gos.hello('across'))
  await b.waitForFunction(() => window.gos.received.includes('across'), null, { timeout: 5000 })
  await a.waitForTimeout(2200)                           // the pages ping once a second: the next ones went direct
  const pings = await Promise.all([a, b].map((p) => p.waitForFunction(() => Object.values(window.gos.ping).length > 0, null, { timeout: 5000 }).then(() => p.evaluate(() => Object.values(window.gos.ping)[0]))))
  console.log(`message crossed; ping a->b ${pings[0].toFixed(1)} ms, b->a ${pings[1].toFixed(1)} ms (latest, after both were direct)`)
  ok = true
} catch (err) {
  console.error('FAILED:', err instanceof Error ? err.message : err)
} finally {
  await browser?.close().catch(() => {})
  stop()
}
console.log(ok ? 'OK' : 'FAILED')
process.exit(ok ? 0 : 1)
