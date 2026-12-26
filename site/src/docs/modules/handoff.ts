import type { ModuleDoc } from '../contract'

export default {
  id: 'handoff',
  path: 'gesture-os/handoff',
  title: { en: 'Handoff', fr: 'Transfert' },
  summary: {
    en: 'Move or copy a view to another screen, with its content, settings, menus and windows. Once the screens are placed on a plan, the view can also be dragged off an edge to the neighbouring one.',
    fr: 'Déplacez ou copiez une vue vers un autre écran, avec son contenu, ses réglages, ses menus et ses fenêtres. Une fois les écrans placés sur un plan, on peut aussi tirer la vue hors d’un bord vers l’écran voisin.',
  },
  guide: 'handoff.md',
  example: { file: 'handoff/minimal' },
  featured: ['createHandoff', 'createHandoffSpatial', 'trackHandoffSpatial', 'watchEdgeEntries', 'trackWindowPlacement', 'bridgeLink', 'readBridgeCode'],
  groups: [
    {
      title: { en: 'Handoff', fr: 'Transfert' },
      names: ['createHandoff'],
      types: ['Handoff', 'HandoffOptions', 'HandoffView', 'HandoffState', 'HandoffMode', 'HandoffEvents', 'Part', 'Via', 'SerializeContext', 'HydrateContext', 'IncomingOffer', 'Target', 'TransferResult', 'TransferEvent', 'TransferPhase', 'FailReason'],
      guide: 'handoff.md#handoff',
    },
    {
      title: { en: 'Placing devices and edges', fr: 'Placer les appareils et les bords' },
      names: ['createHandoffSpatial', 'trackHandoffSpatial', 'MAX_PREVIEW_IMAGE'],
      types: ['HandoffSpatial', 'SpatialOptions', 'SpatialEvents', 'SpatialNeighbour', 'ArrangementStore', 'Aim', 'Incoming', 'DropEvent', 'ScreenInfo', 'TrackedElement'],
      guide: 'handoff.md#placing-devices-and-dragging-to-an-edge',
    },
    {
      title: { en: 'Arrangement of screens', fr: 'Disposition des écrans' },
      names: ['place', 'unplace', 'neighbours', 'neighbourAt', 'snap', 'approxSizeMm', 'readArrangement', 'isArrangement', 'emptyArrangement', 'opposite', 'MAX_SCREENS'],
      types: ['Arrangement', 'PlacedScreen', 'Neighbour', 'NeighbourOptions', 'Edge'],
      guide: 'handoff.md#placing-devices-and-dragging-to-an-edge',
    },
    {
      title: { en: 'Pairing', fr: 'Appairage' },
      names: ['watchEdgeEntries', 'pairPlacement', 'validMm', 'MAX_SCREEN_MM'],
      types: ['PairingProposal', 'PairingEvent', 'PairParty', 'PairSide', 'PairPlacement', 'EdgeWatchTarget', 'EdgeWatchOptions'],
      guide: 'handoff.md#pairing-by-dragging-across',
    },
    {
      title: { en: 'Windows of one computer', fr: 'Fenêtres d’un même ordinateur' },
      names: ['windowPlacement', 'trackWindowPlacement'],
      types: ['WindowLike', 'WindowPlacementOptions', 'TrackWindowOptions'],
      guide: 'handoff.md#windows-of-one-computer',
    },
    {
      title: { en: 'Bridge links', fr: 'Liens de passerelle' },
      names: ['bridgeLink', 'readBridgeCode'],
      guide: 'relay.md#bridges',
    },
    {
      title: { en: 'Notes', fr: 'Notes' },
      names: ['createNotes', 'NOTE_KIND', 'NOTE_LIMITS'],
      types: ['Note', 'NoteStroke', 'Notes', 'NotesOptions', 'NotesStore', 'NotesEvents', 'NoteSendResult', 'NoteRefusal'],
      guide: 'handoff.md#notes',
    },
    {
      title: { en: 'Cursor crossing (experimental)', fr: 'Passage du curseur (expérimental)' },
      names: ['createCursorCrossing', 'attachCursorCrossing', 'CHANNEL_CURSOR'],
      types: ['CursorCrossing', 'CrossingOptions', 'CrossingState', 'CrossingEvents', 'CrossingEdge', 'CrossingAway', 'CrossingGuest', 'CrossingEnd', 'GuestEvent', 'GuestLeave', 'CrossingBinding', 'AttachCrossingOptions'],
      guide: 'handoff.md#cursor-crossing-experimental',
    },
  ],
  notes: {
    createNotes: {
      summary: {
        en: 'Keeps small notes of text and strokes on a screen and sends them to the other screens. Only under the npm tag next.',
        fr: 'Garde sur un écran de petites notes de texte et de traits, et les envoie aux autres écrans. Seulement sous l’étiquette npm next.',
      },
      examples: [{ file: 'handoff/notes' }],
      related: ['createHandoff', 'createHandoffSpatial'],
      guide: 'handoff.md#notes',
    },
    createCursorCrossing: {
      summary: {
        en: 'Lets the mouse leave by an edge and act on the neighbouring screen as a guest cursor. Experimental, only under the npm tag next.',
        fr: 'Laisse la souris sortir par un bord et agir sur l’écran voisin comme un curseur invité. Expérimental, seulement sous l’étiquette npm next.',
      },
      examples: [{ file: 'handoff/crossing' }],
      related: ['createHandoffSpatial', 'attachCursorCrossing'],
      guide: 'handoff.md#cursor-crossing-experimental',
    },
    createHandoff: {
      summary: {
        en: 'Sends a view of your app to another screen, where it appears as a copy of the original. By default the source closes it once the other screen has confirmed; ask for a copy to keep it.',
        fr: 'Envoie une vue de votre application vers un autre écran, où elle apparaît à l’identique. Par défaut, l’écran de départ la ferme une fois la réception confirmée ; demandez une copie pour la garder.',
      },
      examples: [{ file: 'handoff/parts' }],
      related: ['createHandoffSpatial', 'broadcastTransport', 'relayTransport', 'createCommands'],
      guide: 'handoff.md#handoff',
    },
    createHandoffSpatial: {
      summary: {
        en: 'Lets a person place their devices on a plan, then drag or throw a view off an edge to the neighbour, which shows it coming in. It gives positions and progress; your interface draws.',
        fr: 'Permet à la personne de placer ses appareils sur un plan, puis de tirer ou lancer une vue hors d’un bord vers le voisin, qui la voit arriver. Il donne positions et progression ; le dessin reste à votre interface.',
      },
      examples: [{ file: 'handoff/edges' }],
      related: ['createHandoff', 'trackHandoffSpatial', 'watchEdgeEntries', 'trackWindowPlacement', 'place'],
      guide: 'handoff.md#placing-devices-and-dragging-to-an-edge',
    },
    trackHandoffSpatial: {
      summary: {
        en: 'Writes the state of a drag towards an edge onto an element, as data attributes and CSS variables, so your styles can light the edge and draw the card. Returns a function that stops it.',
        fr: 'Inscrit sur un élément l’état d’un glissement vers un bord, en attributs data et variables CSS, pour que vos styles allument le bord et dessinent la carte. Rend une fonction d’arrêt.',
      },
      examples: [{
        code: `import { trackHandoffSpatial } from 'gesture-os/handoff'

const stop = trackHandoffSpatial(host, spatial)
// CSS: [data-gos-handoff='aiming'] uses var(--gos-handoff-progress)`,
      }],
      related: ['createHandoffSpatial', 'watchEdgeEntries'],
      guide: 'handoff.md#placing-devices-and-dragging-to-an-edge',
    },
    watchEdgeEntries: {
      summary: {
        en: 'Notices a pointer or finger coming in through an edge of an element. Together with a drag that just left another screen, this proposes how the two screens sit side by side.',
        fr: 'Repère un pointeur ou un doigt qui entre par le bord d’un élément. Avec un glissement tout juste sorti d’un autre écran, cela propose comment les deux écrans se placent côte à côte.',
      },
      examples: [{ file: 'handoff/pairing' }],
      related: ['createHandoffSpatial', 'pairPlacement', 'trackHandoffSpatial'],
      guide: 'handoff.md#pairing-by-dragging-across',
    },
    trackWindowPlacement: {
      summary: {
        en: 'Places this browser window on the plan from where it sits on the desktop, and follows it when it moves. Useful when the screens are windows of one computer.',
        fr: 'Place cette fenêtre du navigateur sur le plan d’après sa position sur le bureau, et la suit quand elle bouge. Utile quand les écrans sont des fenêtres d’un même ordinateur.',
      },
      examples: [{ file: 'handoff/windows' }],
      related: ['windowPlacement', 'createHandoffSpatial'],
      guide: 'handoff.md#windows-of-one-computer',
    },
    bridgeLink: {
      summary: {
        en: 'Builds the link that carries a bridge code, for a QR code shown by the screen that wants to be reached. The library draws no QR code.',
        fr: 'Construit le lien qui porte un code de passerelle, à mettre dans un QR code affiché par l’écran qui veut être joint. La bibliothèque ne dessine pas de QR code.',
      },
      examples: [{ file: 'handoff/bridge' }],
      related: ['readBridgeCode', 'relayTransport'],
      guide: 'relay.md#bridges',
    },
    readBridgeCode: {
      summary: {
        en: 'Finds the bridge code in what a person typed or scanned: the code itself, with any case, spaces or dashes, or a link made by bridgeLink. Returns null when there is none.',
        fr: 'Retrouve le code de passerelle dans ce qu’une personne a tapé ou scanné : le code lui-même, quelles que soient la casse, les espaces et les tirets, ou un lien fait par bridgeLink. Rend null sinon.',
      },
      examples: [{ file: 'handoff/bridge' }],
      related: ['bridgeLink', 'normalizeBridgeCode', 'relayTransport'],
      guide: 'relay.md#bridges',
    },
    Handoff: { summary: { en: 'What createHandoff returns: register views, list the screens, send or copy, and follow each transfer.', fr: 'Ce que rend createHandoff : enregistrer des vues, lister les écrans, envoyer ou copier, et suivre chaque transfert.' } },
    HandoffSpatial: { summary: { en: 'The controller of the plan of screens: placement, dragging towards an edge, throwing and pairing.', fr: 'Le contrôleur du plan des écrans : placement, glissement vers un bord, lancer et appairage.' } },
    HandoffView: { summary: { en: 'What your app declares about a view: its kind, how to save its content, how to load it, and how to close it.', fr: 'Ce que votre application déclare d’une vue : son genre, comment enregistrer son contenu, comment le charger et comment la fermer.' } },
    neighbours: { summary: { en: 'The screens found across each edge of a screen on the plan.', fr: 'Les écrans trouvés au-delà de chaque bord d’un écran du plan.' } },
    pairPlacement: { summary: { en: 'Computes where to put two screens so that the exit point of one faces the entry point of the other.', fr: 'Calcule où poser deux écrans pour que le point de sortie de l’un fasse face au point d’entrée de l’autre.' } },
  },
} satisfies ModuleDoc
