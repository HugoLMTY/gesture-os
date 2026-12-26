import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

// The hand tracking engine (MediaPipe's WASM) is served by the site itself, under mediapipe/wasm/: nothing comes from
// another host. Served from the package while developing, copied into the build under the names MediaPipe expects.
// The model sits in public/mediapipe/.
const PREFIX = 'mediapipe/wasm/'
// The one engine gesture-os asks for (the package also ships a module variant, 15 MB, never requested here).
const ENGINE = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']

// @mediapipe/tasks-vision sends usage metrics to Google every minute and offers no switch. The page says nothing
// leaves it, so its address is emptied in the build (the metrics go to an empty data: URL, on the spot). The build
// stops if the address moved, and the Content-Security-Policy of index.html refuses any other host anyway.
const METRICS = 'https://odml.pa.googleapis.com/v1/log'

export function mediapipeWasm(root: string): Plugin {
  const folder = join(root, 'node_modules/@mediapipe/tasks-vision/wasm')
  return {
    name: 'site-mediapipe',
    transform(code, id) {
      if (!/@mediapipe\/tasks-vision\/vision_bundle\.\w+$/.test(id.split('?')[0]!)) return null
      if (!code.includes(METRICS)) this.error(`${METRICS} is not in tasks-vision any more: check what it sends now`)
      return { code: code.replaceAll(METRICS, 'data:,'), map: null }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? '').split('?')[0]!
        const name = ENGINE.find((n) => path.endsWith(`/${PREFIX}${n}`))
        if (!name) return next()
        response.setHeader('content-type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript')
        response.end(readFileSync(join(folder, name)))
      })
    },
    generateBundle() {
      for (const name of ENGINE) this.emitFile({ type: 'asset', fileName: PREFIX + name, source: readFileSync(join(folder, name)) })
    },
  }
}
