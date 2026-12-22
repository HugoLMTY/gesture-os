import type { ModuleDoc } from '../contract'

export default {
  id: 'home',
  path: 'gesture-os/home',
  title: { en: 'Home screen', fr: 'Écran d’accueil' },
  summary: {
    en: 'A home screen kept in one document: pages of application icons and widgets, pages that are an application, backdrops, in portrait and landscape. You draw it.',
    fr: 'Un écran d’accueil tenu dans un seul document : des pages d’icônes d’application et de widgets, des pages qui sont une application, des fonds, en portrait et en paysage. C’est vous qui le dessinez.',
  },
  guide: 'home.md',
  example: {
    code: `import { createHome } from 'gesture-os/home'

const home = createHome({
  rules: { limits: { columns: 4, rows: 6 } },
  doc: { v: 1, pages: [{ id: 'main', kind: 'grid', tiles: [
    { id: 'weather', type: 'widget', ref: 'weather', col: 0, row: 0, width: 2, height: 2 },
  ] }] },
})

home.tiles()                              // the tiles to draw now
home.on('tile', ({ tile }) => openWidget(tile.ref))
home.activate('main', 'weather')          // a widget tile emits 'tile'`,
  },
  featured: ['createHome', 'sanitizeHome', 'movedTile', 'tilesInView', 'homeCommands'],
  groups: [
    { title: { en: 'Controller', fr: 'Contrôleur' }, names: ['createHome'], types: ['Home', 'HomeOptions', 'HomeEvents', 'HomeEventType'], guide: 'home.md#quick-start' },
    {
      title: { en: 'The document', fr: 'Le document' },
      names: ['sanitizeHome', 'sameHome', 'MAX_HOME_PAGES', 'MAX_TILE_OPTIONS_BYTES', 'MAX_PAGE_DATA_BYTES'],
      types: ['HomeDoc', 'HomePage', 'HomeTile', 'HomeRules', 'HomeKind'],
      guide: 'home.md#the-document',
    },
    { title: { en: 'Changing the document', fr: 'Modifier le document' }, names: ['withTile', 'withoutTile', 'withPage', 'withoutPage', 'movedPage', 'movedTile'], guide: 'home.md#changing-the-document' },
    { title: { en: 'Portrait and landscape', fr: 'Portrait et paysage' }, names: ['tilesInView', 'landscapeOf', 'landscapeLimits', 'withOwnLandscape', 'withAutoLandscape'], guide: 'home.md#portrait-and-landscape' },
    { title: { en: 'Commands', fr: 'Commandes' }, names: ['homeCommands'], types: ['HomeCommandsOptions'], guide: 'home.md#commands' },
  ],
  notes: {
    createHome: {
      summary: {
        en: 'Creates the controller of a home screen: it follows the document, keeps track of the current page and, with applications, opens and shows them.',
        fr: 'Crée le contrôleur d’un écran d’accueil : il suit le document, retient la page courante et, avec des applications, les ouvre et les affiche.',
      },
      examples: [{
        code: `import { createApps } from 'gesture-os/apps'
import { createHome } from 'gesture-os/home'

const apps = createApps()
apps.register({ id: 'clock', name: 'Clock' })

const home = createHome({
  rules: { limits: { columns: 4, rows: 6 } },
  apps,
  doc: { v: 1, pages: [{ id: 'main', kind: 'grid', tiles: [
    { id: 'clock', type: 'app', ref: 'clock', col: 0, row: 0, width: 1, height: 1 },
  ] }] },
})
home.activate('main', 'clock')   // opens the application`,
      }],
      related: ['sanitizeHome', 'createApps', 'createPages', 'provideHome'],
      guide: 'home.md#quick-start',
    },
    sanitizeHome: {
      summary: {
        en: 'Reads any value into a valid home document and never throws. Run it on your server with the same rules as the page, so both keep the same result.',
        fr: 'Transforme n’importe quelle valeur en un document d’accueil valide, sans jamais lever d’erreur. À lancer sur votre serveur avec les mêmes règles que la page, pour garder le même résultat.',
      },
      examples: [{
        code: `import { sanitizeHome } from 'gesture-os/home'

const rules = { limits: { columns: 4, rows: 6 }, uniqueRef: true }
const clean = sanitizeHome(JSON.parse(body), rules)`,
      }],
      related: ['createHome', 'sameHome'],
      guide: 'home.md#on-the-server',
    },
    movedTile: {
      summary: {
        en: 'Gives a new document with a tile moved to the first free place of another page. When there is no room, you get the same document back.',
        fr: 'Rend un nouveau document où une tuile est déplacée à la première place libre d’une autre page. S’il n’y a pas de place, le même document est rendu.',
      },
      examples: [{
        code: `import { movedTile } from 'gesture-os/home'

const next = movedTile(home.doc, 'main', 'weather', 'more', false, rules)
if (next !== home.doc) home.propose(next)   // emits 'commit'; apply it with home.setDoc`,
      }],
      related: ['withTile', 'movedPage', 'createHome'],
      guide: 'home.md#changing-the-document',
    },
    tilesInView: {
      summary: {
        en: 'Gives the tiles a screen shows for a page: in landscape, the page’s own layout when it has one, else the portrait one turned sideways.',
        fr: 'Donne les tuiles qu’un écran affiche pour une page : en paysage, la disposition propre à la page si elle en a une, sinon celle du portrait basculée.',
      },
      examples: [{
        code: `import { tilesInView } from 'gesture-os/home'

const page = home.doc.pages[0]
const tiles = tilesInView(page, window.innerWidth > window.innerHeight, rules)`,
      }],
      related: ['landscapeOf', 'withOwnLandscape', 'createHome'],
      guide: 'home.md#portrait-and-landscape',
    },
    homeCommands: {
      summary: {
        en: 'Registers next, previous, go to a page and show the home as commands. It adds no binding.',
        fr: 'Enregistre page suivante, page précédente, aller à une page et afficher l’accueil comme commandes. N’ajoute aucune liaison.',
      },
      examples: [{
        code: `import { createCommands, resolveBindings } from 'gesture-os'
import { homeCommands } from 'gesture-os/home'

const os = createCommands({ bindings: resolveBindings({ 'home.show': ['key:Escape'] }) })
const off = homeCommands(home, os, { choice: true })
os.run('home.next')`,
      }],
      related: ['createHome', 'pageCommands', 'appCommands', 'createCommands'],
      guide: 'home.md#commands',
    },
    Home: {
      summary: {
        en: 'The controller returned by createHome: the document, the current page, the tiles to draw and the events.',
        fr: 'Le contrôleur rendu par createHome : le document, la page courante, les tuiles à dessiner et les événements.',
      },
    },
    HomeDoc: {
      summary: {
        en: 'The whole home screen as one JSON value you can store: its pages and their tiles.',
        fr: 'Tout l’écran d’accueil en une valeur JSON que l’on peut enregistrer : ses pages et leurs tuiles.',
      },
    },
  },
} satisfies ModuleDoc
