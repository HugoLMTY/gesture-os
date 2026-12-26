<div align="center">

<img src="media/brand/icons/relay.svg" width="72" alt="" />

# Relay

**Screens of one account, on different networks, find each other and exchange small JSON messages through your own server.**

<code>import { createRelay } from 'gesture-os/server'  ·  import { relayTransport, directTransport } from 'gesture-os/transport'</code>

[Transports](#transports) · [The relay](#the-relay) · [Short drops](#short-drops) · [Limits](#limits) · [Security](#security) · [Bridges](#bridges) · [Direct path](#direct-path) · [API](api.md#gesture-osrelay)

</div>

---

Screens signed in to the same account, on different networks, see each other and exchange small JSON messages
([handoff](handoff.md), [presence](presence.md), your own `app:<name>` channels) in near real time. The relay is the piece you add to your own API
server to make that work, on any host that can keep a response open. It is **not** a hosted service, not an account
system (your app authenticates each request), not storage (it keeps no message, and never reads a body), and not
WebRTC or WebSocket (it is plain HTTP: Server-Sent Events down, POST up).

## Transports

Every protocol of the library (handoff, presence, an app's own channel) talks through one interface, `Transport`
(`gesture-os/transport`, re-exported by `gesture-os/handoff` and `gesture-os/presence`): `self`, `status`, `peers()`,
`send(msg)`, `on(channel, fn)`, `onPeers`, `onStatus`, `update`, `close` and `maxBytes`. A message is an `Envelope` on a
channel: `handoff`, `presence`, or `app:<name>` for your own. GestureOS does no networking on its own: the transports are opt-in.

| Transport | Link | Use |
| --- | --- | --- |
| `createMemoryHub()` | in-process, with accounts and bridges | tests, demos and `createSimulation` |
| `broadcastTransport({ name })` | the tabs and windows of one browser, over BroadcastChannel: hello, heartbeat and bye (a tab that crashes disappears after the timeout) | several windows of one app |
| `relayTransport(url, { name?, device?, meta?, headers?, retryMs? })` | one event stream down, POST up, to a [relay](#the-relay) | screens on other devices |
| `socketTransport(url, { self?, room?, socket?, retryMs? })` | a WebSocket to a [socket hub](#socket-link) | a controller or screen on the same local network, 30 to 60 messages a second |
| `directTransport(base, options?)` | a WebRTC data channel per peer, introduced through the relay | live traffic between screens, see [Direct path](#direct-path) |

Server code imports from `gesture-os/server` (`createRelay`, `createSocketHub`), the page from `gesture-os/transport`; the former paths (`gesture-os/relay`, and `createSocketHub` from `gesture-os/transport`) still work.

`createTransportBase` is what a transport of your own is built on (`TransportBase.setSelfId(id)` is for those whose server names the peer).

### Socket link

`socketTransport` and `createSocketHub` are the transport for **fast local links**: a controller sending 30 to 60 messages a
second to a screen on the home network. The relay is built for accounts across networks (events down, POST up, 120 messages a
second); this one is a plain WebSocket and a hub you run yourself. **It has no accounts, no tokens and no resume: whoever can reach the
port joins the room and reads everything in it. Keep it on a trusted local network, never expose it to the internet**; when
the screens belong to accounts or sit on different networks, use the [relay](#the-relay).

```ts
// Server (Node, with `ws`): the hub takes sockets, it opens no port. The three marked lines are all the glue.
import { WebSocketServer } from 'ws'
import { createSocketHub } from 'gesture-os/server'
const hub = createSocketHub({ maxPeers: 8, rate: { messages: 120, perMs: 1000 } })                // 1
const wss = new WebSocketServer({ port: 9400 })
wss.on('connection', (ws, req) => hub.accept(ws, { room: new URL(req.url, 'http://x').searchParams.get('room') ?? undefined }))   // 2

// Page: a normal Transport.
import { socketTransport } from 'gesture-os/transport'
const link = socketTransport('ws://192.168.1.20:9400/?room=salon', { room: 'salon', self: { name: 'Controller' } })   // 3
link.on('app:pad', (m) => move(m.body))
link.send({ channel: 'app:pad', type: 'axis', body: { x: 0.2, y: -0.5 } })
```

`accept` takes any object with `send`, `close`, `addEventListener` and `readyState` (`SocketLike`): a `ws` socket as above, or a
standard `WebSocket` on the server side. A server that hands you callbacks instead of such an object needs a few lines that
give it this shape. Only `ws` on Node was run (the example).

- **Who is in**: every peer of a hub is `own`. `createHandoff` accepts transfers from `own` peers by default, and `presence`
  lists them: anybody who reaches the port can send a view to your screens and see what the room shares. On a network you do
  not fully trust, do not use this link, or give `createHandoff` your own `accept`.
- **Rooms**: screens meet inside a room (`room`, default `default`); the server may decide the room itself with `accept(socket, { room })`, which then wins over the client's.
- **Ids and peers**: the hub gives each socket an id at its `hello` and tells everybody the list at every arrival, departure and rename; `from` is always the hub's id for the sender, whatever the client writes. After a lost connection the screen comes back with a **new id** and an empty peer list, then the real one.
- **Not open means not sent**: while `connecting`, `send()` returns false and nothing is queued (a stale stick position is worse than a lost one). Ordering of one sender's messages is kept.
- **Limits**: a room holds `maxPeers` screens (16); a full room is refused with close code 4001 (the client keeps retrying). A message that is malformed, over `maxBytes` or over `rate` is ignored, the socket stays. A socket whose `bufferedAmount` is over `maxBuffered` gets no envelope until it catches up (it is still told who is there). The hub has no limit on the number of rooms or of sockets that have not said hello: cap connections in your server if that matters. The wire messages, close codes and the version (`gos: 1`) are in [SPEC.md](../SPEC.md).
- **Not there**: accounts, tokens, TLS, resume, bridges, and a heartbeat. A page served over `https` cannot open `ws://` to another machine (the browser refuses it): such a page needs `wss://` from your own server. A silent drop (Wi-Fi out of range, the hub's machine unplugged) is noticed only when the operating system closes the socket, which can take minutes: until then the page still says `open` and the hub still lists the screen. Your server's ping frames (for example `ws`'s) shorten that on the hub's side; nothing does on the page's side yet. A runnable page is in [`examples/socket/`](../examples/socket/).

### Sending to several chosen peers

`send({ channel, type, to, body })` takes `to` as one peer id, absent (every reachable peer),
or an array of ids (`to?: string | readonly string[]`): exactly those peers, **as one message** (one envelope for the size limit,
one for the relay's rate limits, not one per recipient). In an array duplicates and this screen's own id are dropped, every id
must be a non-empty string, and there are at most `MAX_RECIPIENTS` (64). An array that is empty once cleaned, or too long, makes
`send()` return `false` and sends nothing: it never falls back to a broadcast. A one-element array is the string form. Ids that
are unknown or not reachable are skipped; when none is reachable `send()` answers as for an unknown single `to`. Each recipient
receives an envelope whose `to` is **its own id**: the other recipients are not disclosed to it, and `Envelope.to` stays
`string | undefined` for handlers. All the transports do it (the memory hub, `broadcastTransport`, `relayTransport` and the relay,
`directTransport`, which sends direct to the listed peers that have an open channel and the rest in one message through its base).
`cleanRecipients(to, selfId)` and `WireEnvelope` are exported for whoever writes a transport (`createTransportBase`'s `post`
now gets a `WireEnvelope`, whose `to` may be an array of two or more ids).
## The relay

```js
import { createServer } from 'node:http'
import { createRelay } from 'gesture-os/server'

const relay = createRelay({
  // Called for every request. Return who it is, or null for a 401. Only `account` is required.
  // `user` is optional: the display name of the account's holder, vouched by your server (see [Who is asking](#who-is-asking)).
  authenticate: async (req) => { const user = await mySession(req); return user ? { account: user.id, user: user.displayName } : null },
})
const mount = relay.http('/api/gos')                 // bare node:http, or app.use(mount) in Express / Connect
createServer((req, res) => { if (!mount(req, res)) myOtherRoutes(req, res) }).listen(8080)
```

In the page, on the same origin so the session cookie goes along:

```js
import { relayTransport } from 'gesture-os/transport'
const link = relayTransport('/api/gos', { name: 'Living-room tablet', meta: { width: innerWidth } })
link.onPeers((peers) => console.log(peers.map((p) => p.name)))
link.send({ channel: 'app:notes', type: 'opened', body: { id: 42 } })
```

`link` is a normal `Transport` (same as the in-memory hub): `peers()`, `send`, `on(channel)`, `onStatus`, `update`,
`close`, and `maxBytes` (see [Limits](#limits)). It is `connecting` until the server says hello, and again after a lost stream. It then reconnects at once,
and after that with a growing delay (`retryMs`, up to 15 s); the messages sent meanwhile wait in a queue of 64. While the
relay's grace period lasts (see [Short drops](#short-drops)) the peers, the bridges and the incoming requests stay as they were:
`connecting` can come with peers still listed, and a reconnection that the relay recognises puts the status back to `open`
with nothing else to tell. Without a grace period (or when it ends first) the peers are emptied, the bridges end
(`closed`, reason `left`) and the requests `expired`. `close()` tells the relay (`POST /leave`, also on `pagehide`;
`leaveOnPageHide: false` turns that off) so the other screens do not wait.
`EventSource` cannot set headers: authentication rides on cookies, or on a token your app puts in the URL
(`relayTransport('/api/gos?token=...')`; the query string is sent on the stream and on every POST). `headers` adds
headers to the POSTs only. Pass `fetch` and `EventSource` to run it outside a browser or in a test.

Server side, `relay.core` gives `stats()` (`accounts`, `devices`, `detached`, `bridges`, `codes`, `requests`) and
`bridge(peerA, peerB)` to let two screens of different accounts reach each other without asking them (the screens ask
each other with the [bridges](#bridges)); `relay.close()` ends every stream. `createRelayCore` is the same logic without HTTP, for tests or another adapter. Its `core.connect({ account, device, name, meta, address, user })` takes the vouched `user` (cleaned by the exported `cleanUser`), and `connection.nearbyAvailable` tells whether it has an address. The wire protocol is in
[SPEC.md](../SPEC.md).

## Short drops

A phone sleeps, Wi-Fi blips, a proxy closes an idle stream: the stream is lost without the screen having
left. For `resumeMs` (default 10 s; `createRelay({ resumeMs })`, 0 turns it off) the relay keeps that screen as it
was: same peer id, still in the other screens' lists (they notice nothing), same bridges, pending requests and `nearby`
flag. What was sent to it meanwhile (messages and bridge events, up to 256 items and 4 times `maxBytes`) is queued and
delivered, in order, right after its `hello`. When the same account and device connects again in time, it resumes
(`hello.resumed`); past the limit or after the queue overflows the screen is dropped as if it had left (the others are
told, its bridges end with `left`) and the next connection is a new screen. The client takes the server's value
(`hello.resume`). Only a stream that ended without a `POST /leave` is kept: `transport.close()` and a `pagehide` leave at
once. A message that the server had already written to the dead stream is lost, as before: a protocol that needs
delivery acknowledges. The relay cannot tell a stale stream from a live one before its own write fails (up to a heartbeat), and a screen
usually notices first (a phone wakes up, its `EventSource` errors and reconnects at once). So the client offers the peer id
it was given as `resume=<peer id>` on every reconnection (never on the first connection, and not once it forgot the state):
when the relay still holds the old stream as attached and the id is that screen's, it resumes in place (same id and
bridges, `hello.resumed`) and ends the old response (`closed`, `resumed`). What it had written to the dead stream is lost
(no queue in this case: at-most-once). The id is not a credential: other screens know it, and it only chooses between "same
screen" and "another screen, replace it" for a connection that is already authenticated for that account and device. Without
a matching id (a duplicated tab with a copied device id, for example) an attached stream is replaced and the new screen has a new id.

## Limits

A message is at most 256 KiB once serialized (`maxBytes`), and 120 messages per second per device
(`rate`; a message to several peers counts once); an account has at most 32 devices (`maxDevicesPerAccount`). Over them the message is refused (413, 429).
A name is at most 200 characters, a meta at most 4096 bytes.

*Message size.* `createRelay({ maxBytes })` raises or lowers the limit, and the client follows it: the relay announces it in
every `hello` and `link.maxBytes` (an optional member of `Transport`; the memory hub's, the broadcast one's and
`directTransport`'s have it too) becomes that value, so a message over it makes `send()` return `false` on the client
instead of failing at the server. `relayTransport(url, { maxBytes })` can only lower it: the limit is the smaller of the
option and the relay's value (before the first `hello` it is the option, else 256 KiB; a relay that does not announce one
leaves the option or the default). **What is measured** is the whole envelope as JSON text
(`JSON.stringify({ v, channel, type, from, to?, body, t })`), not the `body`: the envelope costs about 100 characters plus the
channel and type names (and a 36-character id more per addressed peer: all of them when `to` is an array, up to 64), and the body's own JSON escapes (quotes, newlines) count.
The client counts characters (`.length`), the relay counts UTF-8 bytes: for text that is not ASCII a character can cost up to 3.
So to refuse a content with a clear message before sending, keep a margin:
`JSON.stringify(body).length + 1024 > link.maxBytes` (and 3 times the characters for non-ASCII text). Two things outside the relay
can still refuse a bigger message: a body parser mounted before `relay.http()` has its own cap (Express' `json()` defaults to 100 kB; it
must allow `maxBytes` plus 1 KiB, the wrapper of the POST), and the reverse proxy's. A stream whose unsent output passes 8 MiB is cut, so keep
`maxBytes` well under that. `directTransport` uses the wrapped transport's limit for what it receives and for what it sends on both routes.

## What the host must allow

One long-lived response per open screen: no short request timeout, no response
buffering (the relay sets `Cache-Control: no-store` and `X-Accel-Buffering: no`; with another proxy, turn buffering
off for the path), and enough open connections. Platforms that kill a request after seconds (some serverless
functions) cannot host it. A heartbeat comment every 15 s (`heartbeatMs`) keeps idle streams alive.

## Who the account is (`user`)

`authenticate` may also return `user`, the display name of the account's holder ("Ann") as
your server vouches for it. It is optional and absent by default. The relay stamps it as `Peer.user` on every peer it describes
(the account's own screens, and bridge peers) and as `from.user` of a bridge request, and **never takes it from a client**
(query string, `/update`, `meta`): only your server knows who an account is. It is cleaned (control characters removed, trimmed) and
ignored, without an error, when it is not a string, is empty or is over 80 characters. It is read again at each connection, so a
screen that resumes after a short drop takes the label of its new `authenticate` call, and the others are told if it changed.
`nearby()` does not disclose it (a nearby entry stays `{ handle, name }`). On other transports `Peer.user` is absent.

## Security


- Authenticate every request in `authenticate`, on the stream and on the POSTs; the relay trusts it entirely. Check the
  `Origin` header there if the API accepts cookies from other sites: a page elsewhere could open a stream as the user.
- The relay routes only inside an account, or across a bridge that the two screens agreed to (or that the server opened). A peer id is random per
  connection and cannot be guessed, and `from` is stamped by the server, never taken from the client.
- `Peer.user` is a label to show people, vouched by the relay for the asked person's eyes: it is not proof of anything in the
  browser, and a client cannot set it.
- Bodies are opaque to it: it does not read, log or keep them. Any confidentiality between screens is the app's (the
  traffic is as private as your HTTPS). Names and meta are shown to the other screens of the account.
- Size, rate and device limits bound what one client can cost.
- It is one process with its state in memory. Several instances (or a restart) split the screens into islands: they
  need a shared store, which is not built yet. Clients reconnect by themselves after a restart.

Try it: `npm run build`, then `node examples/relay/server.mjs` (a fake authentication, for the example only).

## Bridges

A bridge is a temporary link between **two screens that do not share an account**: a guest's phone and your wall
display, two colleagues' laptops. It opens only after the person on the receiving side accepts. While it is open, each
screen appears among the other's targets (`kind: 'bridge'`) and either can send to the other, so a handoff goes both ways
(see [Handoff](handoff.md)). It links those two screens and nothing else: neither sees the other account's other devices, and
envelopes reach only peers that reach each other. It is a mark you draw (`bridge.open()` and the `opened` / `closed`
events tell when), because the person should always see that a stranger's screen is connected.

A bridge does not put the other screen into a presence session: presence (and the shared document) talks only to its `audience`,
by default the account's own screens, so both sides must name each other there (see [Presence › Who is in a session](presence.md#who-is-in-a-session)).

There are two ways to ask. Nothing travels between the screens before the acceptance.

### By code (or QR)

 The screen that wants to be reached asks for a short code and shows it; the other types or scans it.

```js
// Screen A (the one that wants to be reached)
const link = relayTransport('/api/gos', { name: 'Wall display' })
const offer = await link.bridge.offer()                       // { ok: true, code: 'K7M2QX', expires }
show(offer.code)                                              // as text, or as a QR of bridgeLink(location.href, offer.code)
link.bridge.on('request', ({ id, from }) => ask(`${from.user ?? from.name} wants to connect`, (yes) => yes ? link.bridge.accept(id) : link.bridge.decline(id)))

// Screen B (another account)
import { readBridgeCode } from 'gesture-os/handoff'
const code = readBridgeCode(typed)                            // tolerant: 'k7m 2qx', a pasted link, a scanned QR
const r = code && await other.bridge.join(code)               // { ok: true, id } or { ok: false, reason }
other.bridge.on('opened', ({ peer }) => showBridgeMark(peer.name))
other.bridge.on('declined', () => say('They said no'))
```

A code has 6 characters from an alphabet without `0 O 1 I L`, lives 5 minutes, and a screen has one at a time (a new
`offer()` replaces it). It works once: when someone joins with it, it is gone, and if that person is declined the screen
offers a new one. Case, spaces and dashes do not matter. A wrong or expired code only ever answers `unknown`, and a screen
may try 5 times a minute (`attempts`): the asker learns nothing about a code's owner before the acceptance, and the owner
sees only the asker's name and meta, and the `user` the relay vouches for ([Who is asking](#who-is-asking)).

### Who is asking

`from.name` is what the asking screen says about itself ("Chrome on Mac"), which anybody can type. When your
`authenticate` returns a `user`, the request also carries `from.user`, the name of the asker's account as your server knows it, and
the peers of an open bridge carry `peer.user`. The person who accepts can then be shown "Ann is asking" or "Project of Ann", and the
screen name as a detail. Show it as what it is: a label your server stamped, never something the client chose. It is absent when
your server gave none, so keep the fallback to `from.name`. It appears only in the request and in the bridge's peers, never in `nearby()`:
a stranger on the same network learns nothing more than a screen name.

### Nearby

 A screen that turned on "visible nearby" can be listed by the screens that reach the relay through the same
public address. The asker picks one; that screen sees who is asking and accepts or declines.

```js
tv.bridge.setNearby(true)                                     // off by default; follows the screen across reconnections
const near = await phone.bridge.nearby()                      // [{ handle, name }]: other accounts, flag on, same address
const r = await phone.bridge.ask(near[0].handle)              // the TV is told: request { id, from: { name, user? } }
```

Nearby may be unavailable for a connection (the relay has no usable address for it, see [Behind a reverse proxy](#behind-a-reverse-proxy)). The relay's `hello` says so and the client
exposes it: `bridge.canNearby()` is `true` until a `hello` says otherwise (a relay that does not say, an older one, behaves as before) and the bridge
event `nearby` (`{ type: 'nearby', available }`) fires when it changes, so a UI hides a switch that would do nothing.
`setNearby(true)` while it is unavailable is harmless (the flag is sent, and nothing ever lists the screen).

```js
phone.bridge.on('nearby', ({ available }) => nearbySwitch.hidden = !available)
nearbySwitch.hidden = !phone.bridge.canNearby()
```

What "nearby" can and cannot prove: the relay groups screens by the address their requests come from. That is usually
one home network, but also a whole office, a campus, a mobile carrier's shared address or a VPN, and it can be wrong the
other way (a phone on mobile data and a TV on Wi-Fi). So it is only a hint to **propose** a bridge, never a reason to open
one: the acceptance is what opens it, and the list shows names only. A `handle` is opaque, belongs to the asker, works
once and for a few minutes. `nearby()` is rate limited too, and a screen with no known address is listed nowhere.

### Behind a reverse proxy

 the address of every request is the proxy's, and everyone would be "nearby". Pass a function that
reads the header your proxy sets and that you trust (only that one; a client can send any other), or `() => undefined` to
switch nearby off for that connection (its `hello` then says `nearby: false`, which is also what an address that cannot be read gives):

```js
createRelay({ authenticate, address: (req) => req.headers['x-real-ip'] })   // default: req.socket.remoteAddress
```

IPv4-mapped IPv6 (`::ffff:1.2.3.4`) becomes IPv4, and other IPv6 addresses are reduced to their /64, because a home gives
each device its own full address.

### The bridge client

`relayTransport(...).bridge`:

| call | gives |
|---|---|
| `offer()` | `{ ok: true, code, expires }` or `{ ok: false, reason }` |
| `join(code)` | `{ ok: true, id }` or `{ ok: false, reason }` (`unknown`, `rate`, `own`, `already`, `busy`, `limit`, `closed`, `offline`, `invalid`) |
| `nearby()` / `ask(handle)` | `[{ handle, name }]` / as `join` |
| `accept(id)` / `decline(id)` / `close(peerId)` | `true` when done |
| `setNearby(on)` | nothing; the flag is sent and sent again after a reconnection |
| `canNearby()` | `false` when the relay said "nearby" does not work for this connection (`true` until then) |
| `requests()` / `open()` | the requests waiting for my answer `{ id, from: { name, meta?, user? }, t }` / the bridge peers |
| `on(type, fn)` | `request`, `opened`, `closed` (`reason`: `closed`, `left`, `idle`), `declined`, `expired`, `nearby`; returns unsubscribe |

### Events and the peers list

 Inside a listener of `opened`, the peer **is** in `bridge.open()` and `transport.peers()`; inside a
listener of `closed` it is **not**, and an `onPeers` listener has been called before, once, for that change (the relay's own `peers`
event that follows changes nothing, so it does not call it again). That holds for a bridge closed by either side, a screen that
left, an idle timeout, and the loss of the state after a lost stream (`left`). After `bridge.close(peerId)` resolves `true`, `open()` no
longer has the peer. The client does this itself, whatever the order of the events the relay sent.

### Closing

 Either side closes with `bridge.close(peerId)`; both are told (`closed`, reason `closed`). A bridge also ends
when a screen disconnects (the other side gets reason `left`) and after 10 minutes without an envelope through it
(`idleMs`; any message between the two, either way, counts; reason `idle`). A bridge lives as long as the screen: a
stream that drops and comes back within the grace period (`resumeMs`, 10 s) keeps it, with nothing to tell either side. Past
it, or after `close()`, the screen is gone: both sides get `closed` with reason `left` and the bridge has to be asked
again. While a screen is away the bridge still idles out and can be closed by the other side (the screen is told when it
is back). A request nobody answers expires after 60 s (`expired`, on both sides).

### Bridge limits

`createRelayCore({ bridge: { ... } })`, `createRelay({ core })`): `codeMs` 5 min, `requestMs` 60 s, `handleMs`
5 min, `idleMs` 10 min, `attempts` 5 per minute (join and ask), `listings` 20 per minute, `maxRequests` 8 waiting for one
screen, `maxOutgoing` 4 waiting from one screen, `maxBridges` 8 open per screen, `maxNearby` 20 names per list. The
attempt budget is kept per device across reconnections, and a detached screen keeps its budgets. The core has no timer: `core.sweep()` applies the expiries (the
HTTP adapter calls it on its heartbeat, and the core also applies them when it is used). A bridge opened with
`core.bridge()` on the server does not idle out.

Using a bridge is up to the app: keep the two people informed (a visible mark, a way to disconnect), and decide what the
guest may receive in `serialize`. The relay never reads a body.

## Direct path

Through the relay every message makes a trip to the server and back: fine for a transfer (one message), slow for what
follows a gesture (a live preview at 30 messages a second, cursors). `directTransport` wraps the relay's transport and,
for each other screen, tries to open a WebRTC data channel to it. The relay carries the introduction (offer, answer and
ICE candidates, in the reserved channel `signal`); once the channel is open, the messages between those two screens go
straight across. When it cannot open (another network, a firewall, no WebRTC), everything stays on the relay: nothing
changes for the layers above.

```js
import { directTransport, relayTransport } from 'gesture-os/transport'
const link = directTransport(relayTransport('/api/gos', { name: 'Living-room tablet' }))   // a Transport, as before
link.onRoute((peerId, route) => console.log(peerId, route))   // 'direct' | 'relay'
link.route(peerId)                                            // now
link.routes()                                                 // { [peerId]: 'direct' | 'relay' }
```

- **What goes direct.** An addressed message goes direct when that peer's channel is open, the channel is allowed
  (`channels`: a list, or a function; default every channel) and the message is at most `maxDirectBytes` (default
  60 KiB); otherwise through the relay. A broadcast is one relay message while no peer has a direct path; as soon as one
  has, it goes direct to those and, addressed, through the relay to the others. Each screen gets it exactly once.
  `on(channel)` hears each message once, whatever the route; the `signal` channel is never delivered, and `send` refuses it.
- **Who is tried.** `kinds` (default `['own']`): a screen reached through a bridge is not tried unless you add `'bridge'`.
  The screen with the smaller id offers, so two screens never both do.
- **`iceServers`.** Default `[]`: only the addresses of the screen itself ("host candidates"), so the path opens
  between screens on the same network. Add `{ urls: 'stun:...' }` to let two screens behind ordinary home routers find
  each other. There is no TURN server (nothing relays media or data for you): the relay is the fallback.
- **Failure.** An attempt that fails or is not open after `connectTimeoutMs` (default 8 s) stays on the relay and is
  tried again after `retryMs` (default 30 s). A closed channel or a peer that leaves falls back at once. While the relay
  transport is resuming a lost stream (`connecting`, peers still listed) the open channels stay up; after a reconnection
  that is not a resume (the ids change) it starts again. `close()` closes every channel and the relay.
- **Order.** Each route keeps its order, but when a route changes, two messages sent one after the other can arrive in
  the other order (the first still on the relay, the second already direct). The protocols above acknowledge and
  tolerate it; an app channel that cannot should number its messages.
- **In tests and outside a browser,** pass `RTCPeerConnection` in the options; without any, it is `base` unchanged.

Try it: `npm run build`, then `node scripts/check-direct.mjs` (headless Chromium, needs Playwright installed on the
machine: it opens two pages of [`examples/direct/`](../examples/direct/) on the example relay and checks that both show `direct`), or
`node examples/relay/server.mjs` and open `http://127.0.0.1:8787/direct/?account=ann` in two tabs.

---

<div align="center">

[← Presence](presence.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Testing →](testing.md)

</div>
