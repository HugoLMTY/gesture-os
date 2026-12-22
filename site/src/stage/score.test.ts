/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { startStep, within } from './score.ts'

const beats = ['free', 'take', 'carry', 'echo']

test('a new score starts on its first beat, or on its rest beat when nothing moves', () => {
  assert.equal(startStep(beats, 'echo', false), 0)
  assert.equal(startStep(beats, 'echo', true), 3)
  assert.equal(startStep(beats, 'gone', true), 0)
})

test('a span covers its two ends', () => {
  assert.deepEqual(beats.map((_, i) => within(beats, i, 'take', 'carry')), [false, true, true, false])
  assert.deepEqual(beats.map((_, i) => within(beats, i, 'carry')), [false, false, true, true])
})

test('a beat the score does not have is never spanned', () => {
  assert.deepEqual(beats.map((_, i) => within(beats, i, 'add')), [false, false, false, false])
  assert.deepEqual(beats.map((_, i) => within(beats, i, 'free', 'add')), [false, false, false, false])
})
