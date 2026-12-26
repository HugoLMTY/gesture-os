// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checkConfig } from 'gesture-os'
import { checkLayout } from 'gesture-os/layout'

test('every config file is clean', () => {
  const app = JSON.parse(readFileSync('gesture-os.config.json', 'utf8'))
  const layout = JSON.parse(readFileSync('src/layout.json', 'utf8'))
  assert.deepEqual(checkConfig(app), [])   // every section, and checkBindings on app.bindings
  assert.deepEqual(checkLayout(layout, { bindings: app.bindings }), { errors: [], warnings: [] })
})
