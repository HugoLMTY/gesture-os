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
      guide: 'layout.md#named-arrangements',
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
      types: ['LayoutSpec', 'ZoneSpec', 'ZoneNarrow', 'ZoneFit', 'ItemSpec', 'ItemRef', 'ItemType', 'ItemTint', 'ZoneKind', 'Side', 'LayoutText', 'Condition', 'Detent', 'DetentLargestOf', 'LayoutCheck', 'CheckLayoutOptions', 'LayoutLabel', 'LayoutPlural'],
      guide: 'layout.md#the-format',
    },
    {
      title: { en: 'Allowed values and defaults', fr: 'Valeurs permises et valeurs par défaut' },
      names: ['ZONE_KINDS', 'SIDES', 'ITEM_TYPES', 'ITEM_TINTS', 'ZONE_FITS', 'FIT_KINDS', 'WINDOW_KINDS', 'DEFAULT_SIDE', 'DEFAULT_KEEP_OUT', 'DEFAULT_INSETS', 'DEFAULT_NARROW', 'DEFAULT_DETENT_MAX', 'MAX_DETENTS', 'SEPARATOR', 'ID_PATTERN', 'ICON_PATTERN', 'DETENT_FIELDS', 'ZONE_PLACES', 'PLACE_KINDS', 'ACCEPT_KINDS'],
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
    Layout: {
      summary: {
        en: 'The controller returned by createLayout: the view to draw, the registration of elements and the events.',
        fr: 'Le contrôleur rendu par createLayout : la vue à dessiner, l’enregistrement des éléments et les événements.',
      },
    },
  },
} satisfies ModuleDoc
