/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY_TRAIL, MAX_TRAIL, parseTrail, stepTrail, type TrailState } from './trail-core.ts'

const state = (trail: string[], ahead: string[] = []): TrailState => ({ trail, ahead })
const many = (count: number, prefix = 'p') => Array.from({ length: count }, (_, i) => `${prefix}${i}`)
const any = () => true

test('the home page empties the trail', () => {
  assert.deepEqual(stepTrail(state(['a', 'b'], ['c']), null, false), EMPTY_TRAIL)
  assert.deepEqual(stepTrail(state(['a']), null, true), EMPTY_TRAIL)
})

test('a page already in the trail cuts it there, and keeps what is cut ahead', () => {
  assert.deepEqual(stepTrail(state(['a', 'b', 'c'], ['d']), 'a', false), state(['a'], ['b', 'c', 'd']))
  assert.deepEqual(stepTrail(state(['a', 'b'], ['c']), 'a', true), state(['a'], ['b', 'c']))
  // A reload changes nothing.
  assert.deepEqual(stepTrail(state(['a', 'b'], ['c']), 'b', false), state(['a', 'b'], ['c']))
})

test('a followed link extends the trail and forgets what was ahead', () => {
  assert.deepEqual(stepTrail(state(['a'], ['c']), 'b', true), state(['a', 'b']))
  assert.deepEqual(stepTrail(EMPTY_TRAIL, 'a', true), state(['a']))
  assert.deepEqual(stepTrail(state(['a'], ['b', 'c']), 'b', true), state(['a', 'b']))
})

test('Forward after Back takes the next page again', () => {
  assert.deepEqual(stepTrail(state(['a'], ['b', 'c']), 'b', false), state(['a', 'b'], ['c']))
  const back = stepTrail(state(['a', 'b', 'c']), 'b', false)
  assert.deepEqual(stepTrail(back, 'c', false), state(['a', 'b', 'c']))
})

test('any other way to a page starts a trail of its own', () => {
  assert.deepEqual(stepTrail(state(['a', 'b'], ['c', 'd']), 'd', false), state(['d']))
  assert.deepEqual(stepTrail(EMPTY_TRAIL, 'a', false), state(['a']))
})

test('the trail and what is ahead are capped', () => {
  const full = state(many(MAX_TRAIL))
  assert.deepEqual(stepTrail(full, 'new', true).trail, [...many(MAX_TRAIL).slice(1), 'new'])
  assert.deepEqual(stepTrail(state(full.trail, ['new']), 'new', false).trail, [...many(MAX_TRAIL).slice(1), 'new'])
  const cut = stepTrail(state(many(MAX_TRAIL), many(MAX_TRAIL, 'q')), 'p0', false)
  assert.equal(cut.ahead.length, MAX_TRAIL)
  assert.deepEqual(cut.ahead, [...many(MAX_TRAIL).slice(1), 'q0'])
})

test('parseTrail reads back what was stored', () => {
  const stored = state(['a', 'b'], ['c'])
  assert.deepEqual(parseTrail(JSON.stringify(stored), any), stored)
})

test('parseTrail drops junk without throwing', () => {
  for (const text of [null, '', 'nope', '{', 'null', '3', '"a"', '[]', '{}', '{"trail":"a","ahead":{}}'])
    assert.deepEqual(parseTrail(text, any), EMPTY_TRAIL, String(text))
  assert.deepEqual(parseTrail('{"trail":[1,null,"a",{},"gone","a"],"ahead":["gone",2]}', (p) => p !== 'gone'), state(['a']))
  const long = JSON.stringify(state(many(30), many(30, 'q')))
  assert.deepEqual(parseTrail(long, any), state(many(30).slice(-MAX_TRAIL), many(30, 'q').slice(0, MAX_TRAIL)))
})
