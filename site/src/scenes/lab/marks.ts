import { ref } from 'vue'

/** Where the things of a set are, in units of the stage: `box` is the place of its picture. */
export function useMarks(box: [number, number, number, number]) {
  const marks = ref<Record<string, [number, number]>>({})
  const spot = (name: string, x = 0, y = 0): [number, number] => {
    const [mx, my] = marks.value[name] ?? [0, 0]
    return [box[0] + mx * box[2] + x, box[1] + my * box[3] + y]
  }
  return { marks, spot }
}
