import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CAPTURE_TIMEOUT, MAX_THUMBNAIL } from '../src/apps/index.ts'
import type { AppInstance } from '../src/apps/index.ts'
import { el, makeApps, probeApp, tick } from './apps-fixtures.ts'

/** A mounted embed of an application whose instance has `extra` (usually a `thumbnail`). */
async function mounted(extra: Partial<AppInstance> = {}) {
  const made = makeApps()
  made.apps.register(probeApp('clock', {}, extra).def)
  const e = made.apps.embed('clock', 'k')
  e.attach(el())
  await tick()
  return { ...made, e }
}
const png = (n: number | string) => `data:image/png;base64,${n}`
/** Lets the promise jobs run while `setTimeout` is mocked. */
const jobs = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }

test('capture() asks the instance now, keeps the thumbnail and resolves with it', async () => {
  let n = 0
  const { e, apps } = await mounted({ thumbnail: () => png(++n) })
  let runs = 0
  apps.on('runs', () => { runs++ })
  assert.equal(await e.capture(), png(1))
  assert.equal(e.thumbnail(), png(1))
  assert.equal(apps.embeds()[0].thumbnail, png(1))
  assert.equal(runs, 1)
  assert.equal(await e.capture(), png(2))
  const same = await mounted({ thumbnail: () => Promise.resolve(png('A')) })
  await same.e.capture()
  let again = 0
  same.apps.on('runs', () => { again++ })
  assert.equal(await same.e.capture(), png('A'))
  assert.equal(again, 0)                                   // unchanged: nothing is told
})

test('capture() answers with the kept thumbnail: no thumbnail(), not mounted, too long, throwing, rejecting', async () => {
  const none = await mounted()
  assert.equal(await none.e.capture(), null)
  const starting = makeApps()
  starting.apps.register(probeApp('clock', {}, { thumbnail: () => png(1) }).def)
  assert.equal(await starting.apps.embed('clock', 'k').capture(), null)

  let answer: () => unknown = () => png('A')
  const { e, events } = await mounted({ thumbnail: () => answer() as string })
  await e.capture()
  for (const bad of [() => png('x'.repeat(MAX_THUMBNAIL)), () => '', () => 5, () => null, () => { throw new Error('x') }, () => Promise.reject(new Error('y'))]) {
    answer = bad
    assert.equal(await e.capture(), png('A'))
  }
  assert.deepEqual(events, ['error thumbnail', 'error thumbnail'])
  e.suspend()
  assert.equal(await e.capture(), png('A'))                // suspended: the one kept
})

test('a silent instance: capture() resolves with the kept one after CAPTURE_TIMEOUT, and a late answer is still kept', async (t) => {
  let release!: (s: string) => void
  let silent = false
  const { e } = await mounted({ thumbnail: () => (silent ? new Promise<string>((r) => { release = r }) : png('A')) })
  await e.capture()
  silent = true
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let got: string | null | undefined
  void e.capture().then((s) => { got = s })
  t.mock.timers.tick(CAPTURE_TIMEOUT - 1)
  await jobs()
  assert.equal(got, undefined)
  t.mock.timers.tick(1)
  await jobs()
  assert.equal(got, png('A'))
  release(png('B'))
  await jobs()
  assert.equal(e.thumbnail(), png('B'))
})

test('a late answer of an older request does not replace a newer one', async () => {
  const releases: ((s: string) => void)[] = []
  const { e } = await mounted({ thumbnail: () => new Promise<string>((r) => { releases.push(r) }) })
  const first = e.capture(), second = e.capture()
  releases[1](png('new'))
  assert.equal(await second, png('new'))
  releases[0](png('old'))
  assert.equal(await first, png('new'))
  assert.equal(e.thumbnail(), png('new'))
})

test('capture() of a stopped or dead embed is null, also when it is stopped while waiting', async () => {
  let release!: (s: string) => void
  let wait = false
  const { e, apps } = await mounted({ thumbnail: () => (wait ? new Promise<string>((r) => { release = r }) : png('A')) })
  await e.capture()
  wait = true
  const pending = e.capture()
  e.stop()
  release(png('B'))
  assert.equal(await pending, null)
  assert.equal(await e.capture(), null)
  assert.equal(await apps.embed('nope', 'k').capture(), null)
})
