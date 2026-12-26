// The drag of a simulated screen: its spatial controller is fed by a timer, as a finger would feed it.
import type { HandoffSpatial } from 'gesture-os/handoff'

/** From the middle of a `width` x `height` screen to one of its sides, then released. */
export function dragToSide(
  spatial: HandoffSpatial,
  side: 'left' | 'right',
  size: { width: number; height: number },
  at = 0.6,
  options?: Parameters<HandoffSpatial['start']>[1],
) {
  const y = size.height * at
  const from = size.width / 2
  const to = side === 'left' ? 4 : size.width - 4
  if (!spatial.start({ x: from, y }, options)) return
  let step = 0
  const timer = setInterval(() => {
    step++
    spatial.move({ x: from + ((to - from) * step) / 20, y })
    if (step < 20) return
    clearInterval(timer)
    void spatial.end({ x: to, y })
  }, 45)
}
