import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PROFILES, checkProfile, resolveProfile, createApps } from '../src/apps/index.ts'

test('the starting profiles', () => {
  const { desktop, wall, tablet, phone, kiosk } = PROFILES
  assert.deepEqual([desktop.grid, desktop.unit, desktop.maxAlive, desktop.edit, desktop.home, desktop.switcher, desktop.idleMs], [{ columns: 8, rows: 6 }, { cells: 64, share: 0.75 }, 4, true, true, true, null])
  assert.deepEqual([wall.grid, wall.unit, wall.maxAlive, wall.edit], [{ columns: 6, rows: 12 }, { cells: 54, share: 0.85 }, 3, false])
  assert.deepEqual([tablet.grid, tablet.unit, tablet.maxAlive, tablet.edit], [{ columns: 6, rows: 8 }, { cells: 48, share: 0.75 }, 3, true])
  assert.deepEqual([phone.grid, phone.unit, phone.maxAlive, phone.edit], [{ columns: 4, rows: 6 }, { cells: 24, share: 0.5 }, 2, true])
  assert.deepEqual([kiosk.home, kiosk.switcher, kiosk.maxAlive], [false, false, 2])
  for (const p of Object.values(PROFILES)) assert.equal(p.kiosk, null)
})

test('the shipped profiles are frozen and resolve returns fresh copies', () => {
  assert.ok(Object.isFrozen(PROFILES.wall) && Object.isFrozen(PROFILES.wall.grid))
  const a = resolveProfile('wall')
  a.grid.columns = 99
  assert.equal(PROFILES.wall.grid.columns, 6)
  assert.equal(resolveProfile('wall').grid.columns, 6)
  assert.deepEqual(resolveProfile('wall'), PROFILES.wall)
})

test('layers apply in order, valid fields only, nothing throws', () => {
  const p = resolveProfile('wall', { kiosk: 'game', maxAlive: 5 }, { maxAlive: 'many', grid: { columns: 8, rows: -1 } }, null, 7, { idleMs: 30000, unit: { share: 2 } })
  assert.equal(p.kiosk, 'game')
  assert.equal(p.maxAlive, 5)
  assert.deepEqual(p.grid, { columns: 8, rows: 12 })
  assert.equal(p.idleMs, 30000)
  assert.deepEqual(p.unit, { cells: 54, share: 0.85 })
  assert.equal(p.id, 'wall')
})

test('a profile given as a base object is completed from the tablet', () => {
  const p = resolveProfile({ id: 'custom', kiosk: 'x' } as any)
  assert.equal(p.id, 'custom')
  assert.equal(p.kiosk, 'x')
  assert.deepEqual(p.grid, PROFILES.tablet.grid)
  assert.equal(resolveProfile('nope' as any).id, 'tablet')
})

test('checkProfile lists what is wrong and is quiet when clean', () => {
  assert.deepEqual(checkProfile({}), [])
  assert.deepEqual(checkProfile(undefined), [])
  assert.deepEqual(checkProfile(PROFILES.phone), [])
  const bad = checkProfile({ maxAlive: 0, kiosk: 'Bad Id', grid: { columns: 1.5 }, idleMs: -1, flavour: 'x', home: 'yes' })
  assert.equal(bad.length, 6)
  assert.ok(bad.some((m) => m.includes('maxAlive')) && bad.some((m) => m.includes('flavour')))
  assert.deepEqual(checkProfile(42), ['a profile must be an object'])
})

test('setProfile sanitizes, emits profile, and the apps read it live', () => {
  const apps = createApps({ profile: PROFILES.phone })
  assert.equal(apps.profile.maxAlive, 2)
  const seen: string[] = []
  apps.on('profile', (p) => seen.push(p.id))
  apps.setProfile({ ...PROFILES.wall, maxAlive: -3 })
  assert.equal(apps.profile.maxAlive, 3)             // wall's, the invalid one was ignored
  assert.deepEqual(seen, ['wall'])
})

test('ctx.profile and ctx.services', async () => {
  const apps = createApps({ profile: PROFILES.wall, services: { name: 'svc' } })
  apps.register({ id: 'a', name: 'a' })
  void apps.open('a')
  const ctx = apps.context('a')!
  assert.equal(ctx.profile.id, 'wall')
  assert.deepEqual(ctx.services, { name: 'svc' })
  apps.setProfile(PROFILES.phone)
  assert.equal(ctx.profile.id, 'phone')
})
