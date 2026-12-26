<div align="center">

<img src="media/brand/icons/relay.svg" width="72" alt="" />

# Relay

**Screens of one account, on different networks, find each other and exchange small JSON messages through your own server.**

<code>import { createRelay } from 'gesture-os/server'  ·  import { relayTransport, directTransport } from 'gesture-os/transport'</code>

[Minimal](#minimal) · [Transports](#transports) · [The relay](#the-relay) · [Short drops](#short-drops) · [Security](#security) · [Bridges](#bridges) · [Socket link](#socket-link) · [Direct path](#direct-path) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

Screens exchange small JSON messages ([handoff](handoff.md), [presence](presence.md), your own `app:<name>` channels) in
near real time through one `Transport` interface. The relay is the piece you add to your own API server so that screens on
different networks can do it, over plain HTTP (Server-Sent Events down, POST up). It is not a hosted service, an account
system (your app authenticates each request) or storage (it keeps no message and never reads a body).

## Minimal

Two tabs of one browser need no server. Open the page twice and each tab receives the other's `Hello`.

<!-- example: relay/minimal -->
```ts
import { broadcastTransport } from 'gesture-os/transport'

const link = broadcastTransport({ name: 'Desk' })          // the tabs of one browser: no server

link.on('app:notes', (msg) => show(msg.body))
link.onPeers((peers) => {
  console.log(peers.map((p) => p.name))
  if (peers.length) link.send({ channel: 'app:notes', type: 'add', body: { text: 'Hello' } })
})
```
<!-- /example -->

## Step by step

### Transports

Every protocol of the library talks through a `Transport`, so you can change the link without changing the code above it.
`gesture-os/handoff` and `gesture-os/presence` re-export the transports.

| Transport | Link | Use |
| --- | --- | --- |
| `broadcastTransport({ name })` | tabs and windows of one browser, over BroadcastChannel: hello, heartbeat, bye (a crashed tab disappears after the timeout) | several windows of one app |
| `relayTransport(url)` | one event stream down, POST up, to a [relay](#the-relay) | screens on other devices |
| `socketTransport(url)` | WebSocket to a [socket hub](#socket-link) | a controller on the same local network, 30 to 60 messages a second |
| `directTransport(base)` | a WebRTC data channel per peer, introduced through `base` | [live traffic between screens](#direct-path) |
| `createMemoryHub()` | in process, with accounts and bridges | tests, demos, [simulation](presence.md#simulation) |

A message travels on a channel: `handoff`, `presence`, or `app:<name>` for yours. The library opens no connection on its
own: you create the transport.

### The relay

Mount it in your server. `authenticate` says who each request is; only `account` is required.

<!-- example: relay/server -->
```ts
import { createServer } from 'node:http'
import { createRelay } from 'gesture-os/server'

const relay = createRelay({
  authenticate: async (req) => {                          // every request; null answers 401
    const session = await sessionOf(req)
    return session ? { account: session.accountId, user: session.displayName } : null
  },
})
const mount = relay.http('/api/gos')                      // or app.use(mount) in Express / Connect
createServer((req, res) => { if (!mount(req, res)) res.writeHead(404).end() }).listen(8080)
```
<!-- /example -->

The page joins it on the same origin:

<!-- example: relay/page -->
```ts
import { relayTransport } from 'gesture-os/transport'

// Same origin as the server, so the session cookie goes along
const link = relayTransport('/api/gos', { name: 'Kitchen tablet', meta: { form: 'tablet' } })

link.on('app:notes', (msg) => show(msg.body))
link.onPeers((peers) => console.log(peers.map((p) => `${p.name} (${p.user ?? 'unknown'})`)))
link.send({ channel: 'app:notes', type: 'opened', body: { id: 42 } })   // waits in a queue until connected
```
<!-- /example -->

- `EventSource` cannot set headers, so authentication rides on cookies or on a token in the URL
  (`relayTransport('/api/gos?token=...')`, sent on the stream and every POST). The `headers` option reaches the POSTs only.
- Server code imports from `gesture-os/server`, the page from `gesture-os/transport`. The older paths (`gesture-os/relay`,
  and `createSocketHub` from `gesture-os/transport`) still work.
- `relay.core` gives `stats()`, and `bridge(a, b)` to open a bridge without asking the screens; `relay.close()` ends
  every stream. Try it with a fake login:
  `npm run build`, then `node examples/relay/server.mjs`.

### Who the account is (`user`)

`authenticate` may also return `user`, the display name of the account's holder ("Ann"), as your server vouches for it. The
relay stamps it as `Peer.user` on every peer it describes and as `from.user` of a bridge request, and **never takes it
from a client** (query string, `/update`, `meta`).

- It is cleaned (control characters removed, trimmed) and ignored, without an error, when it is not a string, is empty or
  is over 80 characters.
- It is read again at each connection, so a resumed screen takes the new label and the others are told.
- `nearby()` never discloses it. Other transports have no `Peer.user`.

### Short drops

A phone sleeps, Wi-Fi blips, a proxy closes an idle stream. For `resumeMs` (10 s, `createRelay({ resumeMs })`, 0 turns it
off) the relay keeps that screen as it was, so the others notice nothing. The client reconnects at once, then with a
growing delay (`retryMs`, up to 15 s).

<!-- example: relay/drops -->
```ts
export function watch(link: RelayTransport) {
  link.onStatus((status) => {                             // 'connecting' | 'open' | 'closed'
    banner.hidden = status === 'open'
    banner.textContent = status === 'closed' ? 'Disconnected' : 'Reconnecting…'
    // Nothing is replayed to a screen that was away longer than the grace period: send the state again.
    if (status === 'open') link.send({ channel: 'app:notes', type: 'draft', body: draft })
  })
  return () => link.close()                               // leaves at once, without the grace period
}
```
<!-- /example -->

| What happens | Within the grace period | After it, or without one |
| --- | --- | --- |
| Peer id, peers list, bridges, requests, `nearby` flag | kept (`hello.resumed`); `status` goes `connecting` then `open`, peers still listed | peers emptied, bridges `closed` (`left`), requests `expired`; a new screen |
| Messages and bridge events sent to the absent screen | queued (256 items, 4 × `maxBytes`), delivered in order after `hello`; an overflow drops the screen | lost |
| Messages the screen sends meanwhile | wait in a queue of 64 | the same |

- `close()` and `pagehide` leave at once (`POST /leave`; `leaveOnPageHide: false` turns the second off).
- A screen often notices a dead stream before the server does, so it offers its last peer id (`resume=<id>`) when it
  reconnects. The relay then resumes in place and ends the old response (`closed`, `resumed`). The id is not a credential:
  it only chooses between "same screen" and "replace it" for an already authenticated account and device. With another id
  (a duplicated tab with a copied device id), the screen is replaced by a new one.
- What the server had already written to the dead stream is lost: a protocol that needs delivery must acknowledge.

### Limits

Over the limits a message is refused. The relay announces `maxBytes` in every `hello`, so `send()` returns `false` early (before the first one, the client's option or 256 KiB applies).

<!-- example: relay/limits -->
```ts
export function sendPage(content: unknown) {
  // The limit covers the whole envelope: keep 1 KiB of margin. For non-ASCII text allow 3 bytes per character.
  const size = JSON.stringify(content).length + 1024
  if (size > (link.maxBytes ?? 256 * 1024)) return tooBig()
  if (!link.send({ channel: 'app:notes', type: 'page', body: content })) console.warn('not sent')
}
```
<!-- /example -->

| Limit | Default | Set with | Over it |
| --- | --- | --- | --- |
| Message (the whole envelope as JSON) | 256 KiB | `createRelay({ maxBytes })`; the client option can only lower it | 413 |
| Messages per device (several recipients count once) | 120 per second | core `rate` | 429 |
| Devices per account | 32 | core `maxDevicesPerAccount` | 429 |
| Name, meta | 200 characters, 4096 bytes | fixed | 400 |
| Unsent output of one stream | 8 MiB | fixed | stream cut |

- **What is measured** is `JSON.stringify({ v, channel, type, from, to?, body, t })`: about 100 characters plus the channel
  and type names, 36 more per addressed id, and the body's own escapes. The client counts characters, the server UTF-8
  bytes (up to 3 per character).
- A body parser mounted before the relay has its own cap (Express' `json()`: 100 kB): allow `maxBytes` plus 1 KiB. So does
  a reverse proxy. Keep `maxBytes` well under the 8 MiB.

### Security

Allow only your own origin, and authenticate every request: the relay trusts `authenticate` entirely.

<!-- example: relay/origin -->
```ts
import { createRelay } from 'gesture-os/server'

const ALLOWED = 'https://app.example'

export const relay = createRelay({
  authenticate: async (req) => {
    // Cookies are sent from other sites too. A cross-origin request names its origin: refuse any other than ours.
    if (req.headers.origin && req.headers.origin !== ALLOWED) return null
    const session = await sessionOf(req)
    return session ? { account: session.accountId } : null
  },
  maxBytes: 512 * 1024,                                    // default 256 KiB
  resumeMs: 20_000,                                        // default 10 s, 0 turns the grace period off
})
```
<!-- /example -->

| The server must | Why |
| --- | --- |
| Authenticate the stream **and** every POST | the same function is called for both |
| Check `Origin` when cookies are accepted from other sites | a page elsewhere could open a stream as the user |
| Keep responses open: no short request timeout, no buffering of the path, enough connections | one long-lived response per screen; platforms that kill requests after seconds cannot host it |
| Read the client address correctly behind a proxy | see [Behind a reverse proxy](#behind-a-reverse-proxy) |

The relay sets `Cache-Control: no-store` and `X-Accel-Buffering: no` (turn buffering off yourself for another proxy) and
writes a comment every 15 s (`heartbeatMs`) to keep idle streams alive. What it guarantees is under
[Rules and limits](#rules-and-limits).

### Behind a reverse proxy

Every request then comes from the proxy's address, and everyone would be "nearby". Give `address`.

<!-- example: relay/proxy -->
```ts
import { createRelay } from 'gesture-os/server'

export const relay = createRelay({
  authenticate,
  // Read only the header your own proxy sets: a client can send any other. Default: req.socket.remoteAddress.
  address: (req) => {
    const ip = req.headers['x-real-ip']
    return typeof ip === 'string' ? ip : undefined         // undefined: this connection has no "nearby"
  },
})
```
<!-- /example -->

IPv4-mapped IPv6 (`::ffff:1.2.3.4`) becomes IPv4, and other IPv6 addresses are reduced to their /64 (a home gives each
device its own full address).

### Sending to several chosen peers

`to` is one peer id, absent (every reachable peer), or an array of ids.

<!-- example: relay/several -->
```ts
// One message, one rate-limit count; each recipient sees only its own id in `to`
const sent = link.send({ channel: 'app:notes', type: 'share', to: [...chosen], body: { id: 42 } })
if (!sent) console.warn('nobody reachable, or the list is empty or longer than 64')
```
<!-- /example -->

| Array `to` | Result |
| --- | --- |
| duplicates, your own id | dropped; one id left is the string form |
| empty once cleaned, an empty string in it, over `MAX_RECIPIENTS` (64) | `send()` returns `false`, nothing is sent, never a broadcast |
| unknown or unreachable ids | skipped; none reachable answers like an unknown single `to` |
| each recipient | gets one envelope whose `to` is its own id; the others are not disclosed |

All transports do it. `directTransport` sends direct to those with an open channel and the rest in one message.

### Bridges

A bridge is a temporary link between **two screens of different accounts** (a guest's phone and your wall display). It opens
only after the person asked accepts, and nothing travels before. Then each appears in the other's peers with
`kind: 'bridge'` and both can send. It reaches those two screens only, never the other devices of either account.
[Handoff](handoff.md) works across it; [presence](presence.md#who-is-in-a-session) needs both sides to name each other in
`audience`. Show the person a mark while one is open, and decide in `serialize` what a guest may receive.

#### By code (or QR)

The screen to reach asks for a code and shows it; the other types or scans it.

<!-- example: relay/bridge-code -->
```ts
import { bridgeLink, readBridgeCode } from 'gesture-os/handoff'

export function beReached(link: RelayTransport) {                  // the screen that shows the code
  link.bridge.on('request', async ({ id, from }) => {
    if (await ask(`${from.user ?? from.name} wants to connect`)) await link.bridge.accept(id)
    else await link.bridge.decline(id)
  })
  void link.bridge.offer().then((r) => {                          // 6 characters, 5 minutes, one use
    if (r.ok) showCode(`${r.code}\n${bridgeLink(location.href, r.code)}`)   // the link is what a QR holds
  })
}

export async function join(link: RelayTransport, typed: string) {  // the other account's screen
  link.bridge.on('opened', ({ peer }) => say(`Connected to ${peer.user ?? peer.name}`))
  link.bridge.on('declined', () => say('They said no'))
  link.bridge.on('closed', ({ reason }) => say(`Disconnected (${reason})`))
  const code = readBridgeCode(typed)                              // 'k7m 2qx', a pasted link or a scanned QR
  if (!code) return say('Not a code')
  const r = await link.bridge.join(code)
  if (!r.ok) say(`Refused: ${r.reason}`)
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const props = defineProps<{ link: RelayTransport }>()
const linkBase = location.href.split('#')[0]
</script>

<template>
  <!-- get a code, type one, or pick a screen nearby -->
  <MBridgePanel :bridge="props.link.bridge" :link-base="linkBase" />
  <!-- the question asked on the screen that showed the code -->
  <MBridgeRequests :bridge="props.link.bridge" />
  <!-- stays while a bridge is open, and closes it -->
  <MBridgeMark :bridge="props.link.bridge" />
</template>
```

</details>
<!-- /example -->

- A code has 6 characters from an alphabet without `0 O 1 I L`, lives 5 minutes and works once; a new `offer()` replaces
  it. Case, spaces and dashes do not matter. A declined asker has used it up.
- A wrong or expired code only answers `unknown`, and a screen may try 5 times a minute. The asker learns nothing about the
  owner before the acceptance, and the owner sees only the asker's name, meta and vouched `user`.

#### Who is asking

`from.name` is what the asking screen says about itself, which anyone can type. When your `authenticate` returns a `user`,
the request carries `from.user` and the bridge peer `peer.user`: show "Ann is asking", with the screen name as a detail, and
fall back to `from.name` when it is absent. It is a label your server stamped for people to read, not proof of identity in
the browser.

#### Nearby

A screen that turned on "visible nearby" can be listed by screens that reach the relay from the same public address.

<!-- example: relay/nearby -->
```ts
export function visibleNearby(link: RelayTransport) {             // the screen that can be picked
  nearbySwitch.hidden = !link.bridge.canNearby()
  link.bridge.on('nearby', ({ available }) => { nearbySwitch.hidden = !available })
  nearbySwitch.onchange = () => link.bridge.setNearby(nearbySwitch.checked)   // off by default
}

export async function connectNearby(link: RelayTransport) {       // the screen that picks
  const screens = await link.bridge.nearby()                      // other accounts, same public address
  const handle = await choose(screens)
  if (handle) await link.bridge.ask(handle)                       // the other side gets `request`
}
```
<!-- /example -->

- "Same address" is often one home, but can be an office, a campus, a mobile carrier or a VPN, and can miss (a phone on
  mobile data next to a TV on Wi-Fi). It only **proposes** a bridge; acceptance opens it.
- The list shows names only. A `handle` is opaque, belongs to the asker, works once, for a few minutes. A screen with no
  known address is listed nowhere and lists nobody.
- `canNearby()` is `true` until a `hello` says otherwise; `setNearby(true)` is then harmless.

#### Ending a bridge

| Cause | Event `closed`, `reason` |
| --- | --- |
| either side calls `bridge.close(peerId)` | `closed`, on both |
| a screen leaves, or stays away longer than the grace period | `left` |
| 10 minutes without an envelope through it (`idleMs`) | `idle` |

A drop that comes back within the grace period keeps the bridge; while a screen is away, the bridge can still idle out or be
closed by the other side (the screen is told when it is back). A request nobody answers expires after 60 s (`expired`, on
both sides). Inside an `opened` listener the peer is already in `bridge.open()` and `transport.peers()`; inside a `closed`
one it is gone, and `onPeers` was called once before. After `close()` resolves `true`, `open()` no longer has it.

### Socket link

For **fast local links** (a controller sending 30 to 60 messages a second) run a socket hub. **It has no accounts, tokens or
resume: whoever can reach the port joins the room and reads everything in it. Keep it on a trusted local network, never on
the internet.** For accounts or different networks, use the [relay](#the-relay).

<!-- example: relay/socket-server -->
```ts
import { createSocketHub } from 'gesture-os/server'

const hub = createSocketHub({ maxPeers: 8, rate: { messages: 120, perMs: 1000 } })

// wss = new WebSocketServer({ port: 9400 }), from the `ws` package: the hub opens no port
wss.on('connection', (ws, req) => {
  const room = new URL(req.url, 'http://x').searchParams.get('room') ?? undefined
  hub.accept(ws, { room })                                 // the server's room wins over the client's
})
```
<!-- /example -->

<!-- example: relay/socket-page -->
```ts
import { socketTransport } from 'gesture-os/transport'

const link = socketTransport('ws://192.168.1.20:9400/?room=lounge', { room: 'lounge', self: { name: 'Controller' } })

link.on('app:pad', (msg) => move(msg.body))
link.send({ channel: 'app:pad', type: 'axis', body: { x: 0.2, y: -0.5 } })   // false while not open: nothing is queued
```
<!-- /example -->

- **Who is in**: every peer of a hub is `own`, so [handoff](handoff.md) accepts its transfers by default. On a network you do
  not trust, give `createHandoff` your own `accept`, or do not use the link.
- **Rooms**: `room` (default `default`); the one given to `accept(socket, { room })` wins over the client's.
- **Ids**: the hub assigns each socket an id at `hello` and stamps `from` itself. After a lost connection the screen comes
  back with a **new id**, an empty peer list, then the real one.
- **Not open means not sent**: `send()` returns `false` while `connecting` and nothing is queued. One sender's order is kept.
- **Refused or ignored**: a full room (16) closes with 4001 and the client retries. A malformed, oversized or over-rate
  message is ignored. A socket with more than `maxBuffered` waiting gets no envelope until it catches up (it is still told who is there). Nothing caps the
  number of rooms or of sockets that never say hello: cap connections in your server.
- **Silent drops** (Wi-Fi out of range) are noticed only when the OS closes the socket, which can take minutes. Your
  server's pings (`ws` has them) shorten that on the hub's side only.
- A page served over `https` cannot open `ws://` to another machine: use `wss://` from your own server.

`accept` takes any object with `send`, `close`, `addEventListener` and `readyState` (`SocketLike`), a `ws` socket or a server
`WebSocket`; a callback-style server needs a few lines to give it that shape (only `ws` was run). A runnable page is in
[`examples/socket/`](../examples/socket/); the wire format is in [SPEC.md](../SPEC.md).

### Direct path

A trip through the server is fine for a transfer and slow for a live preview or cursors. `directTransport` wraps a transport
and tries a WebRTC data channel to each other screen; the relay carries the introduction (reserved channel `signal`). When it
cannot open, everything stays on the relay.

<!-- example: relay/direct -->
```ts
import { directTransport, relayTransport } from 'gesture-os/transport'

const relay = relayTransport('/api/gos', { name: 'Kitchen tablet' })   // keep it: the bridges are here
const link = directTransport(relay)                                    // a Transport like the others

link.onRoute((peerId, route) => console.log(peerId, route))            // 'direct' | 'relay'
link.onPeers((peers) => console.log(peers.map((p) => [p.name, link.route(p.id)])))
```
<!-- /example -->

| | Behaviour |
| --- | --- |
| Goes direct | an addressed message whose peer's channel is open, on an allowed channel (`channels`), of at most `maxDirectBytes` (60 KiB); else the relay. `on(channel)` hears each message once; `signal` is never delivered and `send` refuses it |
| Broadcast | one relay message while no peer is direct; then direct to those, addressed through the relay to the rest; each screen gets it once |
| Who is tried | `kinds`, default `['own']`; add `'bridge'` for guests. The smaller id offers |
| `iceServers` | default `[]`: host candidates only, so same network. Add `{ urls: 'stun:…' }` for two home routers. No TURN: the relay is the fallback |
| Failure | not open after `connectTimeoutMs` (8 s): relay, retry after `retryMs` (30 s). A closed channel or departed peer falls back at once |
| Relay drop | channels stay up while the relay resumes; a new id restarts them. `close()` closes channels and relay |
| Order | kept per route; two messages sent around a route change can swap. Number your messages if it matters |
| Size | the wrapped transport's `maxBytes`, on both routes |
| No `RTCPeerConnection` | `base` unchanged (pass one in tests) |

Try it: `node examples/relay/server.mjs`, then open `http://127.0.0.1:8787/direct/?account=ann` in two tabs, or
`node scripts/check-direct.mjs` (headless Chromium with Playwright, after `npm run build`), which opens two pages of
[`examples/direct/`](../examples/direct/).

### Your own transport

`createTransportBase` does the envelopes, the listeners and the recipient rules; you give it a way to post and feed it what
arrives.

<!-- example: relay/own-transport -->
```ts
import { createTransportBase } from 'gesture-os/transport'

// Two ends of a MessagePort (two frames, a worker): `post` carries an envelope, `receive` takes one in
const base = createTransportBase({
  self: { id: 'frame-a', name: 'Frame A', kind: 'own' },
  post: (envelope) => { port.postMessage(envelope); return true },
})
port.onmessage = (e) => base.receive(e.data)               // bad, own or misaddressed envelopes are ignored
base.setPeers([{ id: otherId, name: 'Frame B', kind: 'own' }])   // you say who is there

export const link = base.transport                         // hand this to createPresence or createHandoff
```
<!-- /example -->

`post` receives a `WireEnvelope` whose `to` may be an array of two or more ids: deliver to each and give each its own id.
`cleanRecipients(to, selfId)` is the rule behind it. `setSelfId` is for a server that names the peers.

## Complete example

The server with login, origin check, proxy address, stats and clean shutdown:

<!-- example: relay/complete -->
```ts
// Server
import { createServer } from 'node:http'
import { createRelay } from 'gesture-os/server'

const relay = createRelay({
  authenticate: async (req) => {
    if (req.headers.origin && req.headers.origin !== 'https://app.example') return null
    const session = await sessionOf(req)
    return session ? { account: session.accountId, user: session.displayName } : null
  },
  address: (req) => {                                       // behind a reverse proxy that sets X-Real-IP
    const ip = req.headers['x-real-ip']
    return typeof ip === 'string' ? ip : undefined
  },
})
const mount = relay.http('/api/gos')

const server = createServer((req, res) => {
  if (req.url === '/api/gos-stats') return res.end(JSON.stringify(relay.core.stats()))   // keep it private
  if (!mount(req, res)) res.writeHead(404).end()
})
server.listen(8080)

process.once('SIGTERM', () => { relay.close(); server.close() })    // ends every stream; clients reconnect
```
<!-- /example -->

The page: a direct path when possible, the peer list, sending to one screen, and connecting a guest by code.

<!-- example: relay/complete-page -->
```ts
// Page
import { directTransport, relayTransport } from 'gesture-os/transport'
import { bridgeLink, readBridgeCode } from 'gesture-os/handoff'

const relay = relayTransport('/api/gos', { name: localStorage.screenName ?? 'Screen' })
const link = directTransport(relay)                          // direct between screens when the network allows

link.onStatus((s) => { status.textContent = s })
link.onPeers((peers) => {
  list.replaceChildren(...peers.map((p) => {
    const item = document.createElement('li')
    item.textContent = p.kind === 'bridge' ? `${p.user ?? p.name} (guest)` : p.name
    item.onclick = () => link.send({ channel: 'app:notes', type: 'add', to: p.id, body: { text: 'For you' } })
    return item
  }))
})
link.on('app:notes', (msg) => show(msg.body))

relay.bridge.on('request', async ({ id, from }) => {
  if (await ask(`${from.user ?? from.name} wants to connect`)) await relay.bridge.accept(id)
  else await relay.bridge.decline(id)
})
codeButton.onclick = async () => {
  const r = await relay.bridge.offer()
  showCode(r.ok ? `${r.code} ${bridgeLink(location.href, r.code)}` : `No code: ${r.reason}`)
}
codeInput.onchange = async () => {
  const code = readBridgeCode(codeInput.value)
  if (code) await relay.bridge.join(code)
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const relay = relayTransport('/api/gos', { name: localStorage.screenName ?? 'Screen' })
const link = directTransport(relay)
const peers = shallowRef<readonly Peer[]>([])
const status = shallowRef<TransportStatus>(link.status)
const bridging = shallowRef(false)

link.onPeers((p) => { peers.value = p })
link.onStatus((s) => { status.value = s })
link.on('app:notes', (msg) => show(msg.body))
onUnmounted(() => link.close())

const send = (to: string) => link.send({ channel: 'app:notes', type: 'add', to, body: { text: 'For you' } })
const linkBase = location.href.split('#')[0]
</script>

<template>
  <p>{{ status }}</p>
  <ul>
    <li v-for="p in peers" :key="p.id">
      <button type="button" @click="send(p.id)">{{ p.kind === 'bridge' ? `${p.user ?? p.name} (guest)` : p.name }}</button>
    </li>
  </ul>
  <button type="button" @click="bridging = true">Connect another account</button>
  <MBridgeDialog v-model="bridging" :bridge="relay.bridge" :link-base="linkBase" />
  <MBridgeRequests :bridge="relay.bridge" />
  <MBridgeMark :bridge="relay.bridge" />
</template>
```

</details>
<!-- /example -->

## With Mastok

[Mastok](https://mastok.gesture-os.com/) draws the bridge screens; it opens no connection.

| Component (`mastok/handoff`) | What it draws |
| --- | --- |
| [`MBridgePanel`, `MBridgeDialog`](https://mastok.gesture-os.com/) | Getting and typing a code, a slot for the QR, the nearby switch and list |
| [`MBridgeRequests`](https://mastok.gesture-os.com/) | The Accept / Decline card |
| [`MBridgeMark`](https://mastok.gesture-os.com/) | The mark while a bridge is open, and closing it |

The transport, the server, the login, the QR drawing and the peer list stay yours.

## Reference

### `Transport`

| Member | Description |
| --- | --- |
| `self` | my `Peer` `{ id, name, kind: 'own' \| 'bridge', meta?, user? }` |
| `status` | `connecting`, `open` or `closed` |
| `peers()` | the reachable peers |
| `send({ channel, type, to?, body? })` | `boolean`; never throws |
| `on(channel, fn)` | envelopes `{ v: 1, channel, type, from, to?, body, t }`; `'*'` for all; returns unsubscribe |
| `onPeers(fn)`, `onStatus(fn)` | changes; return unsubscribe |
| `update({ name, meta })` | what others see |
| `maxBytes?` | the largest message |
| `close()` | leave |

### Client options

| Function | Options (default) |
| --- | --- |
| `broadcastTransport` | `name`, `id`, `meta`, `channel` (`'gesture-os'`), `heartbeatMs` (2000), `timeoutMs` (3 × heartbeat), `BroadcastChannel`, `window`, `now`, `setInterval`, `clearInterval`. Without BroadcastChannel the status is `closed`. Every tab is `own` |
| `relayTransport(url)` | `name` (`'device'`), `device` (random, kept in `sessionStorage`; also tells a reload from a new screen), `meta`, `headers`, `retryMs` (1000, doubling to 15 s), `maxBytes`, `leaveOnPageHide` (true), `fetch`, `EventSource`, `now`, `setTimer`, `clearTimer`. Throws without `fetch` and `EventSource` |
| `socketTransport(url)` | `self` (name `'screen'`; `id` and `kind` ignored), `room` (`'default'`; invalid throws), `socket(url)`, `retryMs` (list, 500, 1000, 2000, 5000), `maxBytes`, `now`, `setTimer`, `clearTimer`. Throws without a `WebSocket` |
| `directTransport(base)` | `kinds` (`['own']`), `channels` (all; list or test), `iceServers` (`[]`), `maxDirectBytes` (60 KiB), `connectTimeoutMs` (8000), `retryMs` (30000), `RTCPeerConnection`, `now`, `setTimer`, `clearTimer` |
| `createMemoryHub` | `manual`, `maxBytes`, `drop(envelope, to)`, `now`; `join({ name, id?, account?, meta? })` (duplicate id throws), `bridge(a, b, open)`, `flush()`, `pending`, `size` |

A `replaced` stream (the same device connected elsewhere) closes a `relayTransport` whose `device` you chose; otherwise it
takes a new device id.

`directTransport` adds `route(peerId)`, `routes()`, `onRoute(fn)`.

### Bridge client (`relayTransport(...).bridge`)

| Call | Gives |
| --- | --- |
| `offer()` | `{ ok: true, code, expires }` or `{ ok: false, reason }` |
| `join(code)`, `ask(handle)` | `{ ok: true, id }` or `{ ok: false, reason }` |
| `nearby()` | `[{ handle, name }]` |
| `accept(id)`, `decline(id)`, `close(peerId)` | `true` when done |
| `setNearby(on)` | nothing; sent again after a reconnection |
| `canNearby()` | `false` when nearby cannot work for this connection |
| `requests()`, `open()` | waiting requests `{ id, from: { name, meta?, user? }, t }`; bridge peers |
| `on(type, fn)` | returns unsubscribe |

| `reason` | Meaning |
| --- | --- |
| `unknown` | wrong or expired code or handle, or nothing to answer |
| `rate` | too many attempts |
| `own` | the code is of your own account |
| `already` | already bridged |
| `busy` | that screen has too many requests |
| `limit` | too many requests or bridges here |
| `closed` / `offline` | not connected / the call did not reach the relay |
| `invalid` | not a valid input |

| Event | Payload | When |
| --- | --- | --- |
| `request` | `{ id, from, t }` | someone asks me |
| `opened` | `{ peer }` | a bridge opens |
| `closed` | `{ peer, reason: 'closed' \| 'left' \| 'idle' }` | it ends |
| `declined`, `expired` | `{ id }` | my request was refused or ran out |
| `nearby` | `{ available }` | `canNearby()` changed |

`bridgeLink(url, code)` and `readBridgeCode(text)` (`gesture-os/handoff`) make and read the link;
`normalizeBridgeCode`, `BRIDGE_CODE_ALPHABET`, `BRIDGE_CODE_LENGTH` are in `gesture-os/transport`.

### Server

| `createRelay(options)` | Default |
| --- | --- |
| `authenticate(req)` → `Who \| null` (may be async), required | — |
| `core` | one is created |
| `heartbeatMs` | 15000 |
| `maxBytes`, `resumeMs` (used only when it creates the core) | 256 KiB, 10000 |
| `address(req)` | `req.socket.remoteAddress` |

`Who` is `{ account, device?, name?, meta?, user? }` (`account` non-empty; `device` at most 128 characters). It returns
`{ core, http(basePath), close() }`; `http` gives `(req, res, next?) => boolean` and also reads `originalUrl` (Express) and a
`req.body` already parsed. `normalizeAddress` is exported.

| Route under the base | Answers |
| --- | --- |
| `GET /events` (`device`, `name`, `meta` ≤ 2000, `resume`) | the stream |
| `POST /send`, `/update`, `/leave`, `/bridge/{offer,join,nearby,ask,accept,decline,close}` | JSON only (else 415, which forces a CORS preflight) |

| Status | Cause |
| --- | --- |
| 401, 500 | `authenticate` returned null, threw |
| 400, 413, 429 | invalid, too big, rate or device limit |
| 404 | unknown route, unreachable peer, unknown code |
| 405, 415 | method, content type |
| 409 | stream not open (the client rejoins), or bridge `closed`, `own`, `already`, `busy` |

| `createRelayCore(options)` | Default |
| --- | --- |
| `maxBytes`, `maxDevicesPerAccount`, `rate` | 256 KiB, 32, `{ messages: 120, perMs: 1000 }` |
| `resumeMs` (negative throws), `resumeQueue` | 10000, `{ messages: 256, bytes: 4 × maxBytes }` |
| `bridge`, `now` | see below |

The core is the relay without HTTP, for tests or another adapter: `connect({ account, device, name, meta?, address?, user?, resume? }, sink)`
→ a connection (`self`, `resumed`, `nearbyAvailable`, `peers()`, `send`, `update`, `bridge`, `ready()`, `detach()`,
`close()`), `bridge(a, b, open)`, `bridges()`, `sweep()`, `stats()` (`accounts`, `devices`, `detached`, `bridges`, `codes`,
`requests`), `close()`, `maxBytes`, `resumeMs`. It has no timer: call `sweep()` for expiries (the HTTP adapter does on each
heartbeat). `MAX_NAME`, `MAX_META_BYTES`, `cleanUser`, `isValidName` and `isValidMeta` are exported.

Bridge options go in `createRelayCore({ bridge })`, then `createRelay({ core, authenticate })`:

| Key | Default | | Key | Default |
| --- | --- | --- | --- | --- |
| `codeMs` | 5 min | | `attempts` (join and ask) | 5 per minute |
| `requestMs` | 60 s | | `listings` | 20 per minute |
| `handleMs` | 5 min | | `maxRequests` waiting on one screen | 8 |
| `idleMs` | 10 min | | `maxOutgoing` waiting from one screen | 4 |
| `maxNearby` per list | 20 | | `maxBridges` per screen | 8 |

Attempt budgets are kept per device across reconnections. A bridge opened with `core.bridge()` never idles out.

| `createSocketHub(options)` | Default |
| --- | --- |
| `maxPeers`, `maxBytes`, `maxBuffered` | 16, 256 KiB, 1 MiB |
| `rate` | none |
| `now`, `newId` | |

It returns `{ accept(socket, { room? }) → remove, rooms() → { room, peers }[], close() }`. A bad forced room closes with 1008
(it never falls back to the client's); so does a bad room from a client. `SOCKET_CLOSE`: 4001 room full, 4002 hub closed,
4003 unsupported protocol (the client then stays closed). `SOCKET_PROTOCOL` is `gos: 1`. A room name is 1 to 64 of letters,
digits, `_ - . :` (`isSocketRoom`); a name is cut at 80 characters and meta at 2048 bytes.

Other exports: `CHANNEL_HANDOFF`, `CHANNEL_PRESENCE`, `APP_CHANNEL_PREFIX`, `DEFAULT_MAX_BYTES`, `MAX_RECIPIENTS`,
`MAX_USER`, `isEnvelope`, `isPeer`, `isUserLabel`, `newPeerId`, `cleanRecipients`; types `Transport`, `Peer`, `Envelope`,
`Outgoing`, `WireEnvelope`, `TransportStatus`.

Module page: [gesture-os.com/docs](https://gesture-os.com/docs/#/relay) · [API](api.md#gesture-osrelay)

## Rules and limits

- The relay routes only inside an account, or across a bridge the two screens agreed to (or the server opened). Peer ids are
  random per connection, and `from` is stamped by the server.
- Bodies are opaque to it: not read, logged or kept. Confidentiality between screens is your app's, and the traffic is as
  private as your HTTPS. Names and meta are shown to the other screens of the account.
- Size, rate and device limits bound what one client can cost.
- Delivery is at most once; a resumed stream replays only what was not yet written to the old one.
- It is one process with its state in memory: several instances or a restart split the screens into islands. A shared store
  is not built. Clients reconnect by themselves.
- The socket hub has no accounts, tokens, TLS, resume, bridges or heartbeat.

---

<div align="center">

[← Presence](presence.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Testing →](testing.md)

</div>
