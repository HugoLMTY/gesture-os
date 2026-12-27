import type { Brick, Context, Contribution } from '../contract.ts'

const name = `// A first name for this screen, one per tab, kept through a reload. The next tab takes the next name.
const NAMES = ['Ada', 'Grace', 'Linus', 'Margaret', 'Dennis', 'Hedy', 'Katherine', 'Radia', 'Sofia', 'Tim', 'Barbara', 'Niklaus']
const turn = Number(localStorage.getItem('screen-turn') ?? Math.floor(Math.random() * NAMES.length))
export const screenName = sessionStorage.getItem('screen-name') ?? NAMES[turn % NAMES.length] ?? 'Ada'
if (!sessionStorage.getItem('screen-name')) localStorage.setItem('screen-turn', String(turn + 1))
sessionStorage.setItem('screen-name', screenName)`

const tabs = `import { broadcastTransport } from 'gesture-os/transport'

${name}

/** The one transport every block that talks to other screens shares: the tabs of this browser, no server. */
export const transport = broadcastTransport({ name: screenName })`

const relay = `import { relayTransport } from 'gesture-os/transport'

${name}

// The relay answers on the page's own origin: Vite passes /api/gos on to server.mjs (vite.config.ts).
/** The one transport every block that talks to other screens shares. */
export const transport = relayTransport('/api/gos', { name: screenName })`

const server = `// To try the project, never in production: whoever reaches this server is let in, as the same account.
// A real app checks its own session in \`authenticate\` and mounts the relay in its own server.
import { createServer } from 'node:http'
import { createRelay } from 'gesture-os/server'

const relay = createRelay({ authenticate: () => ({ account: 'sandbox' }) })
const mount = relay.http('/api/gos')

createServer((req, res) => {
  if (!mount(req, res)) res.writeHead(404).end()
}).listen(8787, '127.0.0.1', () => console.log('Relay on http://127.0.0.1:8787'))`

// The same files with and without Mastok.
function make({ link }: Context): Contribution {
  const transport = { path: 'src/link.ts', lang: 'ts' as const, code: link === 'relay' ? relay : tabs }
  if (link === 'tabs') return { files: [transport] }
  return {
    files: [transport, { path: 'server.mjs', lang: 'js', code: server }],
    scripts: { relay: 'node server.mjs' },
    vite: { options: ["server: { proxy: { '/api/gos': 'http://127.0.0.1:8787' } }"] },
    tryIt: [
      'Keep `npm run relay` running next to `npm run dev`; without it the screens do not see each other.',
      'For another device of your network: `npm run dev -- --host`, then open the address Vite prints. Anyone who can reach it joins.',
    ],
  }
}

const brick: Brick = {
  id: 'link',
  title: { en: 'Link between screens', fr: 'Lien entre les écrans' },
  summary: { en: 'The one transport the screens blocks share.', fr: 'Le transport unique que partagent les briques d’écrans.' },
  family: 'screens',
  module: 'transport',
  guide: 'relay.md',
  hidden: true,
  core: make,
  mastok: make,
}

export default brick
