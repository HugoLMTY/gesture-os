import type { ModuleDoc } from '../contract'

export default {
  id: 'presence',
  path: 'gesture-os/presence',
  title: { en: 'Presence', fr: 'Présence' },
  summary: {
    en: 'Several people on the same view: who is there, their role, their pointer and whose view to follow, plus a shared document, short messages next to the cursors and pings. Your app draws the avatars and cursors.',
    fr: 'Plusieurs personnes sur la même vue : qui est là, son rôle, son pointeur et quelle vue suivre, avec un document partagé, de courts messages près des curseurs et des signaux sur un point. Votre application dessine les avatars et les curseurs.',
  },
  guide: 'presence.md',
  example: {
    code: `import { createPresence, broadcastTransport } from 'gesture-os/presence'

const presence = createPresence({ transport: broadcastTransport({ name: 'Studio tab' }), session: 'board-42', name: 'Ada' })

presence.on('participants', (list) => renderAvatars(list))
presence.on('cursor', ({ id, cursor }) => moveRemoteCursor(id, cursor))

board.onpointermove = (e) => presence.cursor({ x: e.offsetX / board.clientWidth, y: e.offsetY / board.clientHeight })
board.onpointerleave = () => presence.cursor(null)`,
  },
  featured: ['createPresence', 'createShared', 'createCursorChat', 'createPings', 'createPlaces', 'attachCanvas', 'createSimulation'],
  groups: [
    {
      title: { en: 'Presence', fr: 'Présence' },
      names: ['createPresence', 'ROLES', 'PRESENCE_LIMITS', 'canOp', 'canSetting'],
      types: ['Presence', 'PresenceOptions', 'PresenceEvents', 'Participant', 'Cursor', 'Role', 'ExtensionMessage', 'PresenceExtension'],
      guide: 'presence.md#roles',
    },
    {
      title: { en: 'Shared document', fr: 'Document partagé' },
      names: ['createShared', 'SHARED_LIMITS', 'canWriteKey'],
      types: ['Shared', 'SharedOptions', 'SharedEvents', 'SharedChange', 'SharedSnapshot'],
      guide: 'presence.md#shared-document',
    },
    {
      title: { en: 'Cursor chat', fr: 'Messages près du curseur' },
      names: ['createCursorChat', 'cleanChatText', 'CHAT_LIMITS'],
      types: ['CursorChat', 'ChatOptions', 'ChatEvents', 'ChatMessage'],
      guide: 'presence.md#cursor-chat',
    },
    {
      title: { en: 'Pings', fr: 'Signaux' },
      names: ['createPings', 'PING_LIMITS', 'readPingPoint', 'readPingView'],
      types: ['Pings', 'PingOptions', 'PingEvents', 'Ping', 'PingPoint'],
      guide: 'presence.md#pings',
    },
    {
      title: { en: 'Places', fr: 'Lieux' },
      names: ['createPlaces', 'attachCanvas', 'spaceWithin', 'PLACE_LIMITS'],
      types: ['Places', 'PlacesOptions', 'Place', 'PlaceCanvas', 'PlaceChannel', 'PlacePages', 'PlaceApps', 'CanvasLike', 'AttachCanvasOptions'],
      guide: 'presence.md#places',
    },
    {
      title: { en: 'Simulation', fr: 'Simulation' },
      names: ['createSimulation'],
      types: ['Simulation', 'SimulationOptions', 'SimParticipant', 'SimStep', 'SimAction'],
      guide: 'presence.md#simulation',
    },
  ],
  notes: {
    createPresence: {
      summary: {
        en: 'Tells every screen of a session who is there, in what role and where their pointer is, and lets one person follow another. Start here: the other modules of presence build on it.',
        fr: 'Indique à chaque écran d’une session qui est là, avec quel rôle et où se trouve son pointeur, et permet de suivre quelqu’un. Commencez ici : les autres outils de présence s’appuient dessus.',
      },
      examples: [{
        code: `import { createPresence, broadcastTransport } from 'gesture-os/presence'

const presence = createPresence({ transport: broadcastTransport({ name: 'Ada' }), session: 'board-42' })

presence.view({ x: camera.x, y: camera.y, zoom: camera.zoom }) // what my view shows
presence.follow(otherId)
presence.on('view', ({ state }) => camera.set(state))

presence.op('shape:add', shape) // to everybody, false if my role forbids it
presence.on('op', ({ type, body }) => apply(type, body))`,
      }],
      related: ['createShared', 'createPlaces', 'createCursorChat', 'broadcastTransport'],
      guide: 'presence.md#roles',
    },
    createShared: {
      summary: {
        en: 'A document of keys and values that several people edit at the same time, kept in step on every screen. The last write of a key wins; it does not merge two edits of the same text.',
        fr: 'Un document de clés et de valeurs que plusieurs personnes modifient en même temps, identique sur chaque écran. La dernière écriture d’une clé l’emporte ; il ne fusionne pas deux saisies dans un même texte.',
      },
      examples: [{
        code: `import { createShared } from 'gesture-os/presence'

const shared = createShared({ presence, name: 'board:42' })

shared.on('change', ({ changes }) => {
  for (const c of changes) render(c.key, c.value) // undefined: deleted
})
shared.set('note/a1/text', 'hello')
shared.set('note/a1/pos', { x: 10, y: 20 })`,
      }],
      related: ['createPresence', 'canWriteKey', 'SHARED_LIMITS'],
      guide: 'presence.md#shared-document',
    },
    createCursorChat: {
      summary: {
        en: 'A short message next to each pointer, seen while it is typed and for a few seconds once sent. Nothing is kept: it is not a comment thread.',
        fr: 'Un court message près de chaque pointeur, visible pendant la saisie puis quelques secondes après l’envoi. Rien n’est conservé : ce n’est pas un fil de commentaires.',
      },
      examples: [{
        code: `import { createCursorChat } from 'gesture-os/presence'

const chat = createCursorChat({ presence })

input.oninput = () => chat.type(input.value)
input.onkeydown = (e) => {
  if (e.key === 'Enter') chat.send()
  if (e.key === 'Escape') chat.clear()
}
chat.on('message', ({ id, message }) => drawBubble(id, message))`,
      }],
      related: ['createPresence', 'createPings', 'cleanChatText'],
      guide: 'presence.md#cursor-chat',
    },
    createPings: {
      summary: {
        en: 'Lets someone mark a point of the view for a few seconds, to say look here. Everyone sees it, and your app may move its camera to it.',
        fr: 'Permet de marquer un point de la vue pendant quelques secondes, pour dire regardez ici. Tout le monde le voit, et votre application peut y amener sa caméra.',
      },
      examples: [{
        code: `import { createPings } from 'gesture-os/presence'

const pings = createPings({ presence })

pings.on('ping', ({ ping }) => drawMark(ping))
pings.on('gone', ({ ping }) => removeMark(ping.id))

pings.ping() // at my cursor
pings.ping({ x: 0.4, y: 0.2 }) // or at a chosen point`,
      }],
      related: ['createPresence', 'createCursorChat', 'readPingPoint'],
      guide: 'presence.md#pings',
    },
    createPlaces: {
      summary: {
        en: 'Answers who is looking at the same thing as me, when an app has several pages, applications or surfaces. Following someone then brings your screen to where they are.',
        fr: 'Répond à la question « qui regarde la même chose que moi ? » quand une application a plusieurs pages, applications ou surfaces. Suivre quelqu’un amène alors votre écran là où il se trouve.',
      },
      examples: [{
        code: `import { createPlaces } from 'gesture-os/presence'

const places = createPlaces({ presence })
const view3d = places.canvas('view3d')

view3d.show()
view3d.on('here', (list) => drawAvatars(list))
view3d.cursor({ x: 0.4, y: 0.6 })`,
      }],
      related: ['createPresence', 'attachCanvas', 'spaceWithin', 'createPages'],
      guide: 'presence.md#places',
    },
    attachCanvas: {
      summary: {
        en: 'Marks a canvas as shown while its element is on screen, and publishes the pointer over that element as your cursor. Returns a function that detaches it.',
        fr: 'Signale un canevas comme affiché tant que son élément est à l’écran, et publie le pointeur au-dessus comme votre curseur. Rend une fonction qui le détache.',
      },
      examples: [{
        code: `import { createPlaces, attachCanvas } from 'gesture-os/presence'

const places = createPlaces({ presence })
const detach = attachCanvas(viewerEl, places.canvas('view3d'))`,
      }],
      related: ['createPlaces', 'createPresence'],
      guide: 'presence.md#places',
    },
    createSimulation: {
      summary: {
        en: 'Plays scripted participants who move, follow and act, to show or test a shared view without a second device.',
        fr: 'Joue des participants scénarisés qui bougent, suivent et agissent, pour montrer ou tester une vue partagée sans second appareil.',
      },
      examples: [{
        code: `import { createSimulation, createMemoryHub } from 'gesture-os/presence'

const hub = createMemoryHub()
const sim = createSimulation({ hub, participants: [{ name: 'Grace', loop: true, steps: [
  { at: 0, cursor: { x: 0.2, y: 0.2 } },
  { at: 800, cursor: { x: 0.6, y: 0.4, down: true } },
] }] })
sim.start()`,
      }],
      related: ['createMemoryHub', 'createPresence'],
      guide: 'presence.md#simulation',
    },
    Presence: { summary: { en: 'What createPresence returns: the people in the session, my cursor and view, following, roles and operations.', fr: 'Ce que rend createPresence : les personnes de la session, mon curseur et ma vue, le suivi, les rôles et les opérations.' } },
    Shared: { summary: { en: 'What createShared returns: read, write and delete keys, and be told of changes.', fr: 'Ce que rend createShared : lire, écrire et supprimer des clés, et être prévenu des changements.' } },
    canOp: { summary: { en: 'Says whether a role may send an operation of a given type.', fr: 'Dit si un rôle peut envoyer une opération d’un type donné.' } },
    canSetting: { summary: { en: 'Says whether a role may change a shared setting.', fr: 'Dit si un rôle peut modifier un réglage partagé.' } },
    spaceWithin: { summary: { en: 'Says whether a cursor space belongs to a canvas: the canvas itself or one of its sub-spaces.', fr: 'Dit si un espace de curseur appartient à un canevas : le canevas lui-même ou l’un de ses sous-espaces.' } },
  },
} satisfies ModuleDoc
