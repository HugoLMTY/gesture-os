// Renders the pictures of the README (docs/media/readme/*.webp) from the pages of this folder. The opening clip is hero.mjs.
//   node docs/media/readme/src/make.mjs            every picture
//   node docs/media/readme/src/make.mjs banner     only that one
// A maintainer tool, run by hand, then commit the pictures. It needs the fonts of the site (`npm ci` in site/) and
// Playwright with its Chromium, installed globally (`npm i -g playwright`): neither is a dependency of the package.
import { execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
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
const out = fileURLToPath(new URL('..', import.meta.url))
const here = 'docs/media/readme/src'

// A picture whose words are the same in both languages is rendered once.
const PICTURES = [
  { name: 'banner', langs: ['en', 'fr'] },
  { name: 'press', langs: ['en', 'fr'] },
  { name: 'layers', langs: ['en', 'fr'] },
  { name: 'screens', langs: ['en', 'fr'] },
  { name: 'gaze', langs: ['en', 'fr'] },
]
const only = process.argv.slice(2)

const browser = await playwright.chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 2 })
  // The pages and the fonts are served from the repository: Chromium refuses fonts read over file://.
  await page.route('http://art.local/**', (route) => route.fulfill({ path: join(root, new URL(route.request().url()).pathname) }))
  const failed = []
  page.on('requestfailed', (request) => failed.push(request.url()))
  for (const picture of PICTURES) {
    if (only.length && !only.includes(picture.name)) continue
    for (const lang of picture.langs) {
      for (const theme of ['light', 'dark']) {
        await page.goto(`http://art.local/${here}/${picture.name}.html?theme=${theme}&lang=${lang}`, { waitUntil: 'networkidle' })
        await page.evaluate(async () => {
          await document.fonts.ready
          const missing = [...document.fonts].filter((font) => font.status === 'error')
          if (missing.length) throw new Error(`Fonts not loaded: ${missing.map((font) => font.family)}. Run npm ci in site/.`)
        })
        if (failed.length) throw new Error(`Not loaded: ${failed.join(', ')}`)
        // The corners outside the rounded frame stay transparent, so the picture sits on any page.
        const png = await page.locator('.art').screenshot({ omitBackground: true })
        const webp = await page.evaluate(async (source) => {
          const image = new Image()
          image.src = source
          await image.decode()
          const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
          canvas.getContext('2d').drawImage(image, 0, 0)
          return canvas.toDataURL('image/webp', 0.92).split(',')[1]
        }, `data:image/png;base64,${png.toString('base64')}`)
        const file = `${picture.name}${lang === 'en' ? '' : `-${lang}`}-${theme}.webp`
        writeFileSync(join(out, file), Buffer.from(webp, 'base64'))
        console.log(file)
      }
    }
  }
} finally {
  await browser.close()
}
