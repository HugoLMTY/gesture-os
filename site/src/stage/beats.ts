import { computed, onBeforeUnmount, onMounted, ref, watch, type ComputedRef, type InjectionKey, type Ref } from 'vue'
import { startStep, within } from './score'

/**
 * A scene is a list of beats played in a loop. A beat carries the name of the component it shows; a component that
 * needs several moments has several beats: `MFloat`, `MFloat:2`, `MFloat:3`. The scene only says where things are at
 * each beat, and CSS transitions do the motion between two of them.
 */
export interface Score {
  beats: string[]
  /** The beat shown when nothing moves (reduced motion). */
  rest: string
  /** True while the scene gives way to another: it stays on its beat. */
  frozen?: boolean
  /** How long each beat lasts, in ms, for a scene with a rhythm of its own. */
  pace?: number
}

export interface Clock {
  /** True on one of these beats. */
  is: (...beats: string[]) => boolean
  /** True from the first beat to the last one, both included. The last beat of the scene when `to` is left out. */
  span: (from: string, to?: string) => boolean
  /** The beat of now, for a scene that moves by itself. */
  beat: ComputedRef<string>
}
export const CLOCK: InjectionKey<Clock> = Symbol('clock')
/** The person whose score is playing, next to the clock: a beat's name does not always tell. */
export const WHO: InjectionKey<ComputedRef<string | undefined>> = Symbol('who')

export const nameOf = (beat: string) => beat.split(':')[0]!

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const still = ref(reduced.matches)
reduced.addEventListener('change', () => (still.value = reduced.matches))

/** One switch for every scene of the page. */
export const paused = ref(false)
export const stopped = computed(() => still.value || paused.value)
export { still }

const BEAT = 1500
/** For a scene that gives the length of its moves (`pace`): how long it rests after each one, in ms. */
export const REST = 200
/** A component with a single beat stays a little longer, the time to read its name. */
const ALONE = 2100

export function useBeats(score: Score, root: Ref<HTMLElement | undefined>) {
  // Read at each use: the score changes with the person chosen, and the scene stays.
  const step = ref(startStep(score.beats, score.rest, still.value))
  const held = ref<string>()
  const visible = ref(false)
  const count = (name: string) => score.beats.filter((b) => nameOf(b) === name).length

  let timer = 0
  function next() {
    const { beats } = score
    const name = held.value
    let to = (step.value + 1) % beats.length
    if (name && nameOf(beats[to]!) !== name) to = beats.findIndex((b) => nameOf(b) === name)
    step.value = to
  }
  function schedule() {
    clearTimeout(timer)
    if (!visible.value || stopped.value || score.frozen) return
    timer = window.setTimeout(next, score.pace ?? (count(nameOf(score.beats[step.value]!)) > 1 ? BEAT : ALONE))
  }
  // Before the timer's watch, so that it never reads a step of the old list.
  watch(
    () => [score.beats, score.rest],
    () => {
      held.value = undefined
      step.value = startStep(score.beats, score.rest, stopped.value)
      schedule()
    },
  )
  // `step` is not enough to restart the timer: a held component with one beat stays on the same step.
  watch([step, visible, stopped, held, () => score.frozen], schedule, { immediate: true })
  watch(still, (value) => value && !score.frozen && (step.value = score.beats.indexOf(score.rest)))

  /** Goes to a beat, which lasts its whole time even if it was already playing. */
  function go(beat: string) {
    const to = score.beats.indexOf(beat)
    if (to < 0) return
    step.value = to
    schedule()
  }

  /** Shows one component and loops on it, until `release`. */
  function hold(name: string) {
    const first = score.beats.findIndex((b) => nameOf(b) === name)
    if (first < 0) return
    held.value = name
    if (nameOf(score.beats[step.value]!) !== name) step.value = first
  }
  const release = () => (held.value = undefined)

  let observer: IntersectionObserver | undefined
  onMounted(() => {
    observer = new IntersectionObserver(([entry]) => (visible.value = entry!.isIntersecting), { threshold: 0.25 })
    observer.observe(root.value!)
  })
  onBeforeUnmount(() => {
    observer?.disconnect()
    clearTimeout(timer)
  })

  const current: ComputedRef<string> = computed(() => nameOf(score.beats[step.value]!))
  const clock: Clock = {
    is: (...list) => list.includes(score.beats[step.value]!),
    span: (from, to) => within(score.beats, step.value, from, to),
    beat: computed(() => score.beats[step.value]!),
  }
  return { step, current, clock, hold, release, go }
}

/** Places a thing on the 640 × 400 stage. `--u` is one unit of that stage, whatever its real size. */
export function at(x: number, y: number, w?: number, h?: number, more: { scale?: number; turn?: number; show?: boolean } = {}) {
  const u = (n: number) => `calc(var(--u) * ${n})`
  const { scale = 1, turn = 0, show = true } = more
  return {
    transform: `translate(${u(x)}, ${u(y)}) rotate(${turn}deg) scale(${scale})`,
    ...(w === undefined ? {} : { width: u(w) }),
    ...(h === undefined ? {} : { height: u(h) }),
    opacity: show ? 1 : 0,
  }
}
