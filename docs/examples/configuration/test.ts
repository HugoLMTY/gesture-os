// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checkConfig } from 'gesture-os'

test('gesture-os.config.json is clean', () => {
  const app = JSON.parse(readFileSync('gesture-os.config.json', 'utf8'))
  assert.deepEqual(checkConfig(app), [])   // every section, panels and hands included
})
