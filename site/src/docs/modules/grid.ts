import type { ModuleDoc } from '../contract'

export default {
  id: 'grid',
  path: 'gesture-os/grid',
  title: { en: 'Tile grid', fr: 'Grille de tuiles' },
  summary: {
    en: 'A dashboard of tiles on whole cells that the person can move, resize and fill from a tray. Your app owns the tiles, and a server can check a layout with the same rules.',
    fr: 'Un tableau de bord fait de tuiles sur des cases entières, que la personne déplace, redimensionne et complète depuis une réserve. L’application garde les tuiles, et un serveur vérifie une disposition avec les mêmes règles.',
  },
  guide: 'grid.md',
  example: {
    code: `import { createGrid, type GridTile, type GridLimits } from 'gesture-os/grid'

let tiles: GridTile[] = [
  { id: 'clock', col: 0, row: 0, width: 2, height: 1 },
  { id: 'music', col: 0, row: 1, width: 2, height: 2 },
]
const limits: GridLimits = { columns: 4, rows: 12 }

const grid = createGrid({ limits, tiles, cells: 'square' })
grid.setHost(document.querySelector('#board')!)
for (const tile of tiles) grid.mount({ id: tile.id, root: elementOf(tile.id) })

grid.on('metrics', () => render(tiles))                 // place each with grid.box(tile)
grid.on('preview', (plan) => render(plan ?? tiles))
grid.on('commit', ({ tiles: next }) => {
  tiles = next
  grid.setTiles(next)
  render(next)
})`,
  },
  featured: ['createGrid', 'sanitizeGrid', 'firstFreeSpot', 'resolveGrid', 'fitSize', 'transposed', 'resolveGridConfig'],
  groups: [
    {
      title: { en: 'Grid', fr: 'Grille' },
      guide: 'grid.md',
      names: ['createGrid'],
      types: [
        'Grid', 'GridOptions', 'GridMount', 'GridMountParts', 'GridEvents', 'GridEventType', 'GridTrack', 'GridCommit',
        'GridRefusal', 'GridHoldProgress', 'GridKind', 'GridSource',
      ],
    },
    {
      title: { en: 'Configuration', fr: 'Configuration' },
      guide: 'grid.md#config',
      names: ['resolveGridConfig', 'checkGridConfig', 'DEFAULT_GRID'],
      types: ['GridConfig'],
    },
    {
      title: { en: 'Editing a layout', fr: 'Modifier une disposition' },
      guide: 'grid.md#the-model',
      names: ['resolveGrid', 'moveTile', 'resizeTile', 'placeTile', 'removeTile', 'firstFreeSpot', 'sanitizeGrid'],
      types: ['GridTile', 'GridLimits', 'SanitizeGridOptions'],
    },
    {
      title: { en: 'Sizes', fr: 'Tailles' },
      guide: 'grid.md#allowed-sizes',
      names: ['fitSize', 'clampTile', 'tileBounds', 'maxHeightFor', 'maxWidthFor'],
      types: ['CellSize', 'SizeRange'],
    },
    {
      title: { en: 'Cells and pixels', fr: 'Cases et pixels' },
      guide: 'grid.md#pure-geometry',
      names: ['gridMetrics', 'tileBox', 'cellAt', 'tileAtCell', 'snapOrigin', 'snapSize'],
      types: ['TileBox', 'GridMetrics'],
    },
    {
      title: { en: 'Layout queries and refusals', fr: 'Questions sur la disposition et refus' },
      guide: 'grid.md#pure-geometry',
      names: [
        'rowsToShow', 'usedRows', 'sameLayout', 'tilesOverlap', 'transposed', 'transposedRange', 'positionRefusals',
        'sizeRefusals', 'sizeLabel', 'edgeScrollSpeed',
      ],
      types: ['RowsToShow', 'GridEdge', 'GridRefusalReason', 'PositionRefusal', 'SizeRefusal'],
    },
  ],
  notes: {
    createGrid: {
      summary: {
        en: 'The controller of one grid: it reads the pointer, shows where tiles would land and tells you what the person did. You apply the change.',
        fr: 'Le contrôleur d’une grille : il lit le pointeur, montre où les tuiles iraient et vous dit ce que la personne a fait. C’est vous qui appliquez le changement.',
      },
      examples: [{
        code: `import { createGrid } from 'gesture-os/grid'

const grid = createGrid({ limits: { columns: 4, rows: 12 }, tiles, keys: true })
grid.setHost(document.querySelector('#board')!)
grid.mount({ id: 'clock', root: tileEl, grip: gripEl, resize: cornerEl })

grid.on('commit', ({ tiles: next }) => save(next))
grid.on('select', ({ id, double }) => (double ? openSettings(id) : focus(id)))
grid.on('refused', ({ id, reason, fresh }) => { if (fresh) flash(id, reason) })

grid.moveTo('clock', 2, 0)   // the same rules as with the pointer`,
      }],
      related: ['provideGrid', 'firstFreeSpot', 'sanitizeGrid', 'Grid'],
      guide: 'grid.md#quick-start',
    },
    sanitizeGrid: {
      summary: {
        en: 'Reads a layout you did not write, from a server or an old save: bad entries are dropped, sizes are brought within bounds and overlaps removed. It never throws.',
        fr: 'Lit une disposition venue d’ailleurs, d’un serveur ou d’un ancien enregistrement : les entrées incorrectes sont écartées, les tailles ramenées dans les bornes et les chevauchements supprimés. Ne lève jamais d’erreur.',
      },
      examples: [{
        code: `import { sanitizeGrid, type GridLimits } from 'gesture-os/grid'

const limits: GridLimits = { columns: 6, rows: 12 }

const tiles = sanitizeGrid(request.body, limits, {
  accept: (id) => knownWidgets.has(id),
})`,
      }],
      related: ['resolveGrid', 'clampTile', 'createGrid'],
      guide: 'grid.md#on-the-server',
    },
    firstFreeSpot: {
      summary: {
        en: 'Finds the first place where a new tile fits without pushing any other, or `null` when the grid is full. For adding a tile with a tap.',
        fr: 'Trouve la première place où une nouvelle tuile tient sans pousser les autres, ou `null` quand la grille est pleine. Pour ajouter une tuile d’un tap.',
      },
      examples: [{
        code: `import { firstFreeSpot } from 'gesture-os/grid'

const size = { width: 2, height: 2 }
const spot = firstFreeSpot(grid.tiles, size, limits)
if (spot) grid.placeAt({ id: 'photo', ...spot, ...size })`,
      }],
      related: ['createGrid', 'placeTile', 'fitSize'],
      guide: 'grid.md#dropping-from-a-tray',
    },
    resolveGrid: {
      summary: {
        en: 'Removes overlaps: the pinned tile stays put and the others move down. Returns `null` when a tile would leave the grid.',
        fr: 'Supprime les chevauchements : la tuile désignée reste en place et les autres descendent. Renvoie `null` quand une tuile sortirait de la grille.',
      },
      examples: [{
        code: `import { resolveGrid, type GridTile } from 'gesture-os/grid'

const limits = { columns: 4, rows: 12 }
const tiles: GridTile[] = [
  { id: 'clock', col: 0, row: 0, width: 2, height: 1 },
  { id: 'new', col: 0, row: 0, width: 2, height: 2 },
]

const next = resolveGrid(tiles, 'new', limits)   // "clock" goes under "new"`,
      }],
      related: ['moveTile', 'placeTile', 'tilesOverlap'],
      guide: 'grid.md#the-model',
    },
    fitSize: {
      summary: {
        en: 'Gives the allowed size closest to the one asked for a tile, keeping as many cells as possible.',
        fr: 'Donne la taille autorisée la plus proche de celle demandée pour une tuile, en gardant le plus de cases possible.',
      },
      examples: [{
        code: `import { fitSize, type GridLimits } from 'gesture-os/grid'

const limits: GridLimits = {
  columns: 4,
  rows: 12,
  sizeOf: () => ({ min: { w: 1, h: 1 }, max: { w: 4, h: 2 } }),
}

const size = fitSize('clock', limits, 3, 5)   // { width: 3, height: 2 }`,
      }],
      related: ['clampTile', 'tileBounds', 'maxHeightFor'],
      guide: 'grid.md#allowed-sizes',
    },
    transposed: {
      summary: {
        en: 'Swaps columns and rows of a tile, so that one saved layout serves portrait and landscape. Applying it twice gives the tile back.',
        fr: 'Échange les colonnes et les lignes d’une tuile, pour qu’une seule disposition enregistrée serve en portrait et en paysage. L’appliquer deux fois redonne la tuile.',
      },
      examples: [{
        code: `import { transposed } from 'gesture-os/grid'

const landscape = innerWidth > innerHeight
grid.setLimits(landscape ? { columns: 12, rows: 6 } : { columns: 6, rows: 12 })
grid.setTiles(landscape ? tiles.map(transposed) : tiles)

grid.on('commit', ({ tiles: next }) => save(landscape ? next.map(transposed) : next))`,
      }],
      related: ['transposedRange', 'createGrid'],
      guide: 'grid.md#portrait-and-landscape',
    },
    resolveGridConfig: {
      summary: {
        en: 'Reads the `grid` section of one or several configuration layers and returns a complete configuration.',
        fr: 'Lit la section `grid` d’une ou plusieurs couches de configuration et renvoie une configuration complète.',
      },
      examples: [{
        code: `import { createGrid, resolveGridConfig } from 'gesture-os/grid'
import app from 'virtual:gesture-os-config'

const grid = createGrid({
  limits: { columns: 4, rows: 12 },
  config: () => resolveGridConfig(app, userPrefs),
})`,
      }],
      related: ['checkGridConfig', 'DEFAULT_GRID', 'createGrid'],
      guide: 'grid.md#config',
    },
    Grid: {
      summary: {
        en: 'What `createGrid` returns: give it the tiles and their elements, ask for moves from code, and listen to what the person does.',
        fr: 'Ce que renvoie `createGrid` : on lui donne les tuiles et leurs éléments, on demande des déplacements depuis le code et on écoute ce que fait la personne.',
      },
    },
  },
} satisfies ModuleDoc
