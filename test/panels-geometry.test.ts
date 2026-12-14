import { test } from 'node:test'
import assert from 'node:assert/strict'
import { anchoredPosition, arrangePanels, clampPosition, snapToEdges, type Rect } from '../src/panels/geometry.ts'

const host = { width: 800, height: 600 }
const win = { width: 200, height: 100 }

test('clampPosition stays inside the host with an 8 px margin', () => {
  assert.deepEqual(clampPosition({ x: 300, y: 200 }, host, win), { x: 300, y: 200 })
  assert.deepEqual(clampPosition({ x: -50, y: -50 }, host, win), { x: 8, y: 8 })
  assert.deepEqual(clampPosition({ x: 5000, y: 5000 }, host, win), { x: 592, y: 492 })
})

test('clampPosition: host smaller than the panel pins it top-left, never negative', () => {
  assert.deepEqual(clampPosition({ x: 100, y: 100 }, { width: 150, height: 60 }, win), { x: 8, y: 8 })
})

test('clampPosition: unmeasured host (0x0) gives no NaN nor negative value', () => {
  assert.deepEqual(clampPosition({ x: 100, y: 100 }, { width: 0, height: 0 }, win), { x: 8, y: 8 })
})

test('clampPosition honours a custom margin', () => {
  assert.deepEqual(clampPosition({ x: 0, y: 0 }, host, win, 20), { x: 20, y: 20 })
})

test('anchoredPosition: offset from the chosen corner', () => {
  assert.deepEqual(anchoredPosition({ anchor: 'top-left', x: 56, y: 8 }, host, win), { x: 56, y: 8 })
  assert.deepEqual(anchoredPosition({ anchor: 'top-right', x: 8, y: 48 }, host, win), { x: 592, y: 48 })
  assert.deepEqual(anchoredPosition({ anchor: 'bottom-left', x: 8, y: 28 }, host, win), { x: 8, y: 472 })
  assert.deepEqual(anchoredPosition({ anchor: 'bottom-right', x: 8, y: 28 }, host, win), { x: 592, y: 472 })
})

test('anchoredPosition: a bottom-anchored panel follows its height (collapsed = lower)', () => {
  const collapsed = { width: 200, height: 32 }
  assert.equal(anchoredPosition({ anchor: 'bottom-left', x: 8, y: 28 }, host, collapsed).y, 540)
})

test('anchoredPosition: shrinking host keeps the panel visible', () => {
  assert.deepEqual(
    anchoredPosition({ anchor: 'bottom-right', x: 8, y: 28 }, { width: 300, height: 200 }, win),
    { x: 92, y: 72 },
  )
})

test('snapToEdges: sticks near an edge, leaves the middle alone', () => {
  assert.deepEqual(snapToEdges({ x: 20, y: 300 }, host, win), { x: 8, y: 300 })
  assert.deepEqual(snapToEdges({ x: 300, y: 12 }, host, win), { x: 300, y: 8 })
  assert.deepEqual(snapToEdges({ x: 580, y: 300 }, host, win), { x: 592, y: 300 })
  assert.deepEqual(snapToEdges({ x: 300, y: 480 }, host, win), { x: 300, y: 492 })
  assert.deepEqual(snapToEdges({ x: 300, y: 300 }, host, win), { x: 300, y: 300 })
})

test('snapToEdges: threshold boundary (16 px) and custom threshold', () => {
  assert.deepEqual(snapToEdges({ x: 24, y: 300 }, host, win), { x: 8, y: 300 })
  assert.deepEqual(snapToEdges({ x: 25, y: 300 }, host, win), { x: 25, y: 300 })
  assert.deepEqual(snapToEdges({ x: 30, y: 300 }, host, win, 8, 30), { x: 8, y: 300 })
})

test('snapToEdges: an out-of-host position is clamped first, then snapped', () => {
  assert.deepEqual(snapToEdges({ x: -999, y: 9999 }, host, win), { x: 8, y: 492 })
})

// arrangePanels

// Connect's map keep-out zones, kept here as a fixture: the library default is no keep-out.
const mapKeepOutZones = (h: { width: number; height: number }): Rect[] => [
  { x: 0, y: 0, width: 56, height: 104 },
  { x: 0, y: Math.max(0, h.height - 120), width: 56, height: 120 },
  { x: Math.max(0, h.width - 176), y: Math.max(0, h.height - 96), width: 176, height: 96 },
]

// The five windows of a game, in importance order, with their default anchors.
const gameWindows = (h: { width: number; height: number }) => {
  const sizes = {
    timer: { width: 280, height: 190 },
    teams: { width: 240, height: 110 },
    objectives: { width: 280, height: 160 },
    score: { width: 260, height: 95 },
    logs: { width: 300, height: 85 },
  }
  const preferred = {
    timer: { x: 56, y: 8 },
    teams: { x: h.width - sizes.teams.width - 8, y: 8 },
    objectives: { x: h.width - sizes.objectives.width - 176, y: h.height - sizes.objectives.height - 32 },
    score: { x: 344, y: 8 },
    logs: { x: 64, y: h.height - sizes.logs.height - 32 },
  }
  const ids = ['timer', 'teams', 'objectives', 'score', 'logs'] as const
  return { sizes, preferred, requests: ids.map((id) => ({ id, size: sizes[id], preferred: preferred[id] })) }
}

const rectOf = (p: { x: number; y: number }, s: { width: number; height: number }): Rect => ({ ...p, ...s })
const intersect = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

const assertNoCollision = (h: { width: number; height: number }) => {
  const { sizes, requests } = gameWindows(h)
  const keepOut = mapKeepOutZones(h)
  const positions = arrangePanels(requests, h, { keepOut })
  const rects = requests.map(({ id }) => ({ id, rect: rectOf(positions[id]!, sizes[id]) }))
  for (let i = 0; i < rects.length; i += 1) {
    const { id, rect } = rects[i]!
    assert.ok(rect.x >= 8 && rect.y >= 8, `${id} overflows top-left`)
    assert.ok(rect.x + rect.width <= h.width - 8 && rect.y + rect.height <= h.height - 8, `${id} overflows`)
    for (const zone of keepOut) assert.ok(!intersect(rect, zone), `${id} covers a keep-out zone`)
    for (let j = i + 1; j < rects.length; j += 1) {
      assert.ok(!intersect(rect, rects[j]!.rect), `${id} covers ${rects[j]!.id}`)
    }
  }
  return positions
}

test('arrangePanels: large host, everything fits at its preferred place', () => {
  const h = { width: 1200, height: 700 }
  const { preferred, requests } = gameWindows(h)
  const positions = arrangePanels(requests, h, { keepOut: mapKeepOutZones(h) })
  for (const { id } of requests) assert.deepEqual(positions[id], preferred[id], `${id} moved`)
})

test('arrangePanels: tablet landscape with side menu (768x646) has no collision', () => {
  assertNoCollision({ width: 768, height: 646 })
})
test('arrangePanels: tablet portrait (680x1000) has no collision', () => {
  assertNoCollision({ width: 680, height: 1000 })
})
test('arrangePanels: tablet landscape, menu folded (960x646) has no collision', () => {
  assertNoCollision({ width: 960, height: 646 })
})

test('arrangePanels: the first panel keeps its preferred place', () => {
  const h = { width: 768, height: 646 }
  const { requests } = gameWindows(h)
  assert.deepEqual(arrangePanels(requests, h, { keepOut: mapKeepOutZones(h) }).timer, { x: 56, y: 8 })
})

test('arrangePanels: keepOut defaults to none', () => {
  const h = { width: 1200, height: 700 }
  const out = arrangePanels([{ id: 'a', size: { width: 100, height: 50 }, preferred: { x: 8, y: 8 } }], h)
  assert.deepEqual(out.a, { x: 8, y: 8 })
})

test('arrangePanels: a less important panel yields, not the opposite', () => {
  const h = { width: 400, height: 400 }
  const a = { id: 'a', size: { width: 200, height: 100 }, preferred: { x: 100, y: 100 } }
  const b = { id: 'b', size: { width: 200, height: 100 }, preferred: { x: 100, y: 100 } }
  const out = arrangePanels([a, b], h, { keepOut: [] })
  assert.deepEqual(out.a, { x: 100, y: 100 })
  assert.notDeepEqual(out.b, { x: 100, y: 100 })
  assert.ok(!intersect(rectOf(out.a!, a.size), rectOf(out.b!, b.size)))
})

test('arrangePanels: nothing fits -> cascade, never exactly stacked, always inside the host', () => {
  const h = { width: 240, height: 200 }
  const size = { width: 220, height: 180 }
  const requests = ['a', 'b', 'c'].map((id) => ({ id, size, preferred: { x: 8, y: 8 } }))
  const out = arrangePanels(requests, h, { keepOut: [] })
  assert.deepEqual(out.a, { x: 8, y: 8 })
  assert.notDeepEqual(out.b, out.a)
  for (const id of ['a', 'b', 'c']) {
    assert.ok(out[id]!.x >= 8 && out[id]!.y >= 8, `${id} negative`)
    assert.ok(Number.isFinite(out[id]!.x) && Number.isFinite(out[id]!.y), `${id} NaN`)
  }
})

test('arrangePanels: cascadePx option sets the cascade offset', () => {
  const h = { width: 400, height: 300 }
  const size = { width: 380, height: 280 }
  const requests = ['a', 'b'].map((id) => ({ id, size, preferred: { x: 8, y: 8 } }))
  const out = arrangePanels(requests, h, { cascadePx: 4 })
  assert.deepEqual(out.b, { x: 12, y: 12 })
})

test('arrangePanels: unmeasured host (0x0) gives no NaN, nothing negative', () => {
  const out = arrangePanels(
    [{ id: 'a', size: { width: 200, height: 100 }, preferred: { x: 56, y: 8 } }],
    { width: 0, height: 0 },
  )
  assert.deepEqual(out.a, { x: 8, y: 8 })
})

test('arrangePanels is deterministic', () => {
  const h = { width: 768, height: 646 }
  const { requests } = gameWindows(h)
  const keepOut = mapKeepOutZones(h)
  assert.deepEqual(arrangePanels(requests, h, { keepOut }), arrangePanels(requests, h, { keepOut }))
})

test('arrangePanels: nothing free -> the place that covers the least of the keep-out zones', () => {
  // A tall window under a full-width toolbar: it cannot avoid the bar, it covers as little of it as it can.
  const host = { width: 1000, height: 460 }
  const toolbar: Rect = { x: 0, y: 0, width: 1000, height: 50 }
  const out = arrangePanels([{ id: 'a', size: { width: 300, height: 420 }, preferred: { x: 8, y: 8 } }], host, { keepOut: [toolbar] })
  assert.equal(out.a.y, 32)
  // Without keep-out zones nothing changes: the cascade from the preferred place.
  const plain = arrangePanels([{ id: 'a', size: { width: 300, height: 420 }, preferred: { x: 8, y: 8 } }], host)
  assert.deepEqual(plain.a, { x: 8, y: 8 })
})
