<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useMastokLocale } from 'mastok'
import { MHandoff, MHandoffHandle, MHandoffSpatial, useReducedMotion } from 'mastok/handoff'
import type { HandoffDrag } from 'mastok/handoff'
import { createDevicePair } from './data/fakeSpatial'
import { autoplay } from './data/autoplay'
import { board, boardThumbnail } from './data/board'
import { liveStyle } from '../themes/state'

const locale = useMastokLocale()
const fr = locale.value === 'fr'
const view = computed(() => board(locale.value))
const reduced = useReducedMotion(() => undefined)

const root = useTemplateRef<HTMLElement>('root')
const bands = useTemplateRef<{ drag: HandoffDrag }[]>('bands')
const hosts = useTemplateRef<{ host: HTMLElement | null }[]>('hosts')
const hostOf = (i: number) => hosts.value?.[i]?.host ?? null

// Two fake screens wired in memory. An app passes `handoff` and `handoff.spatial` of gesture-os instead.
const screens = [
  { id: 'desk', name: fr ? 'Écran du bureau' : 'Studio screen', edge: 'right' as const, host: () => hostOf(0), image: '' },
  { id: 'tablet', name: fr ? 'Tablette du salon' : 'Living room tablet', edge: 'left' as const, host: () => hostOf(1), image: '' },
] as const
const devices = createDevicePair(screens[0], screens[1])

/** The screen that has the view. */
const owner = ref(0)
const offs = devices.map((device, i) => device.handoff.on('received', () => (owner.value = i)))

const width = ref(1000)
const cardSize = computed(() => Math.round(Math.max(80, Math.min(224, width.value * 0.155))))
let observer: ResizeObserver | undefined
let stop: (() => void) | undefined
function draw() {
  if (!root.value) return
  const thumbnail = boardThumbnail(getComputedStyle(root.value))
  for (const screen of screens) (screen as { image: string }).image = thumbnail
}
// Drawn again once the new colours have settled.
let settled = 0
watch(liveStyle, () => {
  clearTimeout(settled)
  settled = window.setTimeout(draw, 1000)
})
onMounted(() => {
  draw()
  observer = new ResizeObserver(([entry]) => (width.value = entry!.contentRect.width))
  observer.observe(root.value!)
  // The scene plays by itself until someone touches it.
  stop = autoplay(() => {
    const i = owner.value
    const host = hostOf(i)
    const handle = host?.querySelector<HTMLElement>('[data-mh-handle]')
    const drag = bands.value?.[i]?.drag
    return host && handle && drag ? { host, handle, drag, spatial: devices[i]!.spatial, edge: devices[i]!.edge as 'left' | 'right' } : null
  }, reduced.value)
})
onBeforeUnmount(() => {
  stop?.()
  clearTimeout(settled)
  observer?.disconnect()
  offs.forEach((off) => off())
})
</script>

<template>
  <div ref="root" class="scene" :style="{ '--card-w': `${cardSize}px` }" @pointerdown.capture="stop?.()">
    <figure v-for="(device, i) in devices" :key="device.id" class="device" :class="`device--${device.id}`">
      <div class="device__screen">
        <MHandoff ref="bands" :handoff="device.handoff" :band="width > 560">
          <MHandoffSpatial
            ref="hosts"
            :handoff="device.handoff"
            :spatial="device.spatial"
            :card-size="cardSize"
            :feedback="false"
          >
            <section v-if="owner === i" class="board">
              <header>
                <h3>{{ view.title }}</h3>
                <p>{{ view.dates }}</p>
              </header>
              <ol class="board__days">
                <li v-for="day in view.days" :key="day.name">
                  <h4>{{ day.name }}</h4>
                  <p v-for="[time, what] in day.items" :key="time"><time>{{ time }}</time> {{ what }}</p>
                </li>
              </ol>
              <MHandoffHandle :spatial="device.spatial" :host="() => hostOf(i)" />
            </section>
            <section v-else class="idle">
              <strong>19:42</strong>
              <p>{{ fr ? 'Tirez une vue jusqu’ici' : 'Drag a view over here' }}</p>
            </section>

            <template #card>
              <div class="mini">
                <b>{{ view.title }}</b>
                <i v-for="n in 12" :key="n" />
              </div>
            </template>
          </MHandoffSpatial>
        </MHandoff>
      </div>
      <figcaption>{{ device.name }}</figcaption>
    </figure>
  </div>
</template>

<style scoped>
.scene {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  gap: clamp(8px, 1.6vw, 22px);
  box-sizing: border-box;
  width: 100%;
  height: var(--demo-h, 560px);
  padding: clamp(8px, 3vw, 44px);
  container-type: size;
  background:
    radial-gradient(60% 80% at 12% 0%, color-mix(in srgb, var(--chart-2) 22%, transparent), transparent),
    radial-gradient(60% 80% at 100% 100%, color-mix(in srgb, var(--primary) 26%, transparent), transparent),
    var(--background);
  color: var(--foreground);
}
.device {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  min-height: 0;
  margin: 0;
}
.device--tablet {
  padding-block: clamp(0px, 5cqh, 48px) 0;
}
.device__screen {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  border: clamp(4px, 0.9cqw, 11px) solid color-mix(in srgb, var(--muted-foreground) 70%, var(--background));
  border-radius: clamp(14px, 2.2cqw, 30px);
  background: var(--card);
  box-shadow: 0 30px 60px -30px rgb(0 0 0 / 0.45);
  container-type: inline-size;
}
figcaption {
  overflow: hidden;
  color: var(--muted-foreground);
  font-size: clamp(11px, 1.3cqw, 15px);
  font-weight: 600;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.board {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4cqw;
  box-sizing: border-box;
  height: 100%;
  overflow: hidden;
  padding: max(64px, 9cqw) 5cqw 0;
  font-size: clamp(9px, 2.2cqw, 16px);
}
.board header {
  align-self: stretch;
}
.board h3 {
  margin: 0;
  font-size: 2em;
  letter-spacing: -0.02em;
}
.board header p {
  margin: 0.3em 0 0;
  color: var(--muted-foreground);
}
.board__days {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 2cqw;
  align-self: stretch;
  margin: 0;
  padding: 0;
  list-style: none;
}
.board__days h4 {
  margin: 0 0 0.6em;
  padding-bottom: 0.4em;
  border-bottom: 3px solid var(--chart-1);
  font-size: 1em;
}
.board__days li:nth-child(2) h4 {
  border-color: var(--chart-2);
}
.board__days li:nth-child(3) h4 {
  border-color: var(--chart-3);
}
.board__days p {
  margin: 0 0 0.6em;
  padding: 0.7em 0.8em;
  border-radius: 0.8em;
  background: var(--muted);
  line-height: 1.3;
}
.board__days time {
  display: block;
  color: var(--muted-foreground);
  font-size: 0.85em;
}
/* The round button stays at the bottom of the screen, whatever the font of the theme takes: a long list fades under it. */
.board__days {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  mask-image: linear-gradient(#000 calc(100% - 110px), transparent calc(100% - 56px));
}
.board :deep(.mh-handle) {
  position: absolute;
  bottom: 14px;
  left: calc(50% - var(--mh-handle-size, 48px) / 2);
  z-index: 2;
}
.scene :deep(.mh-edges) {
  --mh-in-w: var(--card-w);
  --mh-label-gap: calc(var(--card-w) * 0.6);
}
.scene :deep(.mh-in__name) {
  max-width: calc(var(--card-w) * 1.8);
  padding-inline: calc(var(--card-w) * 0.24) !important;
}

.idle {
  display: grid;
  place-content: center;
  height: 100%;
  text-align: center;
}
.idle strong {
  font-size: clamp(30px, 17cqw, 120px);
  font-weight: 250;
  line-height: 1;
}
.idle p {
  margin: 0.6em 1em 0;
  color: var(--muted-foreground);
  font-size: clamp(11px, 3cqw, 17px);
}

.mini {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: auto repeat(4, 1fr);
  gap: 5px;
  box-sizing: border-box;
  height: 100%;
  padding: 10px;
}
.mini b {
  grid-column: 1 / -1;
  overflow: hidden;
  font-size: 12px;
  white-space: nowrap;
}
.mini i {
  border-radius: 5px;
  background: var(--muted);
}
.mini i:nth-of-type(-n + 3) {
  border-top: 3px solid var(--chart-1);
}
.mini i:nth-of-type(3n + 2):nth-of-type(-n + 3) {
  border-color: var(--chart-2);
}
.mini i:nth-of-type(3) {
  border-color: var(--chart-3);
}
</style>
