// The pictures in the three files of 03:47 (LeakScene.vue): each set has two poses, sealed and open, and moves from one
// to the other when its folder opens.
import { reveal, suit } from '../sets'
import type { Set3D } from '../three/kit'
import { bench } from './bench'

const file = (build: () => Set3D, shut: string, open: string) => (): Set3D => {
  const set = build()
  return { ...set, marks: undefined, pose: (beat) => set.pose(beat === 'open' ? open : shut) }
}

/** The wire finds its hole and the lamp comes on, as at 10:00. */
export const benchFile = file(bench, 'drag', 'admire')
/** The case stretches around the board. */
export const caseFile = file(suit, 'short', 'fit')
/** The pair turns a little, and its lenses light up. Nothing else. */
export const pairFile = file(reveal, 'rest', 'lit')
