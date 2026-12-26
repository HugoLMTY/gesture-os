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
  example: {
    code: `import { ref } from 'vue'
import { provideGrid } from 'gesture-os/grid/vue'
import type { GridTile } from 'gesture-os/grid'

const board = ref<HTMLElement | null>(null)
const tiles = ref<GridTile[]>([{ id: 'clock', col: 0, row: 0, width: 2, height: 1 }])

const grid = provideGrid({
  tiles,
  limits: { columns: 4, rows: 12 },
  host: board,
  cells: 'square',
})
grid.on('commit', ({ tiles: next }) => { tiles.value = next })`,
  },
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
      examples: [{
        code: `import { ref } from 'vue'
import { provideGrid } from 'gesture-os/grid/vue'

const board = ref<HTMLElement | null>(null)
const grid = provideGrid({ tiles, limits, host: board, cells: 'square' })

grid.on('commit', ({ tiles: next }) => { tiles.value = next })`,
      }],
      related: ['useGrid', 'useGridTile', 'createGrid'],
      guide: 'grid.md#vue',
    },
    useGridTile: {
      summary: {
        en: 'For a tile component, below the board: it mounts the tile and gives its box, which follows the pointer while the tile is dragged.',
        fr: 'Pour un composant de tuile, sous le plateau : monte la tuile et donne son rectangle, qui suit le pointeur pendant qu’on la fait glisser.',
      },
      examples: [{
        code: `import { ref } from 'vue'
import { useGridTile } from 'gesture-os/grid/vue'

const props = defineProps<{ id: string }>()
const root = ref<HTMLElement | null>(null)
const grip = ref<HTMLElement | null>(null)
const corner = ref<HTMLElement | null>(null)

const { box, dragging, resizing } = useGridTile(() => props.id, {
  root,
  grip,
  resize: corner,
})`,
      }],
      related: ['provideGrid', 'useGrid'],
      guide: 'grid.md#vue',
    },
    useGrid: {
      summary: {
        en: 'Reads the grid from a descendant: `plan` is what to draw (the preview during a gesture, else your tiles), `busy` says a gesture is running.',
        fr: 'Lit la grille depuis un composant enfant : `plan` est ce qu’il faut dessiner (l’aperçu pendant un geste, sinon vos tuiles), `busy` indique qu’un geste est en cours.',
      },
      examples: [{
        code: `import { useGrid } from 'gesture-os/grid/vue'

const { grid, plan, busy, metrics } = useGrid()

const add = () => grid.placeAt({ id: 'photo', col: 0, row: 0, width: 2, height: 2 })`,
      }],
      related: ['provideGrid', 'useGridTile', 'Grid'],
      guide: 'grid.md#vue',
    },
  },
} satisfies ModuleDoc
