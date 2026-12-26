import type { ModuleDoc } from '../contract'

export default {
  id: 'panels',
  path: 'gesture-os/panels',
  title: { en: 'Floating windows', fr: 'Fenêtres flottantes' },
  summary: {
    en: 'Moves, collapses, resizes and pins windows you write yourself, keeps them inside their area and remembers where the person put them. You keep your markup and your CSS.',
    fr: 'Déplace, replie, redimensionne et épingle des fenêtres que vous écrivez, les garde dans leur zone et retient où la personne les a mises. Vous gardez votre HTML et votre CSS.',
  },
  guide: 'panels.md',
  example: {
    code: `import { createPanels, localStorageStore } from 'gesture-os/panels'

const panels = createPanels({ store: localStorageStore('app.panels.v1') })
panels.setHost(document.querySelector('#stage')!)

const logs = panels.define({
  id: 'logs',
  width: 280,
  resize: 'xy',
  defaultPosition: { anchor: 'bottom-left', x: 8, y: 8 },
})

const el = document.querySelector<HTMLElement>('#logs')!
const unmount = logs.mount({
  root: el,
  bar: el.querySelector<HTMLElement>('.bar')!,
  resize: el.querySelector<HTMLElement>('.grip')!,
})`,
  },
  featured: [
    'createPanels',
    'localStorageStore',
    'layeredStore',
    'markObstacle',
    'markOpener',
    'panelCommands',
    'createPanelsCore',
    'mergeLayouts',
  ],
  groups: [
    {
      title: { en: 'Panels', fr: 'Fenêtres' },
      guide: 'panels.md',
      names: ['createPanels', 'createPanelsCore', 'activePanel', 'contentMinWidth', 'panelCommands'],
      types: [
        'Panels', 'Panel', 'PanelsOptions', 'PanelsSnapshot', 'PanelSnapshotEntry', 'PanelMount', 'PanelMountParts',
        'UnmountOptions', 'PanelsCore', 'PanelCore', 'PanelsCoreOptions', 'PanelDef', 'PanelState', 'PanelStatus',
        'PanelCanGrow', 'StepOptions', 'ResizeOptions', 'PanelEventType', 'PanelsEvents', 'PanelsEventType',
        'PanelRefusal', 'PanelRefusalKind', 'PanelRefusalReason', 'PanelRefusalSource', 'PanelEdge',
        'PanelCommandsTarget', 'PanelCommandsOptions', 'ContentMinWidthOptions',
      ],
    },
    {
      title: { en: 'Saved layouts', fr: 'Dispositions enregistrées' },
      guide: 'panels.md#persistence',
      names: [
        'localStorageStore', 'layeredStore', 'mergeLayouts', 'sanitizeLayouts', 'sanitizeLayout', 'isValidPanelId',
        'isValidScope', 'PANEL_ID_PATTERN', 'SCOPE_PATTERN', 'MAX_PANELS_PER_SCOPE', 'clampWidth', 'clampHeight',
        'clampOpacity', 'defaultLayout', 'pickLayout', 'sameLayout',
      ],
      types: [
        'PanelStore', 'StoreResult', 'SaveOutcome', 'LocalStorageStoreOptions', 'LayeredStoreOptions', 'PanelLayout',
        'StoredLayouts', 'LayoutBounds',
      ],
    },
    {
      title: { en: 'Configuration', fr: 'Configuration' },
      guide: 'panels.md#config',
      names: ['resolvePanelsConfig', 'checkPanelsConfig', 'DEFAULT_PANELS'],
      types: ['PanelsConfig'],
    },
    {
      title: { en: 'Obstacles and Escape', fr: 'Obstacles et Échap' },
      guide: 'panels.md#obstacles',
      names: ['markObstacle', 'markOpener', 'hasOpener'],
      types: [
        'PanelObstacleOptions', 'PanelsDismissal', 'PanelDismissSource', 'DismissOptions', 'HideReopenableOptions',
      ],
    },
    {
      title: { en: 'Geometry', fr: 'Géométrie' },
      guide: 'panels.md#automatic-placement',
      names: [
        'arrangePanels', 'clampPosition', 'anchoredPosition', 'snapToEdges', 'avoidZones', 'snapToObstacles',
        'obstacleBounds', 'coveredArea', 'passThrough', 'penetration',
      ],
      types: [
        'Box', 'Point', 'Rect', 'Anchor', 'AnchoredDefault', 'ArrangeRequest', 'ArrangeOptions', 'ObstacleZone',
        'ObstacleSnap', 'PassGuard', 'PassResult',
      ],
    },
  ],
  notes: {
    createPanels: {
      summary: {
        en: 'The controller of the windows of one area: define a window, mount your element, and dragging, resizing, placement and saving are handled.',
        fr: 'Le contrôleur des fenêtres d’une zone : définissez une fenêtre, montez votre élément, et le déplacement, la taille, le placement et l’enregistrement sont pris en charge.',
      },
      examples: [{
        code: `import { createPanels, localStorageStore } from 'gesture-os/panels'

const panels = createPanels({
  store: localStorageStore('app.panels.v1'),
  autosave: false,
})
const tools = panels.define({ id: 'tools', width: 240, reopenable: true })

panels.on('dirty', (dirty) => { saveButton.disabled = !dirty })
saveButton.onclick = () => panels.save()
resetButton.onclick = () => panels.revert()
openButton.onclick = () => tools.show()`,
      }],
      related: ['localStorageStore', 'panelCommands', 'providePanels', 'Panel'],
      guide: 'panels.md#quick-start',
    },
    localStorageStore: {
      summary: {
        en: 'Saves window layouts in the browser’s local storage under one key. The shortest way to keep them after a reload.',
        fr: 'Enregistre la disposition des fenêtres dans le stockage local du navigateur, sous une seule clé. Le plus court pour la retrouver après un rechargement.',
      },
      examples: [{
        code: `import { createPanels, localStorageStore } from 'gesture-os/panels'

const panels = createPanels({
  store: localStorageStore('app.panels.v1'),
  scope: \`map:\${mapId}\`,   // one layout per map
})`,
      }],
      related: ['layeredStore', 'createPanels', 'PanelStore'],
      guide: 'panels.md#persistence',
    },
    layeredStore: {
      summary: {
        en: 'Puts a local cache in front of your server: windows appear at once, and a save the server missed is sent again.',
        fr: 'Place un cache local devant votre serveur : les fenêtres s’affichent tout de suite, et un enregistrement que le serveur n’a pas reçu est renvoyé.',
      },
      examples: [{
        code: `import { createPanels, layeredStore, localStorageStore, type PanelStore } from 'gesture-os/panels'

const server: PanelStore = {
  load: (scope) => fetch(\`/layouts/\${scope}\`).then((r) => r.json()),
  save: (scope, changed) =>
    fetch(\`/layouts/\${scope}\`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(changed),
    }).then((r) => (r.ok ? 'saved' : 'offline')),
}

const panels = createPanels({
  store: layeredStore(localStorageStore('app.panels.v1'), server),
})`,
      }],
      related: ['localStorageStore', 'mergeLayouts', 'PanelStore'],
      guide: 'panels.md#persistence',
    },
    markObstacle: {
      summary: {
        en: 'Marks an element that no window may cover, such as a toolbar: windows slide around it and stick to it. It returns the function that removes the mark.',
        fr: 'Marque un élément qu’aucune fenêtre ne doit couvrir, comme une barre d’outils : les fenêtres le contournent et s’y aimantent. Renvoie la fonction qui retire la marque.',
      },
      examples: [{
        code: `import { markObstacle } from 'gesture-os/panels'

const unmark = markObstacle(document.querySelector<HTMLElement>('.toolbar')!, {
  gap: 12,
})

// when the toolbar goes away
unmark()`,
      }],
      related: ['markOpener', 'createPanels', 'usePanelObstacle', 'vPanelObstacle'],
      guide: 'panels.md#obstacles',
    },
    markOpener: {
      summary: {
        en: 'Says which button opens a window again, so that a third quick Escape may close it. It does not wire the click.',
        fr: 'Indique quel bouton rouvre une fenêtre, pour qu’un troisième Échap rapide puisse la fermer. Le clic reste à brancher.',
      },
      examples: [{
        code: `import { markOpener } from 'gesture-os/panels'

const button = document.querySelector<HTMLElement>('#layers-button')!
const unmark = markOpener(button, 'layers')

button.addEventListener('click', () => panels.get('layers')?.toggle())`,
      }],
      related: ['hasOpener', 'markObstacle', 'usePanelOpener'],
      guide: 'panels.md#escape-collapse-then-close',
    },
    panelCommands: {
      summary: {
        en: 'Registers ready-made commands (pin, collapse, close, save…) so that keys or gestures can drive the windows. You choose the shortcuts.',
        fr: 'Enregistre des commandes toutes prêtes (épingler, replier, fermer, enregistrer…) pour piloter les fenêtres au clavier ou par gestes. Les raccourcis restent à votre choix.',
      },
      examples: [{
        code: `import { createCommands, attachKeys, resolveBindings } from 'gesture-os'
import { createPanels, panelCommands } from 'gesture-os/panels'

const panels = createPanels()
const commands = createCommands({
  bindings: resolveBindings({
    'panel.pin': ['key:Alt+L'],
    'panel.collapse': ['key:Alt+C'],
  }),
})
const unregister = panelCommands(panels, commands)
attachKeys(window, commands)`,
      }],
      related: ['createCommands', 'activePanel', 'createPanels'],
      guide: 'panels.md#panel-commands',
    },
    createPanelsCore: {
      summary: {
        en: 'The same engine without the DOM, for windows drawn on a canvas, in a game or in a test: you report sizes and draw the rectangles.',
        fr: 'Le même moteur sans DOM, pour des fenêtres dessinées sur un canvas, dans un jeu ou dans un test : vous donnez les tailles et dessinez les rectangles.',
      },
      examples: [{
        code: `import { createPanelsCore } from 'gesture-os/panels'

const core = createPanelsCore({ autosave: false })
const logs = core.define({ id: 'logs', width: 200 })

core.setHostBox({ width: 800, height: 600 })
core.reportGeometry('logs', { width: 200, height: 120 })

logs.moveTo(100, 40)
draw(logs.rect)`,
      }],
      related: ['createPanels', 'PanelsCore', 'arrangePanels'],
      guide: 'panels.md#without-the-dom',
    },
    mergeLayouts: {
      summary: {
        en: 'For your server: adds the layouts a client sends to the stored ones, window by window, after checking them.',
        fr: 'Pour votre serveur : ajoute aux dispositions enregistrées celles qu’envoie un client, fenêtre par fenêtre, après les avoir vérifiées.',
      },
      examples: [{
        code: `import { mergeLayouts, isValidScope } from 'gesture-os/panels'

app.put('/layouts/:scope', (req, res) => {
  if (!isValidScope(req.params.scope)) return res.status(400).end()
  const stored = db.get(req.params.scope) ?? {}
  db.set(req.params.scope, mergeLayouts(stored, req.body))
  res.json({ ok: true })
})`,
      }],
      related: ['sanitizeLayouts', 'isValidScope', 'layeredStore'],
      guide: 'panels.md#on-the-server',
    },
    Panels: {
      summary: {
        en: 'What `createPanels` returns: define and look up windows, save or revert the arrangement, add obstacles, listen to changes.',
        fr: 'Ce que renvoie `createPanels` : définir et retrouver les fenêtres, enregistrer la disposition ou revenir en arrière, ajouter des obstacles, écouter les changements.',
      },
    },
    Panel: {
      summary: {
        en: 'One window: mount its element, then move, resize, collapse, pin, show or hide it from code.',
        fr: 'Une fenêtre : montez son élément, puis déplacez-la, redimensionnez-la, repliez-la, épinglez-la, affichez-la ou masquez-la depuis le code.',
      },
    },
  },
} satisfies ModuleDoc
