import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as server from '../src/server/index.ts'
import * as relay from '../src/relay/index.ts'
import * as transport from '../src/transport/index.ts'

test('gesture-os/server has everything gesture-os/relay exports, plus the socket hub, as the same functions', () => {
  for (const [name, value] of Object.entries(relay)) assert.equal((server as Record<string, unknown>)[name], value, name)
  assert.equal(typeof server.createRelay, 'function')
  assert.equal(server.createSocketHub, transport.createSocketHub)
  assert.equal(server.SOCKET_CLOSE, transport.SOCKET_CLOSE)
  assert.equal(server.SOCKET_PROTOCOL, transport.SOCKET_PROTOCOL)
})

test('package.json exports gesture-os/server', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.deepEqual(pkg.exports['./server'], { types: './dist/server/index.d.ts', default: './dist/server/index.js' })
})
