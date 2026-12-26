// Films the second clip of the README (docs/media/handoff-light.gif and handoff-dark.gif): the handoff demo of the
// site, where a view is dragged to the edge of one screen and arrives on the next, then comes back. The demo plays by
// itself, and its second screen is simulated in the page: the caption in the README says so.
//   node docs/media/readme/src/handoff.mjs [address of the site]
// The address is the site in production by default; give the address of a local `vite preview` to film a build.
// A maintainer tool, run by hand, then commit the clips. It needs ffmpeg, and Playwright as make.mjs does.
import { execFileSync, execSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
let playwright
try {
  playwright = require('playwright')
} catch {
  playwright = require(join(execSync('npm root -g').toString().trim(), 'playwright'))
}

const media = fileURLToPath(new URL('../..', import.meta.url))
const site = process.argv[2] ?? 'https://gesture-os.com/'

const VIEW = { width: 1280, height: 800 }
const WIDTH = 800
const FPS = 12
/** How fast the clip plays: the demo holds the card at the edge for a long while. */
const SPEED = 1.3
/** Trimmed from each side of the scene: its outer padding. */
const TRIM = 16
/** After the view arrived, before the cut: the arrival settles, and the loop starts on a still picture. */
const SETTLE = 1.2

const work = mkdtempSync(join(tmpdir(), 'handoff-'))
try {
  const browser = await playwright.chromium.launch()
  try {
    for (const scheme of ['light', 'dark']) {
      const dir = join(work, scheme)
      const context = await browser.newContext({
        viewport: VIEW,
        deviceScaleFactor: 1,
        colorScheme: scheme,
        locale: 'en-US',
        recordVideo: { dir, size: VIEW },
      })
      const started = Date.now()
      const page = await context.newPage()
      await page.goto(site, { waitUntil: 'networkidle', timeout: 60_000 })

      // The scene of the two screens, brought to the middle of the window.
      const scene = page.locator('.scene:has(figure.device)').first()
      await scene.scrollIntoViewIfNeeded()
      await scene.waitFor({ timeout: 20_000 })
      await scene.evaluate((el, height) => {
        const box = el.getBoundingClientRect()
        window.scrollBy(0, box.top - (height - box.height) / 2)
      }, VIEW.height)
      await page.waitForTimeout(400)
      const box = await scene.boundingBox()

      // The first screen shows its board while it has the view, and a clock while the view is on the other one. One
      // loop of the clip goes from one arrival on the first screen to the next.
      const away = () => scene.locator('figure.device').first().evaluate((el) => !el.querySelector('.board'))
      const arrivals = []
      let was = await away()
      const until = Date.now() + 60_000
      while (arrivals.length < 2 && Date.now() < until) {
        await page.waitForTimeout(40)
        const now = await away()
        if (was && !now) arrivals.push((Date.now() - started) / 1000)
        was = now
      }
      if (arrivals.length < 2) throw new Error('The demo did not send its view there and back within a minute.')
      await page.waitForTimeout((SETTLE + 1) * 1000)
      await context.close()

      const video = join(dir, readdirSync(dir).find((name) => name.endsWith('.webm')))
      const file = join(media, `handoff-${scheme}.gif`)
      const crop = `crop=${Math.round(box.width) - 2 * TRIM}:${Math.round(box.height) - 2 * TRIM}:${Math.round(box.x) + TRIM}:${Math.round(box.y) + TRIM}`
      const filters = [
        `[0:v]${crop},setpts=PTS/${SPEED},fps=${FPS},scale=${WIDTH}:-1:flags=lanczos,split[a][b]`,
        '[a]palettegen=stats_mode=full[palette]',
        '[b][palette]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle',
      ]
      execFileSync(
        'ffmpeg',
        ['-v', 'error', '-y', '-ss', String(arrivals[0] + SETTLE), '-t', String(arrivals[1] - arrivals[0]), '-i', video, '-filter_complex', filters.join(';'), '-loop', '0', file],
        { stdio: 'inherit' },
      )
      console.log(`${file}: ${((arrivals[1] - arrivals[0]) / SPEED).toFixed(1)} s, ${(statSync(file).size / 1e6).toFixed(1)} MB`)
    }
  } finally {
    await browser.close()
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
