// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checkConfig } from 'gesture-os'
import { checkGridConfig } from 'gesture-os/grid'
import { checkHandsConfig } from 'gesture-os/hands'
import { checkLayout } from 'gesture-os/layout'
import { checkPanelsConfig } from 'gesture-os/panels'

test('every config file is clean', () => {
  const app = JSON.parse(readFileSync('gesture-os.config.json', 'utf8'))
  const layout = JSON.parse(readFileSync('src/layout.json', 'utf8'))
  assert.deepEqual([
    ...checkConfig(app),                   // runs checkBindings on app.bindings too
    ...checkPanelsConfig(app),
    ...checkGridConfig(app),
    ...checkHandsConfig(app),
  ], [])
  assert.deepEqual(checkLayout(layout, { bindings: app.bindings }), { errors: [], warnings: [] })
})
