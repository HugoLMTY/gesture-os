import type { ModuleDoc } from '../contract'

export default {
  id: 'layout',
  path: 'gesture-os/layout',
  title: { en: 'Menus as data', fr: 'Menus en données' },
  summary: {
    en: 'You describe docks, rails, strips, launchers and sheets in JSON. The module decides what to show, turns taps into commands and keeps floating panels out of the way. You draw.',
    fr: 'Vous décrivez docks, rails, bandes, lanceurs et tiroirs en JSON. Le module décide quoi afficher, transforme les appuis en commandes et écarte les fenêtres flottantes. C’est vous qui dessinez.',
  },
  guide: 'layout.md',
  examples: ['layout', 'layout-menus', 'layout-arrange'],
  example: { file: 'layout/minimal' },
  featured: ['createLayout', 'createLayoutCore', 'parseLayout', 'checkLayout', 'layoutCommands', 'layoutKeepOut', 'LayoutSpec'],
  groups: [
    {
      title: { en: 'Creating a layout', fr: 'Créer un layout' },
      names: ['createLayout', 'createLayoutCore', 'layoutKeepOut', 'FIT_SPARE', 'NO_INSETS', 'ZONE_TOGGLE', 'POINTER_GESTURES', 'WINDOW_GESTURES'],
      types: ['Layout', 'LayoutOptions', 'HostSize', 'LayoutCore', 'LayoutCoreOptions', 'LayoutView', 'ZoneView', 'ItemView', 'EntryView', 'LayoutEvent', 'LayoutGesture', 'LayoutPhase', 'LayoutHandler', 'LayoutHandlerOptions', 'EmitInput', 'LayoutPanels', 'LayoutSnapshot', 'Insets', 'ObstacleOptions', 'FitMetrics', 'LayoutPlace'],
      guide: 'layout.md#minimal',
    },
    {
      title: { en: 'Named arrangements', fr: 'Rangements nommés' },
      names: ['createArrangements'],
      types: ['Arrangement', 'Arrangements', 'ArrangementsState', 'ArrangementsOptions', 'ArrangementPreset'],
      guide: 'layout-arrange.md#named-arrangements',
    },
    {
      title: { en: 'Context menus', fr: 'Menus contextuels' },
      guide: 'layout.md#context-menus',
      names: ['targetOfEvent', 'formatKey'],
      types: ['LayoutMenu', 'MenuTarget', 'MenuSpec', 'MenuOpenInput', 'MenuView', 'MenuEntry', 'MenuProvider', 'MenuProviderEntry'],
    },
    {
      title: { en: 'Keyboard and hand navigation', fr: 'Navigation au clavier et à la main' },
      names: ['layoutCommands', 'LAYOUT_BINDINGS', 'LAYOUT_NAV_BINDINGS', 'LAYOUT_KEY_BINDINGS'],
      types: ['LayoutNavigation'],
      guide: 'layout.md#commands-keys-navigation',
    },
    {
      title: { en: 'The JSON format', fr: 'Le format JSON' },
      names: ['parseLayout', 'checkLayout', 'LayoutError', 'zoneKindOf', 'zoneItemsOf', 'idsOf', 'idProblem', 'conditionProblem', 'canonicalKey', 'isDetentLargestOf', 'isPlural', 'placedIds'],
      types: ['LayoutSpec', 'ZoneSpec', 'ZoneNarrow', 'ZoneFit', 'ItemSpec', 'ItemRef', 'LayoutMark', 'ItemType', 'ItemTint', 'ZoneKind', 'Side', 'LayoutText', 'Condition', 'Detent', 'DetentLargestOf', 'LayoutCheck', 'CheckLayoutOptions', 'LayoutLabel', 'LayoutPlural'],
      guide: 'layout.md#the-format',
    },
    {
      title: { en: 'Allowed values and defaults', fr: 'Valeurs permises et valeurs par défaut' },
      names: ['ZONE_KINDS', 'SIDES', 'ITEM_TYPES', 'ITEM_TINTS', 'ZONE_FITS', 'FIT_KINDS', 'WINDOW_KINDS', 'DEFAULT_SIDE', 'DEFAULT_KEEP_OUT', 'DEFAULT_INSETS', 'DEFAULT_NARROW', 'DEFAULT_DETENT_MAX', 'MAX_DETENTS', 'separator', 'spacer', 'maxZoneMarks', 'SEPARATOR', 'ID_PATTERN', 'ICON_PATTERN', 'DETENT_FIELDS', 'ZONE_PLACES', 'PLACE_KINDS', 'ACCEPT_KINDS'],
      guide: 'layout.md#spec-helpers-and-constants',
      types: ['ZonePlace'],
    },
  ],
  notes: {
    createLayout: {
      summary: {
        en: 'Creates a layout on a page element: it measures the zones, switches to the narrow variants on small screens and listens to taps and holds on the items you register.',
        fr: 'Crée un layout sur un élément de la page : il mesure les zones, passe aux variantes étroites sur petit écran et écoute les appuis simples et longs sur les éléments que vous enregistrez.',
      },
      examples: [{ file: 'layout/state' }],
      related: ['createLayoutCore', 'parseLayout', 'layoutCommands', 'createPanels', 'provideLayout'],
      guide: 'layout.md#minimal',
    },
    createLayoutCore: {
      summary: {
        en: 'The same layout without the page: what to show, what a tap does, navigation and room. Use it in tests, on a server or with a renderer that is not the DOM.',
        fr: 'Le même layout sans la page : quoi afficher, ce que fait un appui, la navigation et la place. Pour les tests, un serveur ou un rendu autre que le DOM.',
      },
      examples: [{ file: 'layout/core' }],
      related: ['createLayout', 'checkLayout'],
      guide: 'layout.md#the-view-model',
    },
    parseLayout: {
      summary: {
        en: 'Turns your JSON into a normalized layout, or throws one error that lists every problem.',
        fr: 'Transforme votre JSON en un layout normalisé, ou lève une seule erreur qui liste tous les problèmes.',
      },
      examples: [{
        code: `import { parseLayout, LayoutError } from 'gesture-os/layout'

try {
  const spec = parseLayout(json)
  console.log(Object.keys(spec.zones))
} catch (error) {
  if (error instanceof LayoutError) console.error(error.errors)
}`,
      }],
      related: ['checkLayout', 'LayoutError', 'LayoutSpec'],
      guide: 'layout.md#checking-a-layout',
    },
    checkLayout: {
      summary: {
        en: 'Lists the errors and warnings of a layout without throwing. Run it in a test so that a typo never reaches users.',
        fr: 'Liste les erreurs et les avertissements d’un layout sans lever d’erreur. À lancer dans un test pour qu’une faute de frappe n’arrive jamais aux utilisateurs.',
      },
      examples: [{ file: 'layout/check' }],
      related: ['parseLayout', 'LayoutSpec'],
      guide: 'layout.md#checking-a-layout',
    },
    layoutCommands: {
      summary: {
        en: 'Registers the six commands that move a focus through the menus, for keyboard and hand users.',
        fr: 'Enregistre les six commandes qui déplacent un focus dans les menus, pour le clavier et les mains.',
      },
      examples: [{ file: 'layout/navigation' }],
      related: ['createLayout', 'LAYOUT_BINDINGS', 'createCommands', 'attachKeys'],
      guide: 'layout.md#commands-keys-navigation',
    },
    layoutKeepOut: {
      summary: {
        en: 'Keeps floating panels away from the docked zones. It works whether the panels or the layout are created first.',
        fr: 'Écarte les fenêtres flottantes des zones ancrées. Fonctionne que les fenêtres ou le layout soient créés en premier.',
      },
      examples: [{ file: 'layout/panels' }],
      related: ['createLayout', 'createPanels'],
      guide: 'layout.md#panels-and-keepout',
    },
    LayoutSpec: {
      summary: {
        en: 'A layout once checked and normalized: its zones, its items and its modes. It is what you write as JSON.',
        fr: 'Un layout vérifié et normalisé : ses zones, ses éléments et ses modes. C’est ce que vous écrivez en JSON.',
      },
      examples: [{
        code: `import { parseLayout, type LayoutSpec } from 'gesture-os/layout'

const spec: LayoutSpec = parseLayout({
  version: 1,
  zones: { right: { kind: 'rail', items: ['layers'] } },
  items: { layers: { type: 'panel', icon: 'layers', label: 'Layers' } },
})`,
      }],
      related: ['parseLayout', 'checkLayout', 'createLayout'],
      guide: 'layout.md#the-format',
    },
    createArrangements: {
      summary: {
        en: 'Keeps several of the person’s arrangements under names, so they can switch between them without losing what they had on screen.',
        fr: 'Garde plusieurs rangements de la personne sous des noms, pour passer de l’un à l’autre sans perdre ce qui était à l’écran.',
      },
      examples: [{ file: 'layout-arrange/named' }],
      related: ['Arrangements', 'useArrangements', 'createLayout'],
      guide: 'layout-arrange.md#named-arrangements',
    },
    Arrangements: {
      summary: {
        en: 'What createArrangements returns: save what is on screen, choose a saved arrangement, rename or remove it, and keep the list with toJSON().',
        fr: 'Ce que rend createArrangements : enregistrer ce qui est à l’écran, choisir un rangement, le renommer ou le supprimer, et conserver la liste avec toJSON().',
      },
      examples: [{ file: 'layout-arrange/named' }],
      related: ['createArrangements', 'ArrangementsState'],
      guide: 'layout-arrange.md#named-arrangements',
    },
    Arrangement: {
      summary: {
        en: 'One named arrangement: its name and where the items are. Those written in your JSON are marked as presets and cannot be changed.',
        fr: 'Un rangement nommé : son nom et la place des éléments. Ceux écrits dans votre JSON sont marqués comme préréglages et ne peuvent pas être modifiés.',
      },
      examples: [{ file: 'layout-arrange/named' }],
      related: ['Arrangements', 'ArrangementPreset'],
      guide: 'layout-arrange.md#named-arrangements',
    },
    ArrangementsState: {
      summary: {
        en: 'What to draw in a list of arrangements: all of them, the one on screen and whether it has changed, and the unsaved draft that was set aside.',
        fr: 'Ce qu’il faut dessiner dans une liste de rangements : tous les rangements, celui qui est à l’écran et s’il a changé, et le brouillon non enregistré mis de côté.',
      },
      examples: [{ file: 'layout-arrange/named' }],
      related: ['createArrangements', 'useArrangements'],
      guide: 'layout-arrange.md#named-arrangements',
    },
    ArrangementsOptions: {
      summary: {
        en: 'Where the saved arrangements come from when your application starts, and the name proposed for a new one.',
        fr: 'D’où viennent les rangements enregistrés au démarrage de l’application, et le nom proposé pour un nouveau.',
      },
      examples: [{ file: 'layout-arrange/named' }],
      related: ['createArrangements'],
      guide: 'layout-arrange.md#named-arrangements',
    },
    ArrangementPreset: {
      summary: {
        en: 'A ready-made arrangement written in the layout: a label and the items of some zones.',
        fr: 'Un rangement tout prêt écrit dans le layout : un libellé et les éléments de quelques zones.',
      },
      examples: [{ file: 'layout-arrange/complete' }],
      related: ['createArrangements', 'LayoutSpec'],
      guide: 'layout-arrange.md#named-arrangements',
    },
    separator: {
      summary: {
        en: 'The ref "|" in the items of a zone or a menu: a thin line between two items of the same block.',
        fr: 'La référence "|" dans les éléments d’une zone ou d’un menu : un trait fin entre deux éléments d’un même bloc.',
      },
      examples: [{ file: 'layout-arrange/marks' }],
      related: ['spacer', 'LayoutMark'],
      guide: 'layout-arrange.md#separators-and-spacers',
    },
    SEPARATOR: {
      summary: {
        en: 'This is the former name of separator, which you should now use in its place.',
        fr: 'C’est l’ancien nom de separator, qu’il vaut mieux utiliser désormais à sa place.',
      },
      related: ['separator'],
    },
    spacer: {
      summary: {
        en: 'The ref "~" in the items of a zone: a break that sets what follows apart from what precedes, drawn as a fixed gap or stretched to push the rest to the far end.',
        fr: 'La référence "~" dans les éléments d’une zone : une coupure qui sépare ce qui suit de ce qui précède, dessinée comme un écart fixe ou étirée pour repousser le reste à l’autre bout.',
      },
      examples: [{ file: 'layout-arrange/marks' }],
      related: ['separator', 'LayoutMark'],
      guide: 'layout-arrange.md#separators-and-spacers',
    },
    maxZoneMarks: {
      summary: {
        en: 'How many separators and spacers a zone may hold in an arrangement.',
        fr: 'Le nombre de séparateurs et d’espaceurs qu’une zone peut contenir dans un rangement.',
      },
      examples: [{ file: 'layout-arrange/marks' }],
      related: ['spacer', 'LayoutCore'],
      guide: 'layout-arrange.md#separators-and-spacers',
    },
    LayoutMark: {
      summary: {
        en: 'What a person may put between the items of a zone: a separator or a spacer.',
        fr: 'Ce qu’une personne peut placer entre les éléments d’une zone : un séparateur ou un espaceur.',
      },
      examples: [{ file: 'layout-arrange/marks' }],
      related: ['separator', 'spacer', 'LayoutCore'],
      guide: 'layout-arrange.md#separators-and-spacers',
    },
    ACCEPT_KINDS: {
      summary: {
        en: 'The kinds of zone that can say accepts, so that people may put items into them: dock, rail, strip and launcher.',
        fr: 'Les sortes de zones qui peuvent déclarer accepts, pour qu’on y place des éléments : dock, barre latérale (rail), bande et lanceur.',
      },
      examples: [{ file: 'layout-arrange/drop' }],
      related: ['ZoneSpec', 'createLayout'],
      guide: 'layout-arrange.md#zones-that-accept',
    },
    ZoneSpec: {
      summary: {
        en: 'One zone of your JSON: what kind it is, which side it sits on, its items, and with accepts whether people may put their own items into it.',
        fr: 'Une zone de votre JSON : sa sorte, le côté où elle se place, ses éléments, et avec accepts le droit pour la personne d’y mettre les siens.',
      },
      examples: [{ file: 'layout-arrange/drop' }],
      related: ['ZoneView', 'LayoutSpec', 'ACCEPT_KINDS'],
      guide: 'layout-arrange.md#zones-that-accept',
    },
    ZoneView: {
      summary: {
        en: 'A zone as your renderer draws it: its entries, whether it is visible and whether it accepts items right now.',
        fr: 'Une zone telle que votre rendu la dessine : ses entrées, si elle est visible et si elle accepte des éléments à cet instant.',
      },
      examples: [{ file: 'layout-arrange/drop' }],
      related: ['ZoneSpec', 'LayoutView', 'ItemView'],
      guide: 'layout-arrange.md#zones-that-accept',
    },
    ItemSpec: {
      summary: {
        en: 'One item of your JSON: its type, label and icon, a short name for places with little room, and the conditions that show or grey it.',
        fr: 'Un élément de votre JSON : son type, son libellé et son icône, un nom court pour les endroits étroits, et les conditions qui l’affichent ou le grisent.',
      },
      examples: [{ file: 'layout-menus/short' }],
      related: ['ItemView', 'MenuSpec', 'LayoutSpec'],
      guide: 'layout-menus.md#short-names',
    },
    ItemView: {
      summary: {
        en: 'An item as your renderer draws it. A menu button says expands, is active while its menu is open, and carries a short name when the layout gives one.',
        fr: 'Un élément tel que votre rendu le dessine. Un bouton de menu annonce expands, est active tant que son menu est ouvert, et porte un nom court quand le layout en donne un.',
      },
      examples: [{ file: 'layout-menus/short' }],
      related: ['ItemSpec', 'ZoneView', 'MenuView'],
      guide: 'layout-menus.md#short-names',
    },
    MenuSpec: {
      summary: {
        en: 'A context menu of your JSON: its title, its icon and the entries it lists.',
        fr: 'Un menu contextuel de votre JSON : son titre, son icône et les entrées qu’il liste.',
      },
      examples: [{ file: 'layout/menu' }],
      related: ['MenuView', 'LayoutSpec'],
      guide: 'layout.md#context-menus',
    },
    MenuView: {
      summary: {
        en: 'The menu that is open. For a menu button or a menu bar it also says which item and zone it came from, and the rectangle to hang it from.',
        fr: 'Le menu ouvert. Pour un bouton de menu ou une barre de menus, il indique aussi l’élément et la zone d’où il vient, et le rectangle auquel l’accrocher.',
      },
      examples: [{ file: 'layout-menus/complete' }],
      related: ['LayoutMenu', 'MenuEntry', 'ItemView'],
      guide: 'layout-menus.md#a-menu-bar',
    },
    Layout: {
      summary: {
        en: 'The controller returned by createLayout: the view to draw, the registration of elements and the events.',
        fr: 'Le contrôleur rendu par createLayout : la vue à dessiner, l’enregistrement des éléments et les événements.',
      },
    },
  },
} satisfies ModuleDoc
