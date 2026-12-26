// Type tests of the typed hand events: `npm run typecheck` is what checks them. Nothing here is emitted at run time.
import { test } from 'node:test'
import type { Commands } from '../src/commands.ts'
import { bindHands, createHands } from '../src/hands/index.ts'
import type { HandEvent, HandEventOf, HandHandler, Hands, HandTrigger, Pt } from '../src/hands/index.ts'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
const is = <_ extends true>(): void => {}

function types(hands: Hands, some: string, commands: Commands): void {
  // discrete, with a position
  hands.on('hand:flick', (e) => {
    is<Equal<typeof e.detail.page, 'next' | 'previous'>>()
    is<Equal<typeof e.detail.direction, 'left' | 'right'>>()
    is<Equal<typeof e.x, number>>()
    is<Equal<typeof e.y, number>>()
    // @ts-expect-error no such field
    e.detail.pages
    return true
  })
  hands.on('offhand:pinch', (e) => {
    const at: number = e.x + e.y
    void at
    // @ts-expect-error a pinch carries nothing
    e.detail.page
  })
  hands.on('hand:fist', (e) => { is<Equal<typeof e.detail.score, number>>() })

  // discrete, without a position
  hands.on('hands:count', (e) => {
    is<Equal<typeof e.detail.n, number>>()
    // @ts-expect-error never a position
    const x: number = e.x
    void x
  })

  // continuous, from two recognizers: the position is not guaranteed
  hands.on('hand:fistDrag', (e) => {
    // @ts-expect-error the view reader gives no position
    const x: number = e.x
    void x
    is<Equal<typeof e.x, number | undefined>>()
    if (e.phase === 'start') {
      is<Equal<typeof e.detail.offset, number | undefined>>()
      return true
    }
    if (e.phase === 'move') {
      is<Equal<typeof e.detail.offset, number | undefined>>()
      is<Equal<typeof e.detail.dx, number | undefined>>()
      is<Equal<typeof e.detail.axis, 'x' | 'y' | null | undefined>>()
      // @ts-expect-error no such field
      e.detail.ratio
    }
    if (e.phase === 'end') {
      is<Equal<typeof e.cancelled, boolean>>()
      is<Equal<typeof e.detail.committed, boolean | undefined>>()
    }
  })

  // two hands
  hands.on('hands:spread', (e) => {
    // readable before `phase` is checked
    const ds = e.detail.ds as number
    void ds
    if (e.phase === 'move') is<Equal<typeof e.detail.ds, number>>()
    else is<Equal<typeof e.detail.ds, number | undefined>>()
  })
  hands.on('hands:grab', (e) => {
    if (e.phase !== 'move') return
    is<Equal<typeof e.detail.scale, number>>()
    is<Equal<typeof e.detail.from, Pt>>()
    // @ts-expect-error spread's field, not grab's
    e.detail.ds
    // @ts-expect-error never a position
    const x: number = e.x
    void x
  })
  hands.on('hands:fistsHold', (e) => { is<Equal<typeof e.x, number>>() })

  // the catch-all and any string stay `HandEvent`
  hands.on('*', (e) => { is<Equal<typeof e, HandEvent>>() })
  hands.on(some, (e) => { is<Equal<typeof e, HandEvent>>() })

  // what an app already wrote still compiles
  hands.on('hand:fistDrag', (e) => { const n = e.detail.offset as number; void n })
  hands.on('hand:pinch', (e) => { const n: number = e.x! + e.y!; void n })
  hands.on('hand:flick', (e: HandEvent) => { void e })
  const any: HandHandler = () => true
  hands.on('hand:pinch', any)
  hands.on(some, any)
  const several = 'hand:pinch' as 'hand:pinch' | 'hand:flick'
  hands.on(several, (e) => { is<Equal<typeof e.x, number>>() })
  // a typed event is still a `HandEvent`, for every trigger
  const back: HandEvent = {} as HandEventOf<HandTrigger>
  void back
  bindHands(hands, commands)
  bindHands({ on: (_t: string, _h: HandHandler) => () => {} }, commands)
}

test('types : the hand events are typed by trigger (checked by `npm run typecheck`)', () => {
  void types
  void createHands
})
