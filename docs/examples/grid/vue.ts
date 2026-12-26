import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
// ---8<---
import { createApp, defineComponent, h, ref, shallowRef } from 'vue'
import { provideGrid, useGrid, useGridTile } from 'gesture-os/grid/vue'

const Tile = defineComponent({
  props: { id: { type: String, required: true } },
  setup(props) {
    const root = ref<HTMLElement | null>(null)
    const grip = ref<HTMLElement | null>(null)
    const corner = ref<HTMLElement | null>(null)
    // mounts the tile whenever `root` exists, and unmounts it with the component
    const { box, dragging } = useGridTile(() => props.id, { root, grip, resize: corner })
    return () => box.value && h('article', {
      ref: root,
      class: { tile: true, dragging: dragging.value },
      style: {
        position: 'absolute',
        transform: `translate(${box.value.x}px, ${box.value.y}px)`,
        width: `${box.value.width}px`,
        height: `${box.value.height}px`,
      },
    }, [
      h('button', { ref: grip, class: 'grip' }, 'Move'),
      props.id,
      h('button', { ref: corner, class: 'corner' }, 'Resize'),
    ])
  },
})

// a descendant of the component that called provideGrid
const Tiles = defineComponent({
  setup() {
    const { plan } = useGrid()                   // the preview during a gesture, else your tiles
    return () => plan.value.map(({ id }) => h(Tile, { key: id, id }))
  },
})

const Board = defineComponent({
  setup() {
    const host = ref<HTMLElement | null>(null)
    const mine = shallowRef(tiles)
    const grid = provideGrid({ tiles: mine, limits, host })      // refs, getters or plain values
    grid.on('commit', ({ tiles: next }) => { mine.value = next })
    // the host needs a size and a position: the grid reads the first and places tiles against the second
    return () => h('div', { ref: host, style: { position: 'relative', height: '480px' } }, h(Tiles))
  },
})

createApp(Board).mount(board)
