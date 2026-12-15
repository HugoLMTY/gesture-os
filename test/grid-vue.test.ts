import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRenderer, defineComponent, h, nextTick, ref, shallowRef, type Ref } from 'vue'
import { DEFAULT_GRID, type Grid, type GridLimits, type GridTile } from '../src/grid/index.ts'
import { provideGrid, useGrid, useGridTile, type UseGrid, type UseGridTile } from '../src/grid/vue.ts'

// A renderer with no DOM: elements are small objects with listeners (enough for mount() and for dispatching pointer events).
type Fn = (ev: any) => void
class El {
  listeners = new Map<string, Set<Fn>>()
  attrs = new Map<string, string>()
  style: Record<string, string> = {}
  parentElement: El | null = null
  clientWidth = 344
  clientHeight = 520
  tag: string
  constructor(tag = 'div') { this.tag = tag }
  addEventListener(t: string, f: Fn) { (this.listeners.get(t) ?? this.listeners.set(t, new Set()).get(t)!).add(f) }
  removeEventListener(t: string, f: Fn) { this.listeners.get(t)?.delete(f) }
  count() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0) }
  hasAttribute(n: string) { return this.attrs.has(n) }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  removeAttribute(n: string) { this.attrs.delete(n) }
  contains(n: unknown) { for (let x = n as El | null; x; x = x.parentElement) if (x === this) return true; return false }
  closest() { return null }
  setPointerCapture() { /* nothing */ }
  getBoundingClientRect() { return { left: 100, top: 50, width: 344, height: 520 } }
  dispatch(type: string, props: Record<string, unknown> = {}) {
    const ev = { type, target: this, pointerId: 1, pointerType: 'mouse', button: 0, clientX: 0, clientY: 0, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, preventDefault() { /* */ }, stopPropagation() { /* */ }, ...props }
    for (let x: El | null = this; x; x = x.parentElement) for (const fn of [...(x.listeners.get(type) ?? [])]) fn({ ...ev, currentTarget: x })
  }
}
const { createApp: createFakeApp } = createRenderer<El, El>({
  createElement: (tag) => new El(tag),
  createText: () => new El('#text'),
  createComment: () => new El('#comment'),
  setText: () => undefined,
  setElementText: () => undefined,
  patchProp: () => undefined,
  insert: (child, parent) => { child.parentElement = parent },
  remove: (child) => { child.parentElement = null },
  parentNode: (n) => n.parentElement,
  nextSibling: () => null,
})

const LIMITS: GridLimits = { columns: 4, rows: 6 }
const tile = (id: string, col: number, row: number, width = 1, height = 1): GridTile => ({ id, col, row, width, height })

function mountApp(tiles: Ref<GridTile[]>) {
  const win = new El()
  const out: { grid?: Grid; view?: UseGrid; a?: UseGridTile; root?: Ref<El | null>; grip?: Ref<El | null>; host?: Ref<El | null> } = {}
  const Child = defineComponent({
    setup() {
      out.view = useGrid()
      const root = (out.root = shallowRef<El | null>(null))
      const grip = (out.grip = shallowRef<El | null>(null))
      out.a = useGridTile('A', { root: root as never, grip: grip as never })
      return () => h('div', { ref: root as never }, [h('button', { ref: grip as never })])
    },
  })
  const Parent = defineComponent({
    setup() {
      const host = (out.host = shallowRef<El | null>(null))
      out.grid = provideGrid({ tiles, limits: LIMITS, host: host as never, config: DEFAULT_GRID, window: win as never, frame: () => () => undefined })
      return () => h('div', { ref: host as never }, [h(Child)])
    },
  })
  const app = createFakeApp(Parent)
  app.mount(new El('#app'))
  return { app, win, out }
}

test('provideGrid / useGrid / useGridTile: the host is found, the tile is mounted, the plan follows the app and the gesture', async () => {
  const tiles = ref<GridTile[]>([tile('A', 0, 0), tile('B', 2, 0)])
  const { app, win, out } = mountApp(tiles)
  await nextTick()
  const { grid, view, a, root } = out as Required<typeof out>
  assert.equal(root.value!.getAttribute('data-gos-tile'), 'A')
  assert.deepEqual(view.metrics.value, { cellW: 80, cellH: 80, gap: 8 })
  assert.deepEqual(a.tile.value, tile('A', 0, 0))
  assert.deepEqual(a.box.value, { x: 0, y: 0, width: 80, height: 80 })
  assert.deepEqual(grid.tiles, tiles.value)
  assert.equal(view.busy.value, false)

  // The app changes its tiles: the grid and the plan follow.
  tiles.value = [tile('A', 1, 1), tile('B', 2, 0)]
  assert.deepEqual(grid.tiles[0], tile('A', 1, 1))
  assert.deepEqual(view.plan.value[0], tile('A', 1, 1))
  assert.deepEqual(a.box.value, { x: 88, y: 88, width: 80, height: 80 })

  // A drag: the plan is the preview, the tile's box follows the pointer, a commit comes out.
  const commits: unknown[] = []
  grid.on('commit', (c) => { commits.push(c) })
  const x = (col: number) => 100 + 88 * col + 40
  const y = (row: number) => 50 + 88 * row + 40
  root.value!.dispatch('pointerdown', { clientX: x(1), clientY: y(1) })
  win.dispatch('pointermove', { clientX: x(1) + 12, clientY: y(1) })
  win.dispatch('pointermove', { clientX: x(2), clientY: y(2) })
  assert.equal(view.busy.value, true)
  assert.equal(a.dragging.value, true)
  assert.equal(a.resizing.value, false)
  assert.deepEqual(view.plan.value.find((t) => t.id === 'A'), tile('A', 2, 2))
  assert.equal(view.track.value?.id, 'A')
  assert.deepEqual(a.box.value, { x: 176, y: 176, width: 80, height: 80 })
  win.dispatch('pointerup', { clientX: x(2), clientY: y(2) })
  assert.equal(commits.length, 1)
  assert.equal(a.dragging.value, false)
  assert.equal(view.preview.value, null)
  assert.deepEqual(view.plan.value.find((t) => t.id === 'A'), tile('A', 1, 1), 'controlled: the tile stays until the app applies the commit')

  // The grip ref comes and goes without remounting the root.
  const count = root.value!.count()
  out.grip!.value = null
  await nextTick()
  assert.equal(root.value!.count(), count)

  // The root goes away: unmounted. The app goes away: everything undone.
  const el = root.value!
  root.value = null
  await nextTick()
  assert.equal(el.count(), 0)
  app.unmount()
  assert.equal(win.count(), 0)
})

test('provideGrid follows a getter for the limits and the gap', async () => {
  const tiles = ref<GridTile[]>([tile('A', 0, 0)])
  const gap = ref<number | null>(8)
  const win = new El()
  let grid!: Grid
  const host = new El()
  const Parent = defineComponent({
    setup() {
      grid = provideGrid({ tiles, limits: () => ({ columns: gap.value === 0 ? 2 : 4, rows: 6 }), host: (() => host) as never, gap, config: DEFAULT_GRID, window: win as never })
      return () => h('div')
    },
  })
  const app = createFakeApp(Parent)
  app.mount(new El('#app'))
  await nextTick()
  assert.equal(grid.metrics?.cellW, 80)
  assert.equal(grid.metrics?.gap, 8)
  gap.value = 0
  await nextTick()
  assert.equal(grid.limits.columns, 2)
  assert.deepEqual(grid.metrics, { cellW: 172, cellH: 520 / 6, gap: 0 })
  app.unmount()
})

test('useGrid without provideGrid throws a clear error', () => {
  const Child = defineComponent({ setup() { useGrid(); return () => h('div') } })
  const app = createFakeApp(Child)
  app.config.errorHandler = (err) => { throw err }
  assert.throws(() => app.mount(new El('#app')), /provideGrid/)
})
