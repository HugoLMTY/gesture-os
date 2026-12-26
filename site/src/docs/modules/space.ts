import type { ModuleDoc } from '../contract'

export default {
  id: 'space',
  path: 'gesture-os/space',
  title: { en: 'Free page', fr: 'Page libre' },
  summary: {
    en: 'A page where windows of applications, zones taken out of them and controls of your own are placed in pixels and anchored. The library keeps the data, works out the rectangles and carries the drags; you draw the frames and save the page. Experimental: its API may change.',
    fr: 'Une page où les fenêtres d’applications, les zones détachées de celles-ci et vos propres boutons sont placés au pixel et ancrés. La bibliothèque garde les données, calcule les rectangles et porte les déplacements ; vous dessinez les cadres et enregistrez la page. Le module est expérimental et son API peut encore changer.',
  },
  guide: 'space.md',
  example: { file: 'space/minimal' },
  featured: [
    'createSpace',
    'createSpaceStage',
    'sanitizeSpace',
    'anchorRect',
    'withElement',
    'spaceKind',
    'connectSpace',
    'connectSpaceField',
    'connectSpaceLive',
    'connectSpaceHandoff',
  ],
  groups: [
    {
      title: { en: 'Controller and stage', fr: 'Contrôleur et scène' },
      guide: 'space.md#members',
      names: ['createSpace', 'createSpaceStage'],
      types: [
        'Space', 'SpaceOptions', 'SpaceStageOptions', 'SpaceEvents', 'SpaceEventType', 'SpaceMount', 'SpaceHit', 'SpaceEdge',
        'SpaceRefusal', 'SpaceCommitReason', 'SpaceGrab', 'SpaceGrabEnd', 'SpaceGrabState', 'SpaceHold', 'SpaceHoldState',
      ],
    },
    {
      title: { en: 'The page and its reader', fr: 'La page et sa lecture' },
      guide: 'space.md#the-json-of-a-page',
      names: [
        'emptySpace', 'sanitizeSpace', 'sameSpace', 'layoutOf', 'hasOwnLayout', 'sizesOf', 'clampWindowSize', 'sanitizeInsets',
        'parseAnchor', 'fallbackAnchor', 'closesLoop', 'MIN_INSET_ZONE', 'MAX_SPACE_ELEMENTS', 'MAX_SPACE_ELEMENTS_LIMIT',
        'MAX_SPACE_BYTES', 'MAX_SPACE_LAYOUTS', 'MAX_SPACE_OPTIONS_BYTES', 'MAX_SPACE_SIZE', 'MAX_SPACE_COORD',
      ],
      types: [
        'SpacePage', 'SpaceElement', 'SpaceWindow', 'SpaceZone', 'SpaceControl', 'SpaceAnchor', 'SpaceCorner', 'SpaceSide',
        'SpaceAlign', 'SpaceLayer', 'SpaceInsets', 'SpaceSizes', 'SpaceRules',
      ],
    },
    {
      title: { en: 'Profiles and budget', fr: 'Profils et budget' },
      guide: 'space.md#profiles',
      names: ['SPACE_PROFILES', 'resolveSpaceProfile', 'checkSpaceProfile', 'spaceProfileFor', 'spaceBudget'],
      types: ['SpaceProfile', 'SpaceBudget'],
    },
    {
      title: { en: 'Geometry', fr: 'Géométrie' },
      guide: 'space.md#without-a-screen-the-pure-functions',
      names: ['resolve', 'adapt', 'anchorRect', 'nearestAnchor', 'separate', 'detachAt', 'magnet'],
      types: ['SpacePlaced', 'SpaceResolved', 'SpaceMagnet'],
    },
    {
      title: { en: 'Editing a page', fr: 'Modifier une page' },
      guide: 'space.md#pure-functions-and-exports',
      names: [
        'withElement', 'withoutElement', 'movedElement', 'resizedElement', 'raised', 'reordered', 'newWindow', 'withMax',
        'withPin', 'withOwnLayout', 'withAutoLayout',
      ],
      types: ['SpaceEditOptions'],
    },
    {
      title: { en: 'Home and pointer field', fr: 'Accueil et champ de pointeurs' },
      guide: 'space.md#home-and-pointer-field',
      names: ['spaceKind', 'connectSpace', 'connectSpaceField', 'spaceTargetAt'],
      types: ['SpaceFieldTarget'],
    },
    {
      title: { en: 'Several screens', fr: 'Plusieurs écrans' },
      guide: 'space.md#several-screens',
      names: ['connectSpaceLive', 'spaceWindowView', 'connectSpaceHandoff', 'SPACE_WINDOW_KIND'],
      types: ['SpaceLiveOptions', 'SpaceHandoffOptions', 'SpaceWindowContent', 'SpaceWindowViewOptions', 'SpaceWindowViewLike', 'SpatialLike'],
    },
  ],
  notes: {
    createSpace: {
      summary: {
        en: 'The controller of one free page. It proposes every change in a `commit`, and nothing moves for good until you give the page back with `setPage`.',
        fr: 'Le contrôleur d’une page libre. Il propose chaque changement dans un `commit`, et rien ne bouge pour de bon tant que vous ne rendez pas la page avec `setPage`.',
      },
      examples: [
        { file: 'space/minimal', title: { en: 'One window', fr: 'Une fenêtre' } },
        { file: 'space/windows', title: { en: 'Windows from code', fr: 'Les fenêtres depuis le code' } },
        { file: 'space/save', title: { en: 'Saving the page', fr: 'Enregistrer la page' } },
        { file: 'space/layouts', title: { en: 'Profiles', fr: 'Profils d’écran' } },
        { file: 'space/budget', title: { en: 'What may run', fr: 'Ce qui a le droit de tourner' } },
        { file: 'space/grab', title: { en: 'Driving the grabs yourself', fr: 'Piloter les prises vous-même' } },
        { file: 'space/zones', title: { en: 'Detaching a zone', fr: 'Détacher une zone' } },
        { file: 'space/complete', title: { en: 'Complete example', fr: 'Exemple complet' } },
      ],
      related: ['createSpaceStage', 'sanitizeSpace', 'Space'],
      guide: 'space.md#minimal',
    },
    createSpaceStage: {
      summary: {
        en: 'Draws the page in plain DOM: one element per window or control, which you fill, and the pointers that move and resize them.',
        fr: 'Dessine la page en DOM ordinaire : un élément par fenêtre ou par bouton, que vous remplissez, et les pointeurs qui les déplacent et les redimensionnent.',
      },
      examples: [
        { file: 'space/frame', title: { en: 'Drawing a frame', fr: 'Dessiner un cadre' } },
        { file: 'space/controls', title: { en: 'Controls of the page', fr: 'Les boutons de la page' } },
      ],
      related: ['createSpace', 'SpaceStageOptions'],
      guide: 'space.md#drawing-it-createspacestage',
    },
    sanitizeSpace: {
      summary: {
        en: 'Reads a page you did not write, from a server or an old save: bad entries are dropped or repaired. It never throws.',
        fr: 'Lit une page venue d’ailleurs, d’un serveur ou d’un ancien enregistrement : les entrées incorrectes sont écartées ou réparées. La fonction ne lève jamais d’erreur.',
      },
      examples: [{ file: 'space/save' }],
      related: ['createSpace', 'emptySpace', 'sameSpace'],
      guide: 'space.md#the-json-of-a-page',
    },
    anchorRect: {
      summary: {
        en: 'Turns an anchor (a corner of the page or of the view, or the side of another element) into a rectangle. `nearestAnchor` goes the other way.',
        fr: 'Transforme une ancre (un coin de la page ou de la vue, ou le côté d’un autre élément) en rectangle. `nearestAnchor` fait l’inverse.',
      },
      examples: [{ file: 'space/anchors' }],
      related: ['nearestAnchor', 'sanitizeSpace', 'resolve'],
      guide: 'space.md#anchors',
    },
    withElement: {
      summary: {
        en: 'Returns the page with one more element, or with the one of the same id replaced. Like the other editing functions, it changes nothing by itself and works without a screen.',
        fr: 'Renvoie la page avec un élément de plus, ou avec celui de même identifiant remplacé. Comme les autres fonctions de modification, elle ne change rien toute seule et fonctionne sans écran.',
      },
      examples: [{ file: 'space/pure' }],
      related: ['newWindow', 'movedElement', 'withoutElement'],
      guide: 'space.md#without-a-screen-the-pure-functions',
    },
    spaceKind: {
      summary: {
        en: 'Declares the `space` kind of page to a home, so that a free page can sit among its grid pages.',
        fr: 'Déclare à un accueil le type de page `space`, pour qu’une page libre prenne place parmi ses pages en grille.',
      },
      examples: [{ file: 'space/home' }],
      related: ['connectSpace', 'createSpace'],
      guide: 'space.md#in-the-home-ruleskinds',
    },
    connectSpace: {
      summary: {
        en: 'Keeps a space in step with a page of a home: the home’s data goes in, the changes the person makes go back as proposals. It returns the function that undoes it.',
        fr: 'Garde une page libre en accord avec une page d’un accueil : les données de l’accueil y entrent, et les changements de la personne lui reviennent sous forme de propositions. Renvoie la fonction qui défait le lien.',
      },
      examples: [{ file: 'space/home' }],
      related: ['spaceKind', 'createSpace'],
      guide: 'space.md#in-the-home-ruleskinds',
    },
    connectSpaceField: {
      summary: {
        en: 'Lets several cursors, such as hands or controllers, move and resize the windows at the same time.',
        fr: 'Permet à plusieurs curseurs, des mains ou des manettes par exemple, de déplacer et de redimensionner les fenêtres en même temps.',
      },
      examples: [{ file: 'space/field' }],
      related: ['spaceTargetAt', 'createPointerField'],
      guide: 'space.md#hands-and-other-cursors',
    },
    connectSpaceLive: {
      summary: {
        en: 'Shows, on every screen that displays the same page, what each person is moving while they move it.',
        fr: 'Montre, sur chaque écran qui affiche la même page, ce que chaque personne est en train de déplacer.',
      },
      examples: [{ file: 'space/live' }],
      related: ['createSpace', 'createPlaces', 'createShared'],
      guide: 'space.md#several-screens',
    },
    connectSpaceHandoff: {
      summary: {
        en: 'Sends a window to another screen when it is dragged to the edge. Register the view of `spaceWindowView` with the handoff first.',
        fr: 'Envoie une fenêtre à un autre écran quand on la fait glisser jusqu’au bord. Enregistrez d’abord la vue de `spaceWindowView` auprès du transfert.',
      },
      examples: [{ file: 'space/send' }],
      related: ['spaceWindowView', 'createHandoffSpatial'],
      guide: 'space.md#sending-a-window-to-another-screen',
    },
    Space: {
      summary: {
        en: 'What `createSpace` returns: the page and its rectangles, the windows you open and close, the grabs and the events.',
        fr: 'Ce que renvoie `createSpace` : la page et ses rectangles, les fenêtres que l’on ouvre et ferme, les prises et les événements.',
      },
    },
  },
} satisfies ModuleDoc
