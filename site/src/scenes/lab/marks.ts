import { ref } from 'vue'
import { at } from '../../stage/beats'

/** The labels that stay beside the things of a set. */
export function useMarks() {
  const marks = ref<Record<string, [number, number]>>({})
  const tag = (name: string, x: number, y: number, show: boolean) => {
    const [mx, my] = marks.value[name] ?? [0, 0]
    return at(mx + x, my + y, undefined, undefined, { show: show && name in marks.value })
  }
  return { marks, tag }
}
