import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bridgeLink, readBridgeCode } from '../src/handoff/bridge.ts'

test('bridgeLink puts the code in the fragment of the base URL', () => {
  assert.equal(bridgeLink('https://app.example/open', 'abc234'), 'https://app.example/open#gos-bridge=ABC234')
  assert.equal(bridgeLink('https://app.example/open?x=1#old', 'ABC-234'), 'https://app.example/open?x=1#gos-bridge=ABC234')
  assert.throws(() => bridgeLink('https://app.example', 'nope'), TypeError)
  assert.throws(() => bridgeLink('https://app.example', 'ABC10O'), TypeError)       // 0, 1 and O are not in the alphabet
})

test('readBridgeCode reads a code typed any way, and a link made by bridgeLink', () => {
  for (const text of ['ABC234', 'abc234', ' abc 234 ', 'ABC-234', 'a b c 2 3 4\n']) assert.equal(readBridgeCode(text), 'ABC234', text)
  const link = bridgeLink('https://app.example/open', 'K7M2QX')
  assert.equal(readBridgeCode(link), 'K7M2QX')
  assert.equal(readBridgeCode(`  ${link.toLowerCase()}  `), 'K7M2QX')
  assert.equal(readBridgeCode('https://app.example/open?gos-bridge=k7m2qx&y=1'), 'K7M2QX')
  assert.equal(readBridgeCode('https://app.example/open#a=b&gos-bridge=K7M%32QX'), 'K7M2QX')
})

test('readBridgeCode says null for anything that cannot be a code', () => {
  for (const text of ['', 'ABC', 'ABC2345', 'ABC10O', 'https://app.example/open', 'https://app.example/#gos-bridge=', 'https://app.example/#gos-bridge=%E0%A4%A']) {
    assert.equal(readBridgeCode(text), null, text)
  }
  assert.equal(readBridgeCode(undefined as unknown as string), null)
})
