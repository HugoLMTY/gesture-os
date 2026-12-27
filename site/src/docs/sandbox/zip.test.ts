/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { crc32, zip } from './zip.ts'

/** Reads a stored archive back through its central directory, as an unzip tool does. */
function unzip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const end = bytes.length - 22
  assert.equal(view.getUint32(end, true), 0x06054b50)
  const count = view.getUint16(end + 10, true)
  const utf8 = new TextDecoder()
  let at = view.getUint32(end + 16, true)
  return Array.from({ length: count }, () => {
    assert.equal(view.getUint32(at, true), 0x02014b50)
    assert.equal(view.getUint16(at + 8, true), 0x0800, 'names are UTF-8')
    assert.equal(view.getUint16(at + 10, true), 0, 'stored')
    const crc = view.getUint32(at + 16, true)
    const size = view.getUint32(at + 24, true)
    const nameLength = view.getUint16(at + 28, true)
    const local = view.getUint32(at + 42, true)
    const path = utf8.decode(bytes.subarray(at + 46, at + 46 + nameLength))
    assert.equal(view.getUint32(local, true), 0x04034b50)
    const data = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
    const content = bytes.subarray(data, data + size)
    assert.equal(crc32(content), crc)
    at += 46 + nameLength
    return { path, code: utf8.decode(content) }
  })
}

test('crc32 of a known string', () => {
  assert.equal(crc32(new TextEncoder().encode('The quick brown fox jumps over the lazy dog')), 0x414fa339)
  assert.equal(crc32(new Uint8Array()), 0)
})

test('a round trip gives the files back, UTF-8 names and content included', () => {
  const files = [
    { path: 'package.json', code: '{}\n' },
    { path: 'src/é ✓.ts', code: '// été\n' },
    { path: 'empty.txt', code: '' },
  ]
  assert.deepEqual(unzip(zip(files)), files)
})

test('the same files give the same bytes', () => {
  const files = [{ path: 'a', code: 'a' }]
  assert.deepEqual(zip(files), zip(files))
  assert.equal(unzip(zip([])).length, 0)
})
