/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { closeness, clock, hourTicks, jumps, minutesOf, placeAt, placeOnRail, pull, smoothstep, spring, timeAt, type RailNode } from './rail-math.ts'

const nodes = (hours: string[], step = 800) => minutesOf(hours).map((t, i) => ({ y: 100 + i * step, t }))

test('hours that go down have passed midnight', () => {
  assert.deepEqual(minutesOf(['07:30', '21:00', '03:47']), [450, 1260, 1667])
  assert.equal(clock(1667), '03:47')
})

test('the time between two nodes follows the height, in steps of 5 minutes', () => {
  const day = nodes(['07:30', '10:00', '14:00'])
  assert.equal(timeAt(0, day), '07:30')
  assert.equal(timeAt(100, day), '07:30')
  assert.equal(timeAt(500, day), '08:45')
  assert.equal(timeAt(504, day), '08:45')
  assert.equal(timeAt(900, day), '10:00')
  assert.equal(timeAt(9000, day), '14:00')
})

test('the night goes through midnight and ends on an hour that is not round', () => {
  const lab = nodes(['21:00', '03:47'], 407)
  assert.equal(timeAt(100 + 175, lab), '23:55')
  assert.equal(timeAt(100 + 180, lab), '00:00')
  assert.equal(timeAt(100 + 406, lab), '03:47')
  assert.equal(timeAt(100 + 407, lab), '03:47')
})

test('the time never goes back', () => {
  const lab = nodes(['07:30', '16:30', '21:00', '03:47'])
  const minutes = minutesOf(Array.from({ length: 2500 }, (_, y) => timeAt(y, lab)))
  assert.equal(minutes.at(-1), 1667)
  assert.ok(minutes.at(-1)! - minutes[0]! < 24 * 60)
})

test('a tick for each whole hour between two nodes', () => {
  const ticks = hourTicks(nodes(['07:30', '10:00'], 250))
  assert.deepEqual(ticks.map((t) => [clock(t.t), t.y]), [['08:00', 150], ['09:00', 250]])
  assert.deepEqual(hourTicks(nodes(['21:00', '00:00'], 300)).map((t) => clock(t.t)), ['22:00', '23:00'])
})

test('no tick where they would crowd each other or a node', () => {
  assert.deepEqual(hourTicks(nodes(['07:00', '17:00'], 100)), [])
  assert.deepEqual(hourTicks(nodes(['07:55', '10:00'], 200)), [])
})

/** The marker's place in a window of `height` px, and the time there, every `step` px of scroll down the day. */
function travel(day: RailNode[], height: number, step = 5) {
  const out: { y: number; place: number }[] = []
  for (let s = day[0]!.y - height; s <= day.at(-1)!.y; s += step) {
    const y = placeAt(s, day, height, 0.18, 0.78)
    out.push({ y, place: y - s })
  }
  // All at once, so that the hours after midnight keep counting up.
  const times = minutesOf(out.map((p) => timeAt(p.y, day)))
  return out.map((p, i) => ({ ...p, t: times[i]! }))
}
/** The part of the travel where the marker is between the first and the last node, not resting on one. */
const moving = (day: RailNode[], out: ReturnType<typeof travel>) => out.filter((p) => p.y > day[0]!.y && p.y < day.at(-1)!.y)
const rising = (values: number[]) => values.every((v, i) => !i || v >= values[i - 1]! - 1e-9)

test('the first node is read at its own scroll, and each node on its line', () => {
  const day = nodes(['07:30', '10:00', '14:00', '21:00'])
  assert.equal(placeAt(day[0]!.y - 0.18 * 800, day, 800, 0.18, 0.78), day[0]!.y)
  assert.equal(placeAt(-500, day, 800, 0.18, 0.78), day[0]!.y)
  assert.equal(placeAt(day[3]!.y - 0.78 * 800, day, 800, 0.18, 0.78), day[3]!.y)
  assert.equal(placeAt(99999, day, 800, 0.18, 0.78), day[3]!.y)
  const at14 = day[2]!.y - 800 * (0.18 + (0.6 * (14 * 60 - 450)) / (21 * 60 - 450))
  assert.ok(Math.abs(placeAt(at14, day, 800, 0.18, 0.78) - day[2]!.y) < 1e-9)
})

test('the marker goes down the window from 18 to 78 %, and neither it nor the time goes back', () => {
  const day = nodes(['07:30', '10:00', '14:00', '18:00', '21:00'], 900)
  const out = travel(day, 900)
  const way = moving(day, out)
  assert.ok(rising(way.map((p) => p.place)))
  assert.ok(rising(out.map((p) => p.t)))
  assert.ok(Math.abs(way[0]!.place - 0.18 * 900) < 2)
  assert.ok(Math.abs(way.at(-1)!.place - 0.78 * 900) < 2)
})

test('nodes closer than usual, and the lab through midnight', () => {
  for (const day of [nodes(['07:30', '10:00', '14:00', '18:00', '21:00'], 300), nodes(['07:30', '10:00', '16:30', '21:00', '00:00', '03:47'], 300)]) {
    const out = travel(day, 844)
    assert.ok(rising(out.map((p) => p.y)))
    assert.ok(rising(moving(day, out).map((p) => p.place)))
    assert.ok(rising(out.map((p) => p.t)))
    assert.equal(out.at(-1)!.y, day.at(-1)!.y)
  }
})

test('the pull holds the marker on the node and lets it go at the end of its reach', () => {
  assert.equal(pull(0, 64), 0)
  assert.equal(pull(64, 64), 64)
  assert.equal(pull(-64, 64), -64)
  assert.equal(pull(200, 64), 200)
  assert.ok(pull(6, 64) < 1.2)
  const drawn = Array.from({ length: 161 }, (_, i) => pull(i - 80, 64))
  assert.ok(rising(drawn))
  assert.ok(Math.max(...drawn.slice(1).map((v, i) => v - drawn[i]!)) < 1.35)
})

test('the closeness to a node, and the merge it starts', () => {
  assert.equal(closeness(0, 64), 1)
  assert.equal(closeness(-32, 64), 0.5)
  assert.equal(closeness(90, 64), 0)
  assert.equal(smoothstep(0.35, 0.9, 0.2), 0)
  assert.equal(smoothstep(0.35, 0.9, 0.95), 1)
})

const RAIL = { from: 0.18, to: 0.78, edge: 20, reach: 64 }
/** The rail for every px of scroll, from before the day to after it. */
const scroll = (day: RailNode[], height: number) =>
  Array.from({ length: day.at(-1)!.y - day[0]!.y + 2 * height }, (_, i) => {
    const s = day[0]!.y - height + i
    return { s, ...placeOnRail(s, day, height, RAIL) }
  })

test('the marker stays on an hour from the scroll that brings it there until the chip reaches the top', () => {
  const day = nodes(['07:30', '10:00', '14:00', '18:00', '21:00'], 900)
  const way = scroll(day, 800)
  day.forEach((node, k) => {
    const on = way.filter((p) => p.docked === k)
    // In one go, to the last scroll that leaves the chip's centre 20 px down the window.
    assert.equal(on.at(-1)!.s - on[0]!.s, on.length - 1)
    assert.equal(on.at(-1)!.s, node.y - 20)
    assert.ok(on.every((p) => p.y === node.y && p.merge === 1))
    // It docks as its own place reaches the node, not before.
    if (k) assert.ok(on[0]!.place >= node.y && way[way.indexOf(on[0]!) - 1]!.place < node.y)
  })
  // Free after: at its place, short of the next node's pull.
  const free = placeOnRail(day[1]!.y, day, 800, RAIL)
  assert.deepEqual([free.docked, free.y, free.near, free.merge], [-1, free.place, -1, 0])
})

test('the target jumps once for each hour, where it lets go, and nowhere as it docks', () => {
  const day = nodes(['07:30', '10:00', '14:00', '18:00', '21:00'], 900)
  const way = scroll(day, 800)
  const at = way.slice(1).filter((p, i) => jumps(way[i]!, p, day))
  // Not the last hour: there its place is the node's own.
  assert.deepEqual(at.map((p) => p.s), day.slice(0, -1).map((n) => n.y - 19))
  way.slice(1).forEach((p, i) => jumps(way[i]!, p, day) || assert.ok(Math.abs(p.y - way[i]!.y) < 2.5, `${p.s}`))
  assert.ok(rising(way.map((p) => p.y)))
  // Up again, it goes back on each hour as soon as the chip does.
  const up = [...way].reverse()
  const back = up.slice(1).filter((p, i) => jumps(up[i]!, p, day))
  assert.deepEqual(back.map((p) => [p.s, p.docked]), day.slice(0, -1).map((n, k) => [n.y - 20, k]).reverse())
})

test('after letting go upwards of a node, the marker is drawn to it as it is to any node below', () => {
  const day = nodes(['07:30', '10:00', '14:00'], 900)
  const near = scroll(day, 800).filter((p) => p.docked < 0 && p.near === 1)
  assert.ok(near.length > 0 && near.every((p) => p.y >= p.place - 1e-9 || p.place > day[1]!.y - 32))
  assert.ok(near.every((p) => p.place < day[1]!.y && p.merge > 0))
})

test('reduced motion docks the same, and nothing else draws the marker', () => {
  const day = nodes(['07:30', '10:00', '14:00'], 900)
  for (let s = -700; s < 2600; s += 7) {
    const p = placeOnRail(s, day, 800, { ...RAIL, reach: 0 })
    assert.equal(p.docked, placeOnRail(s, day, 800, RAIL).docked)
    assert.equal(p.y, p.docked < 0 ? p.place : day[p.docked]!.y)
  }
})

test('hours closer than the line they are read on, and the lab through midnight', () => {
  for (const day of [nodes(['07:30', '10:00', '14:00', '18:00', '21:00'], 300), nodes(['07:30', '10:00', '16:30', '21:00', '00:00', '03:47'], 300)]) {
    const way = scroll(day, 844)
    assert.ok(rising(way.map((p) => p.y)))
    const times = minutesOf(way.map((p) => timeAt(p.y, day)))
    assert.ok(rising(times))
    assert.equal(way.at(-1)!.y, day.at(-1)!.y)
    // The next hour is reached before the chip has left: the marker moves on to it, still docked.
    const at = way.slice(1).filter((p, i) => jumps(way[i]!, p, day))
    assert.equal(at.length, day.length - 1)
    assert.ok(at.every((p) => p.y - way[way.indexOf(p) - 1]!.y > 100))
  }
})

test('the spring overshoots once by a few percent, then rests', () => {
  for (const step of [1000 / 60, 1000 / 120]) {
    let [x, v, t] = [-400, 0, 0]
    const out = [x]
    while (x || v) {
      ;[x, v] = spring(x, v, step, 200, 18)
      out.push(x)
      t += step
      assert.ok(t < 2000)
    }
    const over = Math.max(...out) / 400
    assert.ok(over > 0.06 && over < 0.1, `${over}`)
    const moving = out.reduce((last, o, i) => (Math.abs(o) > 1 ? i : last), 0)
    assert.ok(moving * step < 800)
  }
})
