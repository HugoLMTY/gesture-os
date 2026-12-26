import type { ModuleDoc } from '../contract'

export default {
  id: 'grid-vue',
  path: 'gesture-os/grid/vue',
  title: { en: 'Grid in Vue', fr: 'Grille avec Vue' },
  summary: {
    en: 'Vue composables for the tile grid: give your tiles as a ref, and each tile component gets its box to draw, reactive.',
    fr: 'Des composables Vue pour la grille : donnez vos tuiles dans une ref, et chaque composant de tuile reçoit de façon réactive le rectangle à dessiner.',
  },
  needs: { en: 'vue ^3.5', fr: 'vue ^3.5' },
  guide: 'grid.md',
  examples: ['grid/vue'],
  example: { file: 'grid/vue' },
  featured: ['provideGrid', 'useGridTile', 'useGrid'],
  groups: [
    {
      title: { en: 'Composables', fr: 'Composables' },
      guide: 'grid.md#vue',
      names: ['provideGrid', 'useGrid', 'useGridTile', 'gridKey', 'gridTilesKey'],
      types: ['ProvideGridOptions', 'UseGrid', 'TileParts', 'UseGridTile'],
    },
  ],
  notes: {
    provideGrid: {
      summary: {
        en: 'Creates the grid in the board component. It follows your tiles and limits, and is destroyed with the component.',
        fr: 'Crée la grille dans le composant du plateau. Elle suit vos tuiles et vos limites, et disparaît avec le composant.',
      },
      examples: [{ file: 'grid/vue' }],
      related: ['useGrid', 'useGridTile', 'createGrid'],
      guide: 'grid.md#vue',
    },
    useGridTile: {
      summary: {
        en: 'For a tile component, below the board: it mounts the tile and gives its box, which follows the pointer while the tile is dragged.',
        fr: 'Pour un composant de tuile, sous le plateau : monte la tuile et donne son rectangle, qui suit le pointeur pendant qu’on la fait glisser.',
      },
      examples: [{ file: 'grid/vue' }],
      related: ['provideGrid', 'useGrid'],
      guide: 'grid.md#vue',
    },
    useGrid: {
      summary: {
        en: 'Reads the grid from a descendant: `plan` is what to draw (the preview during a gesture, else your tiles), `busy` says a gesture is running.',
        fr: 'Lit la grille depuis un composant enfant : `plan` est ce qu’il faut dessiner (l’aperçu pendant un geste, sinon vos tuiles), `busy` indique qu’un geste est en cours.',
      },
      examples: [{ file: 'grid/vue' }],
      related: ['provideGrid', 'useGridTile', 'Grid'],
      guide: 'grid.md#vue',
    },
  },
} satisfies ModuleDoc
