// Cuts the clip that opens the README (docs/media/inputs.gif) out of docs/media/demo.mp4: the same project driven by
// a mouse, then by fingers, then by two hands, with a strip underneath that says which one is driving (hero.html).
//   node docs/media/readme/src/hero.mjs
// A maintainer tool, run by hand, then commit the clip. It needs ffmpeg, and Playwright as make.mjs does.
import { execFileSync, execSync } from 'node:child_process'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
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

const root = fileURLToPath(new URL('../../../..', import.meta.url))
const media = fileURLToPath(new URL('../..', import.meta.url))
const here = 'docs/media/readme/src'

// Where each input drives the project in demo.mp4 (seconds), and how fast the cut plays.
const CUTS = [
  { on: 'mouse', from: 10.2, length: 3, speed: 1 },
  { on: 'touch', from: 21.4, length: 3.4, speed: 1 },
  { on: 'hand', from: 51.2, length: 6.6, speed: 1.4 },
]
const WIDTH = 800
const HEIGHT = 450
const FPS = 12
const FADE = 0.3

const work = mkdtempSync(join(tmpdir(), 'hero-'))
try {
  const browser = await playwright.chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: 200 }, deviceScaleFactor: 1 })
    await page.route('http://art.local/**', (route) => route.fulfill({ path: join(root, new URL(route.request().url()).pathname) }))
    for (const cut of CUTS) {
      await page.goto(`http://art.local/${here}/hero.html?on=${cut.on}`, { waitUntil: 'networkidle' })
      await page.locator('.strip').screenshot({ path: join(work, `${cut.on}.png`) })
    }
  } finally {
    await browser.close()
  }

  const inputs = []
  const filters = []
  let at = 0
  let last = ''
  CUTS.forEach((cut, index) => {
    const shown = cut.length / cut.speed
    inputs.push('-ss', String(cut.from), '-t', String(cut.length), '-i', join(media, 'demo.mp4'))
    inputs.push('-loop', '1', '-framerate', String(FPS), '-t', String(shown), '-i', join(work, `${cut.on}.png`))
    filters.push(`[${index * 2}:v]setpts=PTS/${cut.speed},fps=${FPS},scale=${WIDTH}:${HEIGHT}:flags=lanczos,setsar=1[clip${index}]`)
    filters.push(`[clip${index}][${index * 2 + 1}:v]vstack=shortest=1,format=yuv444p,settb=AVTB[cut${index}]`)
    if (index === 0) {
      last = 'cut0'
      at = shown
    } else {
      filters.push(`[${last}][cut${index}]xfade=transition=fade:duration=${FADE}:offset=${(at - FADE).toFixed(3)}[mix${index}]`)
      last = `mix${index}`
      at += shown - FADE
    }
  })
  filters.push(`[${last}]split[a][b]`, '[a]palettegen=stats_mode=full[palette]', '[b][palette]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle')
  const file = join(media, 'inputs.gif')
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', filters.join(';'), '-loop', '0', file], { stdio: 'inherit' })
  console.log(`inputs.gif ${at.toFixed(1)} s, ${(statSync(file).size / 1e6).toFixed(1)} MB`)
} finally {
  rmSync(work, { recursive: true, force: true })
}
