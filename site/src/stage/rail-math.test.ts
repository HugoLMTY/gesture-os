/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { closeness, clock, hourTicks, minutesOf, nearestNode, placeAt, pull, smoothstep, timeAt, type RailNode } from './rail-math.ts'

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

test('the nearest node, and a reach that stops half way to the next one', () => {
  const day = [{ y: 0, t: 0 }, { y: 100, t: 60 }, { y: 500, t: 120 }]
  assert.deepEqual(nearestNode(40, day, 64), { index: 0, offset: 40, reach: 50 })
  assert.deepEqual(nearestNode(60, day, 64), { index: 1, offset: -40, reach: 50 })
  assert.deepEqual(nearestNode(140, day, 64), { index: 1, offset: 40, reach: 64 })
  // No jump half way between two close nodes.
  assert.equal(pull(50, 50), 100 + pull(-50, 50))
  assert.equal(closeness(0, 64), 1)
  assert.equal(closeness(-32, 64), 0.5)
  assert.equal(closeness(90, 64), 0)
  assert.equal(smoothstep(0.35, 0.9, 0.2), 0)
  assert.equal(smoothstep(0.35, 0.9, 0.95), 1)
})
