// EXAMPLE, FOR A TRUSTED LOCAL NETWORK ONLY. The socket link has no account and no token: whoever reaches this port joins.
// Do not expose it to the internet; for that use the relay (docs/relay.md).
// Run `npm run build` once, then in this folder `npm install` (it installs `ws` here, not in gesture-os) and `node server.mjs`.
// Open http://127.0.0.1:9400/ in two tabs (or two devices: the page connects back to the host it came from).
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocketServer } from 'ws'
import { createSocketHub } from '../../dist/transport/index.js'

const hub = createSocketHub({ maxPeers: 8, rate: { messages: 120, perMs: 1000 } })      // the hub: no port, no dependency
const wss = new WebSocketServer({ noServer: true })                                     // the server of your choice: `ws`
const dist = fileURLToPath(new URL('../../dist/', import.meta.url))
const http = createServer(async (req, res) => {
  const path = new URL(req.url ?? '/', 'http://x').pathname
  const file = path === '/' ? fileURLToPath(new URL('index.html', import.meta.url)) : path.startsWith('/dist/') && !path.includes('..') ? join(dist, path.slice(6)) : null
  try { if (!file) throw new Error('no'); res.writeHead(200, { 'content-type': file.endsWith('.html') ? 'text/html' : 'text/javascript' }).end(await readFile(file)) } catch { res.writeHead(404).end() }
})
http.on('upgrade', (req, socket, head) => wss.handleUpgrade(req, socket, head, (ws) => hub.accept(ws, { room: new URL(req.url, 'http://x').searchParams.get('room') ?? undefined })))   // the three lines
const port = Number(process.env.PORT ?? 9400)
http.listen(port, '0.0.0.0', () => console.log(`socket example on http://127.0.0.1:${port}/`))
process.on('SIGTERM', () => { hub.close(); http.close(); process.exit(0) })
