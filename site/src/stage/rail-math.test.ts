/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { clock, hourTicks, minutesOf, timeAt } from './rail-math.ts'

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
