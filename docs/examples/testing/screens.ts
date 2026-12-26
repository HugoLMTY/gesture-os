// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryHub } from 'gesture-os/transport'

test('two screens talk in one process', () => {
  const hub = createMemoryHub({ manual: true })          // messages wait for flush()
  const phone = hub.join({ name: 'Phone', id: 'phone' })
  const wall = hub.join({ name: 'Wall', id: 'wall' })
  const got: unknown[] = []
  wall.on('app:demo', (message) => { got.push(message.body) })

  assert.equal(phone.send({ channel: 'app:demo', type: 'hello', to: 'wall', body: { page: 2 } }), true)
  assert.deepEqual(got, [])                              // still in the queue
  assert.equal(hub.flush(), 1)
  assert.deepEqual(got, [{ page: 2 }])
})
