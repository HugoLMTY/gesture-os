import type { ModuleDoc } from '../contract'

export default {
  id: 'pages',
  path: 'gesture-os/pages',
  title: { en: 'Pages', fr: 'Pages' },
  summary: {
    en: 'Keeps a list of pages and which one is current: next, previous, return after a while without activity, and a track the user drags. You draw the pages.',
    fr: 'Tient une liste de pages et celle qui est courante : suivante, précédente, retour après un moment sans activité et une piste que l’on fait glisser. C’est vous qui dessinez les pages.',
  },
  guide: 'pages.md',
  example: {
    code: `import { createPages, attachPager } from 'gesture-os/pages'

const pages = createPages({
  pages: [{ id: 'home', name: 'Home' }, { id: 'media', name: 'Media' }],
  config: { idleMs: 60_000, idlePage: 'home' },
})
const track = document.querySelector<HTMLElement>('#track')!
const draw = () => {
  const at = pages.index + pages.drag.offset
  track.style.transform = \`translateX(\${-at * 100}%)\`
}
pages.on('change', draw)
pages.on('drag', draw)
attachPager(document.querySelector<HTMLElement>('#viewport')!, pages)
draw()`,
  },
  featured: ['createPages', 'attachPager', 'pageCommands', 'resolvePagesConfig'],
  groups: [
    { title: { en: 'Controller', fr: 'Contrôleur' }, names: ['createPages'], types: ['Pages', 'PagesOptions', 'PageDef', 'PageWhy', 'PagesDrag', 'PagesEvents', 'PagesEventType', 'PagesApps'], guide: 'pages.md#the-model' },
    { title: { en: 'Dragging the track', fr: 'Faire glisser la piste' }, names: ['attachPager', 'PAGER_NO_DRAG'], types: ['PagerOptions'], guide: 'pages.md#dragging-the-track' },
    { title: { en: 'Commands', fr: 'Commandes' }, names: ['pageCommands'], types: ['PageCommandsHost', 'PageCommandsOptions'], guide: 'pages.md#commands' },
    { title: { en: 'Configuration', fr: 'Configuration' }, names: ['resolvePagesConfig', 'checkPagesConfig', 'DEFAULT_PAGES'], types: ['PagesConfig'], guide: 'pages.md#config' },
  ],
  notes: {
    createPages: {
      summary: {
        en: 'Creates the controller that holds the pages and the current one. Use it for a row of screens, tabs or a carousel; you render from its state and events.',
        fr: 'Crée le contrôleur qui tient les pages et la page courante. Pour une rangée d’écrans, des onglets ou un carrousel : vous dessinez à partir de son état et de ses événements.',
      },
      examples: [{
        code: `import { createPages } from 'gesture-os/pages'

const pages = createPages({
  pages: [{ id: 'home' }, { id: 'media' }, { id: 'drafts', on: false }],
  config: { loop: false },
})
pages.on('change', ({ current, why }) => render(current, why))
pages.next()          // true: now on 'media'
pages.next()          // false: last shown page, and no loop`,
      }],
      related: ['attachPager', 'pageCommands', 'providePages', 'createHome'],
      guide: 'pages.md#quick-start',
    },
    attachPager: {
      summary: {
        en: 'Lets a pointer drag an element to move the track of pages. Buttons, sliders, canvases and scrolling areas keep their own gestures.',
        fr: 'Permet de faire glisser la piste des pages au pointeur sur un élément. Les boutons, les curseurs, les canevas et les zones qui défilent gardent leurs propres gestes.',
      },
      examples: [{
        code: `import { attachPager } from 'gesture-os/pages'

const viewport = document.querySelector<HTMLElement>('#viewport')!
const detach = attachPager(viewport, pages, {
  axis: 'x',
  grab: '[data-pages-grab]',   // a drag starts only inside such an element
  noGrab: '.map',              // and never from here
})`,
      }],
      related: ['createPages', 'PAGER_NO_DRAG'],
      guide: 'pages.md#dragging-the-track',
    },
    pageCommands: {
      summary: {
        en: 'Registers next, previous and go to a page as commands, so that keys, hands or buttons can be bound to them. It adds no binding itself.',
        fr: 'Enregistre page suivante, page précédente et aller à une page comme commandes, pour y lier des touches, des mains ou des boutons. N’ajoute aucune liaison elle-même.',
      },
      examples: [{
        code: `import { createCommands, resolveBindings } from 'gesture-os'
import { pageCommands } from 'gesture-os/pages'

const os = createCommands({
  bindings: resolveBindings({ 'pages.next': ['key:ArrowRight'], 'pages.prev': ['key:ArrowLeft'] }),
})
const off = pageCommands(pages, os, { choice: true })   // off() unregisters
os.run('pages.go', { id: 'media' })`,
      }],
      related: ['createPages', 'createCommands', 'homeCommands'],
      guide: 'pages.md#commands',
    },
    resolvePagesConfig: {
      summary: {
        en: 'Merges the pages settings of your app file and of the user into one complete configuration. Invalid values are ignored.',
        fr: 'Fusionne les réglages des pages venant du fichier de l’application et de l’utilisateur en une configuration complète. Les valeurs invalides sont ignorées.',
      },
      examples: [{
        code: `import { createPages, resolvePagesConfig } from 'gesture-os/pages'

const config = resolvePagesConfig(
  { pages: { idleMs: 60_000 } },   // app file
  { pages: { loop: false } },      // user settings
)
const pages = createPages({ pages: list, config })`,
      }],
      related: ['checkPagesConfig', 'DEFAULT_PAGES', 'createPages'],
      guide: 'pages.md#config',
    },
    Pages: {
      summary: {
        en: 'The controller returned by createPages: the list, the current page, the drag and the events.',
        fr: 'Le contrôleur rendu par createPages : la liste, la page courante, le glissement et les événements.',
      },
    },
    checkPagesConfig: {
      summary: {
        en: 'Lists what is wrong in the pages settings, as readable messages. An empty list means they are clean.',
        fr: 'Liste ce qui ne va pas dans les réglages des pages, en messages lisibles. Une liste vide veut dire que tout est bon.',
      },
    },
  },
} satisfies ModuleDoc
