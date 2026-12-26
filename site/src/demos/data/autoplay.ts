import type { HandoffDrag, HandoffSpatialLike, Point } from 'mastok/handoff'

export interface Gesture {
  /** The box the screen edges are measured in. */
  host: HTMLElement
  /** What is grabbed. */
  handle: HTMLElement
  /** The controller of the chips, exposed by `MHandoff`. */
  drag: HandoffDrag
  spatial: HandoffSpatialLike
  /** The edge the other screen is behind. */
  edge: 'left' | 'right'
}

const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)

/**
 * Plays the gesture a person makes: grab the handle, carry the card to the edge, stay there, let go; then the other way
 * round. `next` returns what to grab for this turn. Returns the stop: it cancels the drag under way.
 */
export function autoplay(next: () => Gesture | null, still = false): () => void {
  let stopped = false
  let frame = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  let current: Gesture | null = null

  const wait = (ms: number) => new Promise<void>((done) => { timer = setTimeout(done, ms) })
  const travel = (ms: number, step: (k: number) => void) =>
    new Promise<void>((done) => {
      const from = performance.now()
      const tick = (now: number) => {
        const k = Math.min(1, (now - from) / ms)
        step(ease(k))
        if (k < 1) frame = requestAnimationFrame(tick)
        else done()
      }
      frame = requestAnimationFrame(tick)
    })

  async function turn(g: Gesture) {
    const box = g.host.getBoundingClientRect()
    const h = g.handle.getBoundingClientRect()
    const from = { x: h.x + h.width / 2, y: h.y + h.height / 2 }
    const to = { x: g.edge === 'right' ? box.right - 14 : box.left + 14, y: box.top + box.height * 0.56 }
    const local = (p: Point) => ({ x: p.x - box.left, y: p.y - box.top })
    const move = (p: Point) => {
      g.drag.move(p)
      g.spatial.move(local(p))
    }
    current = g
    g.drag.start(from)
    g.spatial.start(local(from))
    // a slight arc: a hand never draws a straight line
    const at = (k: number) => ({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 36 })
    await travel(still ? 1 : 1500, (k) => move(at(k)))
    if (stopped || still) return
    await wait(3200)
    if (stopped) return
    move(to)
    void g.drag.end(to)
    await g.spatial.end(local(to))
    current = null
  }

  async function loop() {
    await wait(500)
    while (!stopped) {
      const g = next()
      if (g) await turn(g)
      if (still) return
      await wait(2800)
    }
  }
  void loop()

  return () => {
    if (stopped) return
    stopped = true
    cancelAnimationFrame(frame)
    if (timer !== null) clearTimeout(timer)
    current?.spatial.cancel()
    current?.drag.cancel()
    current = null
  }
}
