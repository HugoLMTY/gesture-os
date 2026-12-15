// EXAMPLE ONLY, NEVER IN PRODUCTION. The "authentication" below trusts a name typed in the URL (`?account=`) or in a
// cookie: anybody can claim any account. A real app checks its own session here and returns the signed-in user.
// Run `npm run build` once, then `node examples/relay/server.mjs` and open two tabs (or two browsers) with the
// same `?account=` value. The relay itself is the three lines marked below.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRelay } from '../../dist/relay/index.js'

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }

function fakeAccount(req) {
  const fromQuery = new URL(req.url ?? '/', 'http://x').searchParams.get('account')
  const fromCookie = /(?:^|;\s*)account=([^;]+)/.exec(req.headers.cookie ?? '')?.[1]
  const account = fromQuery || fromCookie
  return account ? { account: decodeURIComponent(account) } : null
}

const relay = createRelay({ authenticate: fakeAccount })          // 1. create it
const mount = relay.http('/api/gos')                              // 2. mount it under a path

const server = createServer(async (req, res) => {
  if (mount(req, res)) return                                     // 3. let it answer its own URLs
  const path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname))
  const dir = path.startsWith('/dist/') ? root : join(root, 'examples')
  const file = join(dir, path.endsWith('/') ? path + 'index.html' : path)
  if (!file.startsWith(dir) || path.includes('..')) { res.writeHead(403).end(); return }
  try {
    const body = await readFile(file)
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body)
  } catch { res.writeHead(404).end('not found') }
})

const port = Number(process.env.PORT ?? 8787)
server.listen(port, '127.0.0.1', () => console.log(`example relay on http://127.0.0.1:${port}/ (try ?account=ann in two tabs). NOT for production.`))
process.on('SIGINT', () => { relay.close(); server.close(); server.closeAllConnections(); })
