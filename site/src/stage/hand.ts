type Point = [number, number]

/** The 21 points of a hand, as hand tracking gives them: the wrist, then four per finger from the thumb. */
const OPEN: Point[] = [
  [165, 215], [128, 196], [100, 170], [80, 146], [62, 124], [136, 128], [128, 92], [123, 64], [119, 38], [162, 120], [162, 80], [162, 50], [162, 22],
  [187, 126], [194, 90], [198, 62], [201, 36], [209, 140], [222, 114], [231, 94], [239, 74],
]
const PINCH: Record<number, Point> = { 2: [104, 164], 3: [94, 134], 4: [98, 106], 6: [116, 96], 7: [102, 88], 8: [94, 100] }

export const handPoints = (pinch: boolean) => OPEN.map((p, i) => (pinch ? PINCH[i] ?? p : p))
/** The lines between the points, one list per finger, then the edge of the palm. */
export const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]]
