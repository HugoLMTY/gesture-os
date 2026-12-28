declare const hostEl: HTMLElement
declare const spec: unknown
declare const appState: { canUndo: boolean }
// ---8<---
import { createApp, defineComponent, h, ref } from 'vue'
import { createLayout, type ZoneView, type ItemView } from 'gesture-os/layout'
import { provideLayout, useLayout, useLayoutItem, useLayoutZone, watchLayoutState } from 'gesture-os/layout/vue'

const Button = defineComponent({
  props: { item: { type: Object as () => ItemView, required: true }, zone: { type: String, required: true } },
  setup(props) {
    const { layout } = useLayout()
    const el = ref<HTMLElement | null>(null)
    useLayoutItem(() => props.item.id, el, () => props.zone)        // tap, hold, doubleTap, drag
    return () => h('button', {
      ref: el,
      disabled: !props.item.enabled,
      'aria-label': props.item.ariaLabel ?? props.item.label,
      [props.item.expands ? 'aria-expanded' : 'aria-pressed']: String(props.item.active),
      onClick: (e: MouseEvent) => { if (e.detail === 0) layout.emit(props.item.id, 'tap', { source: 'key' }) },
    }, props.item.label)
  },
})

const Zone = defineComponent({
  props: { zone: { type: Object as () => ZoneView, required: true } },
  setup(props) {
    const el = ref<HTMLElement | null>(null)
    useLayoutZone(() => props.zone.id, el)
    return () => h('nav', { ref: el, 'data-zone': props.zone.id }, props.zone.entries.flatMap((entry) =>
      entry.type === 'separator' ? [h('hr')]
        : entry.type === 'spacer' ? [h('span', { style: 'flex: 1' })]
        : (entry.type === 'group' ? entry.items : [entry.item]).map((item) => h(Button, { key: item.id, item, zone: props.zone.id }))))
  },
})

const Zones = defineComponent({
  setup() {
    const { view } = useLayout()                                   // a shallow ref of the view
    return () => view.value.zones.filter((z) => z.visible).map((zone) => h(Zone, { key: zone.id, zone }))
  },
})

createApp(defineComponent({
  setup() {
    const layout = provideLayout(createLayout(hostEl, spec, { state: () => appState }))
    watchLayoutState(() => appState, layout)                       // refresh when it changes
    return () => h(Zones)
  },
})).mount(document.body.appendChild(document.createElement('div')))
