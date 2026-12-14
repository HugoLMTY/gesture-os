// Ported from Teardown: the MJPEG parser, cut anywhere. Unchanged scenarios (names kept in French).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMjpegParser, partHead } from '../src/hands/mjpeg.ts'

const enc = new TextEncoder()
/** Un faux JPEG : FF D8, des octets (dont des \r\n\r\n et des FF), FF D9. */
const jpeg = (n: number, seed: number) => {
  const b = new Uint8Array(n)
  for (let i = 0; i < n; i++) b[i] = (i * 31 + seed) & 0xff
  b[0] = 0xff; b[1] = 0xd8
  b.set([13, 10, 13, 10], 10)
  b[n - 2] = 0xff; b[n - 1] = 0xd9
  // Aucun FF D9 avant la fin (le repli sans longueur s'y arrêterait).
  for (let i = 2; i < n - 2; i++) if (b[i] === 0xff && b[i + 1] === 0xd9) b[i + 1] = 0
  return b
}
const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
/** Comme la caméra : la limite, les en-têtes (avec l'heure, comme CameraWebServer), le JPEG. */
const esp = (j: Uint8Array) => cat(enc.encode(`\r\n--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${j.length}\r\nX-Timestamp: 12.345678\r\n\r\n`), j)

test('mjpeg : les images entières, quel que soit le découpage', () => {
  const frames = [jpeg(500, 1), jpeg(1200, 2), jpeg(64, 3)]
  const stream = cat(...frames.map(esp))
  for (const size of [1, 2, 3, 7, 64, 500, 4096, stream.length]) {
    const p = createMjpegParser()
    const got: Uint8Array[] = []
    for (let i = 0; i < stream.length; i += size) got.push(...p.push(stream.subarray(i, i + size)))
    assert.equal(got.length, 3, `morceaux de ${size}`)
    got.forEach((g, i) => assert.deepEqual(g, frames[i]))
  }
})

test('mjpeg : le flux redonné par le relais (partHead) se relit', () => {
  const frames = [jpeg(300, 4), jpeg(301, 5)]
  const p = createMjpegParser()
  const got = p.push(cat(...frames.flatMap((f) => [partHead(f.length), f])))
  assert.deepEqual(got, frames)
})

test('mjpeg : sans longueur, du début à la fin du JPEG', () => {
  const f = jpeg(400, 6)
  const p = createMjpegParser()
  const part = cat(enc.encode('--frame\r\nContent-Type: image/jpeg\r\n\r\n'), f)
  assert.deepEqual(p.push(cat(part, part)), [f, f])
})

test('mjpeg : une longueur absurde ou du bruit ne bloque pas la suite', () => {
  const f = jpeg(200, 7)
  const p = createMjpegParser()
  assert.deepEqual(p.push(enc.encode('\r\n--frame\r\nContent-Length: 999999999\r\n\r\n')), [])
  assert.deepEqual(p.push(esp(f)), [f])
  assert.deepEqual(p.push(new Uint8Array(6000).fill(65)), [])
  assert.deepEqual(p.push(esp(f)), [f])
})
