import type { ModuleDoc } from '../contract'

export default {
  id: 'relay',
  path: 'gesture-os/relay',
  title: { en: 'Relay server', fr: 'Serveur relais' },
  summary: {
    en: 'The piece you add to your own server so that the screens of one account find each other across networks and exchange small messages. It keeps no message and never reads their content.',
    fr: 'La pièce à ajouter à votre serveur pour que les écrans d’un même compte se trouvent d’un réseau à l’autre et échangent de petits messages. Elle ne conserve aucun message et n’en lit jamais le contenu.',
  },
  needs: { en: 'Node', fr: 'Node' },
  guide: 'relay.md',
  example: { file: 'relay/server' },
  featured: ['createRelay', 'createRelayCore', 'normalizeAddress'],
  groups: [
    {
      title: { en: 'HTTP relay', fr: 'Relais HTTP' },
      names: ['createRelay', 'normalizeAddress'],
      types: ['Relay', 'RelayOptions', 'Who'],
      guide: 'relay.md#the-relay',
    },
    {
      title: { en: 'Without HTTP', fr: 'Sans HTTP' },
      names: ['createRelayCore'],
      types: ['RelayCore', 'RelayCoreOptions', 'RelayWho', 'RelaySink', 'Connection', 'SendResult', 'SendFailure'],
      guide: 'relay.md#server',
    },
    {
      title: { en: 'Bridges', fr: 'Passerelles' },
      names: [],
      types: ['BridgeApi', 'BridgeEvent', 'BridgeFailure', 'BridgeOptions', 'BridgeRequest'],
      guide: 'relay.md#bridges',
    },
    {
      title: { en: 'Checks and limits', fr: 'Vérifications et limites' },
      names: ['cleanUser', 'isValidName', 'isValidMeta', 'MAX_NAME', 'MAX_META_BYTES'],
      guide: 'relay.md#limits',
    },
  ],
  notes: {
    createRelay: {
      summary: {
        en: 'Adds the relay to a Node server or to Express. You say who each request belongs to, and the screens of that account can then reach each other.',
        fr: 'Ajoute le relais à un serveur Node ou à Express. Vous indiquez à qui appartient chaque requête, et les écrans de ce compte peuvent alors se joindre.',
      },
      examples: [{ file: 'relay/origin' }],
      related: ['relayTransport', 'createRelayCore', 'normalizeAddress'],
      guide: 'relay.md#the-relay',
    },
    createRelayCore: {
      summary: {
        en: 'The logic of the relay without HTTP: accounts, devices, bridges and limits. Use it for tests or to serve the relay over another kind of server.',
        fr: 'La logique du relais sans HTTP : comptes, appareils, passerelles et limites. Sert aux tests ou à exposer le relais avec un autre type de serveur.',
      },
      examples: [{
        code: `import { createRelayCore } from 'gesture-os/server'

const core = createRelayCore()
const sink = { peers: (list) => console.log(list), message: (env) => console.log(env) }

const wall = core.connect({ account: 'ann', device: 'wall', name: 'Wall' }, sink)
const phone = core.connect({ account: 'ann', device: 'phone', name: 'Phone' }, sink)

phone.send({ channel: 'app:notes', type: 'hello', to: wall.self.id, body: {} })
console.log(core.stats())`,
      }],
      related: ['createRelay', 'createMemoryHub'],
      guide: 'relay.md#server',
    },
    normalizeAddress: {
      summary: {
        en: 'Puts a network address in the form used to group nearby screens: an IPv4 address mapped in IPv6 becomes IPv4, and other IPv6 addresses keep their /64 prefix.',
        fr: 'Met une adresse réseau sous la forme qui sert à regrouper les écrans voisins : une IPv4 écrite en IPv6 redevient IPv4, et les autres IPv6 gardent leur préfixe /64.',
      },
      examples: [{
        code: `import { normalizeAddress } from 'gesture-os/server'

normalizeAddress('::ffff:1.2.3.4') // '1.2.3.4'`,
      }],
      related: ['createRelay'],
      guide: 'relay.md#behind-a-reverse-proxy',
    },
    Relay: { summary: { en: 'What createRelay returns: the middleware to mount, the core and a way to close every stream.', fr: 'Ce que rend createRelay : le middleware à brancher, le cœur et de quoi fermer tous les flux.' } },
    Who: { summary: { en: 'What your server knows about a caller. Only the account is required.', fr: 'Ce que votre serveur sait de l’appelant. Seul le compte est obligatoire.' } },
    cleanUser: { summary: { en: 'Cleans the display name your server vouches for, or returns undefined when it cannot be used.', fr: 'Nettoie le nom affiché dont votre serveur répond, ou rend undefined quand il est inutilisable.' } },
  },
} satisfies ModuleDoc
