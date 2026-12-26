import type { ModuleDoc } from '../contract'

export default {
  id: 'server',
  path: 'gesture-os/server',
  title: { en: 'Server side', fr: 'Côté serveur' },
  summary: {
    en: 'Everything a Node server imports, in one entry: the relay and the hub of the socket link. The page never imports it, and each name here is described under `gesture-os/relay` or `gesture-os/transport`.',
    fr: 'Tout ce qu’un serveur Node importe, réuni en un seul point d’entrée : le relais et le concentrateur de la liaison par socket. La page ne l’importe jamais, et chaque nom est décrit dans `gesture-os/relay` ou `gesture-os/transport`.',
  },
  needs: { en: 'Node', fr: 'Node' },
  guide: 'relay.md',
  examples: ['relay/server', 'relay/origin', 'relay/proxy', 'relay/socket-server', 'relay/complete'],
  example: { file: 'relay/server' },
  more: [
    { file: 'relay/socket-server', title: { en: 'The socket hub', fr: 'Le concentrateur de sockets' } },
    { file: 'relay/complete', title: { en: 'Complete server', fr: 'Serveur complet' } },
  ],
  featured: [],
  groups: [
    {
      title: { en: 'Relay', fr: 'Relais' },
      guide: 'relay.md#the-relay',
      names: ['createRelay', 'createRelayCore', 'normalizeAddress'],
      types: ['Relay', 'RelayOptions', 'Who', 'RelayCore', 'RelayCoreOptions', 'RelayWho', 'RelaySink', 'Connection', 'SendResult', 'SendFailure'],
    },
    {
      title: { en: 'Socket hub', fr: 'Concentrateur de sockets' },
      guide: 'relay.md#socket-link',
      names: ['createSocketHub', 'SOCKET_CLOSE', 'SOCKET_PROTOCOL'],
      types: ['SocketHub', 'SocketHubOptions', 'SocketLike'],
    },
    {
      title: { en: 'Bridges', fr: 'Passerelles' },
      guide: 'relay.md#bridges',
      names: [],
      types: ['BridgeApi', 'BridgeEvent', 'BridgeFailure', 'BridgeOptions', 'BridgeRequest'],
    },
    {
      title: { en: 'Checks and limits', fr: 'Vérifications et limites' },
      guide: 'relay.md#limits',
      names: ['cleanUser', 'isValidName', 'isValidMeta', 'MAX_NAME', 'MAX_META_BYTES'],
    },
  ],
} satisfies ModuleDoc
