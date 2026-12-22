<!-- A set in three dimensions: drawn while it is on screen, and still when the page is. -->
<template>
  <canvas ref="canvas" class="s-o d-set" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Vector3 } from 'three'
import { still, stopped } from '../../../stage/beats'
import { shoot, studio, type Set3D } from './kit'

const props = defineProps<{ build: () => Set3D; beat: string; /** Drawn until it settles, then left alone. */ picture?: boolean }>()
/** Where the marks of the set are in its picture, from 0 to 1. */
const marks = defineModel<Record<string, [number, number]>>('marks')
const canvas = ref<HTMLCanvasElement>()

/** After the last change, the time for every spring to come to rest. */
const REST = 2600
let set: Set3D | undefined
let frame = 0
let last = 0
let until = 0
let idle = 0
let visible = false
/** Lowered on a machine that cannot follow. */
let detail = 1
let slow = 0

const point = new Vector3()
function draw(dt: number) {
  if (!set) return
  if (still.value) set.springs.jump()
  else set.springs.step(dt)
  set.tick?.(dt, idle)
  shoot(set, canvas.value!)
  if (set.marks) {
    marks.value = Object.fromEntries(
      Object.entries(set.marks).map(([name, thing]) => {
        thing.getWorldPosition(point).project(set!.camera)
        return [name, [(point.x + 1) / 2, (1 - point.y) / 2]]
      }),
    )
  }
}
function run(now: number) {
  frame = 0
  if (!visible) return
  // A long frame would throw the springs too far.
  const dt = Math.min(now - last, 50) / 1000
  slow = now - last > 45 ? slow + 1 : 0
  if (slow > 12 && detail > 0.4) {
    detail *= 0.7
    slow = 0
    fit()
  }
  last = now
  if (!stopped.value && !props.picture) idle += dt
  draw(dt)
  if ((!stopped.value && !props.picture) || (!still.value && now < until)) frame = requestAnimationFrame(run)
}
function wake() {
  until = performance.now() + REST
  if (frame) return
  last = performance.now()
  frame = requestAnimationFrame(run)
}
watch(
  () => props.beat,
  (beat) => {
    set?.pose(beat)
    wake()
  },
)
watch(stopped, wake)

function fit() {
  const el = canvas.value!
  const sharp = Math.min(devicePixelRatio, 2) * detail
  Object.assign(el, { width: Math.round(el.clientWidth * sharp), height: Math.round(el.clientHeight * sharp) })
  set!.camera.aspect = el.width / el.height || 1
  set!.camera.updateProjectionMatrix()
}

let seen: IntersectionObserver | undefined
let sized: ResizeObserver | undefined
onMounted(() => {
  if (!studio()) return
  set = props.build()
  set.pose(props.beat)
  seen = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting
    if (visible) wake()
  })
  seen.observe(canvas.value!)
  sized = new ResizeObserver(() => {
    fit()
    wake()
  })
  sized.observe(canvas.value!)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  seen?.disconnect()
  sized?.disconnect()
  set?.scene.traverse((o) => 'geometry' in o && (o.geometry as { dispose: () => void }).dispose())
})
</script>
