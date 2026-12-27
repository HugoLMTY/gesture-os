/** Every brick of `bricks/`, found by its place. Browser only: the tests and scripts read the folder themselves. */
import { ORDER, type Brick } from './contract'

const found = import.meta.glob<Brick>('./bricks/*.ts', { eager: true, import: 'default' })
const rank = (b: Brick) => ORDER.indexOf(b.id) + 1 || ORDER.length + 1

export const bricks: Brick[] = Object.values(found).sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))
