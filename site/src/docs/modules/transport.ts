import type { ModuleDoc } from '../contract'

export default {
  id: 'transport',
  path: 'gesture-os/transport',
  title: { en: 'Between screens', fr: 'Entre écrans' },
  summary: {
    en: 'The link that carries messages between screens: the tabs of one browser, devices through your relay, a local network or a direct path. Handoff and presence talk through it, and your app can send its own messages.',
    fr: 'Le lien qui porte les messages d’un écran à l’autre : les onglets d’un navigateur, des appareils à travers votre relais, un réseau local ou un chemin direct. Le transfert de vues et la présence passent par lui, et votre application peut y envoyer ses propres messages.',
  },
  guide: 'relay.md',
  example: {
    code: `import { broadcastTransport } from 'gesture-os/transport'

const link = broadcastTransport({ name: 'Studio tab' })

link.onPeers((peers) => console.log(peers.map((p) => p.name)))
link.on('app:notes', (m) => openNote(m.body))

link.send({ channel: 'app:notes', type: 'opened', body: { id: 42 } })`,
  },
  featured: ['broadcastTransport', 'relayTransport', 'directTransport', 'createMemoryHub', 'socketTransport', 'createSocketHub', 'createTransportBase'],
  groups: [
    {
      title: { en: 'Transports', fr: 'Transports' },
      names: ['broadcastTransport', 'relayTransport', 'directTransport', 'createMemoryHub'],
      types: ['BroadcastTransportOptions', 'BroadcastChannelLike', 'BroadcastChannelCtor', 'RelayTransport', 'RelayTransportOptions', 'EventSourceLike', 'EventSourceCtor', 'DirectTransport', 'DirectTransportOptions', 'Route', 'RTCDataChannelLike', 'RTCPeerConnectionLike', 'RTCPeerConnectionCtor', 'MemoryHub', 'MemoryHubOptions', 'MemoryJoin'],
      guide: 'relay.md#transports',
    },
    {
      title: { en: 'Local socket', fr: 'Socket local' },
      names: ['socketTransport', 'createSocketHub', 'isSocketRoom', 'SOCKET_PROTOCOL', 'SOCKET_CLOSE', 'SOCKET_DEFAULT_ROOM', 'SOCKET_MAX_ROOM', 'SOCKET_MAX_NAME', 'SOCKET_MAX_META', 'SOCKET_WRAP', 'SOCKET_RETRY_MS'],
      types: ['SocketTransportOptions', 'SocketHub', 'SocketHubOptions', 'SocketLike'],
      guide: 'relay.md#socket-link',
    },
    {
      title: { en: 'Messages and peers', fr: 'Messages et écrans' },
      names: ['cleanRecipients', 'MAX_RECIPIENTS', 'isEnvelope', 'isPeer', 'isUserLabel', 'newPeerId', 'CHANNEL_HANDOFF', 'CHANNEL_PRESENCE', 'CHANNEL_SIGNAL', 'APP_CHANNEL_PREFIX', 'DEFAULT_MAX_BYTES', 'MAX_USER'],
      types: ['Transport', 'TransportStatus', 'Peer', 'PeerKind', 'Envelope', 'Outgoing', 'WireEnvelope'],
      guide: 'relay.md#sending-to-several-chosen-peers',
    },
    {
      title: { en: 'Bridges', fr: 'Passerelles' },
      names: ['normalizeBridgeCode', 'BRIDGE_CODE_ALPHABET', 'BRIDGE_CODE_LENGTH'],
      types: ['RelayBridge', 'BridgeAsk', 'BridgeReason', 'BridgeIncoming', 'BridgeClientEvent'],
      guide: 'relay.md#bridges',
    },
    {
      title: { en: 'Your own transport', fr: 'Votre propre transport' },
      names: ['createTransportBase'],
      types: ['TransportBase', 'TransportBaseOptions'],
      guide: 'relay.md#transports',
    },
  ],
  notes: {
    broadcastTransport: {
      summary: {
        en: 'Links the tabs and windows of one browser, with no server. A tab that closes or crashes leaves the list of screens.',
        fr: 'Relie les onglets et les fenêtres d’un même navigateur, sans serveur. Un onglet fermé ou planté quitte la liste des écrans.',
      },
      examples: [{
        code: `import { broadcastTransport } from 'gesture-os/transport'

const link = broadcastTransport({ name: 'Studio tab' })

link.onPeers((peers) => renderScreens(peers))
link.on('app:pad', (m) => move(m.body))
link.send({ channel: 'app:pad', type: 'axis', body: { x: 0.2, y: -0.5 } })`,
      }],
      related: ['relayTransport', 'createMemoryHub', 'createHandoff', 'createPresence'],
      guide: 'relay.md#transports',
    },
    relayTransport: {
      summary: {
        en: 'Links screens on different devices or networks through a relay that runs on your own server. It reconnects by itself after a lost connection.',
        fr: 'Relie des écrans d’appareils ou de réseaux différents à travers un relais qui tourne sur votre serveur. Il se reconnecte seul après une coupure.',
      },
      examples: [{
        code: `import { relayTransport } from 'gesture-os/transport'

const link = relayTransport('/api/gos', { name: 'Living-room tablet' })

link.onPeers((peers) => console.log(peers.map((p) => p.name)))
link.send({ channel: 'app:notes', type: 'opened', body: { id: 42 } })`,
      }],
      related: ['createRelay', 'directTransport', 'broadcastTransport', 'readBridgeCode'],
      guide: 'relay.md#the-relay',
    },
    directTransport: {
      summary: {
        en: 'Wraps the relay link and opens a direct WebRTC path to each screen it can reach, which shortens the delay of live movement. When that fails, messages keep going through the relay.',
        fr: 'Enveloppe le lien du relais et ouvre un chemin WebRTC direct vers chaque écran joignable, ce qui réduit le délai des mouvements en direct. En cas d’échec, les messages continuent de passer par le relais.',
      },
      examples: [{
        code: `import { directTransport, relayTransport } from 'gesture-os/transport'

const link = directTransport(relayTransport('/api/gos', { name: 'Living-room tablet' }))

link.onRoute((peerId, route) => console.log(peerId, route)) // 'direct' or 'relay'`,
      }],
      related: ['relayTransport', 'createPresence', 'createHandoffSpatial'],
      guide: 'relay.md#direct-path',
    },
    createMemoryHub: {
      summary: {
        en: 'Links several screens inside one program, with accounts and bridges. Use it for tests and demos, without a network.',
        fr: 'Relie plusieurs écrans dans un même programme, avec comptes et passerelles. Sert aux tests et aux démonstrations, sans réseau.',
      },
      examples: [{
        code: `import { createMemoryHub } from 'gesture-os/transport'

const hub = createMemoryHub()
const wall = hub.join({ name: 'Wall' })
const phone = hub.join({ name: 'Phone' })

wall.on('app:notes', (m) => console.log(m.body))
phone.send({ channel: 'app:notes', type: 'hello', body: { text: 'Hi' } })`,
      }],
      related: ['createSimulation', 'broadcastTransport', 'createRelayCore'],
      guide: 'relay.md#transports',
    },
    socketTransport: {
      summary: {
        en: 'Connects a screen to a socket hub on your local network, for fast messages such as a controller sending its stick position. It has no accounts, so keep it on a network you trust.',
        fr: 'Connecte un écran à un concentrateur de sockets sur votre réseau local, pour des messages rapides comme la position du manche d’une manette. Il n’a aucun compte : gardez-le sur un réseau de confiance.',
      },
      examples: [{
        code: `import { socketTransport } from 'gesture-os/transport'

const link = socketTransport('ws://192.168.1.20:9400/?room=salon', { room: 'salon', self: { name: 'Controller' } })

link.on('app:pad', (m) => move(m.body))
link.send({ channel: 'app:pad', type: 'axis', body: { x: 0.2, y: -0.5 } })`,
      }],
      related: ['createSocketHub', 'relayTransport', 'isSocketRoom'],
      guide: 'relay.md#socket-link',
    },
    createSocketHub: {
      summary: {
        en: 'The server side of the local link: you hand it the sockets your server accepts, and it introduces the screens of a room to each other. It opens no port and trusts whoever connects.',
        fr: 'Le côté serveur du lien local : vous lui confiez les sockets que votre serveur accepte, et il présente entre eux les écrans d’une même salle. Il n’ouvre aucun port et fait confiance à quiconque se connecte.',
      },
      examples: [{
        code: `import { WebSocketServer } from 'ws'
import { createSocketHub } from 'gesture-os/transport'

const hub = createSocketHub({ maxPeers: 8 })
const wss = new WebSocketServer({ port: 9400 })
wss.on('connection', (ws, req) => {
  const room = new URL(req.url, 'http://x').searchParams.get('room') ?? undefined
  hub.accept(ws, { room })
})`,
      }],
      related: ['socketTransport', 'createRelay'],
      guide: 'relay.md#socket-link',
    },
    createTransportBase: {
      summary: {
        en: 'The common part of a transport: you say how to send a message and tell it what arrives, and it gives a complete Transport. Use it to carry messages over a link of your own.',
        fr: 'La partie commune d’un transport : vous dites comment envoyer un message et lui signalez ce qui arrive, et il fournit un Transport complet. Sert à faire passer les messages par un lien à vous.',
      },
      examples: [{
        code: `import { createTransportBase, newPeerId } from 'gesture-os/transport'

const base = createTransportBase({
  self: { id: newPeerId(), name: 'Screen', kind: 'own' },
  post: (envelope) => { myLink.send(JSON.stringify(envelope)); return true },
})
myLink.onmessage = (data) => base.receive(JSON.parse(data))

const link = base.transport`,
        note: { en: 'Your link also reports who is reachable, with base.setPeers().', fr: 'Votre lien indique aussi qui est joignable, avec base.setPeers().' },
      }],
      related: ['newPeerId', 'cleanRecipients', 'createMemoryHub'],
      guide: 'relay.md#transports',
    },
    Transport: { summary: { en: 'The one interface every link provides: who I am, who I can reach, send a message and listen to a channel.', fr: 'L’interface unique de tous les liens : qui je suis, qui je peux joindre, envoyer un message et écouter un canal.' } },
    Envelope: { summary: { en: 'A message as it arrives: its channel, type, sender, content and time.', fr: 'Un message tel qu’il arrive : son canal, son type, son expéditeur, son contenu et son instant.' } },
    Peer: { summary: { en: 'Another screen as you see it: its id, its name and whether it is yours or comes through a bridge.', fr: 'Un autre écran tel que vous le voyez : son identifiant, son nom, et s’il est à vous ou passe par une passerelle.' } },
    cleanRecipients: { summary: { en: 'Turns a list of recipients into a clean one, or null when it cannot be used.', fr: 'Nettoie une liste de destinataires, ou rend null quand elle est inutilisable.' } },
    normalizeBridgeCode: { summary: { en: 'Puts a typed bridge code in its standard form, or returns null.', fr: 'Met un code de passerelle saisi sous sa forme normale, ou rend null.' } },
  },
} satisfies ModuleDoc
