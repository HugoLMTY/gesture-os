/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { KEYWORD } from './config.ts'
import { entriesFrom } from './npm.ts'

const pkg = (over: Record<string, unknown> = {}) => ({
  package: {
    name: 'hello-app',
    version: '1.2.3',
    description: 'Says hello.',
    keywords: [KEYWORD, 'other'],
    date: '2026-03-01T10:00:00.000Z',
    publisher: { username: 'ada' },
    links: { npm: 'https://www.npmjs.com/package/hello-app', repository: 'git+https://github.com/ada/hello-app.git' },
    ...over,
  },
})
const read = (objects: unknown[], o: { hidden?: string[]; featured?: string[] } = {}) =>
  entriesFrom({ objects, total: objects.length }, { hidden: o.hidden ?? [], featured: o.featured ?? [] })
const one = (over: Record<string, unknown>) => read([pkg(over)])[0]!

test('a well formed package', () => {
  assert.deepEqual(read([pkg()]), [{
    name: 'hello-app',
    kind: 'app',
    description: 'Says hello.',
    version: '1.2.3',
    date: '2026-03-01T10:00:00.000Z',
    by: 'ada',
    npm: 'https://www.npmjs.com/package/hello-app',
    repository: 'https://github.com/ada/hello-app',
    featured: false,
  }])
})

test('never throws, and skips what is malformed', () => {
  for (const answer of [undefined, null, 0, 'x', [], {}, { objects: 'x' }, { objects: {} }]) {
    assert.deepEqual(entriesFrom(answer, { hidden: [], featured: [] }), [])
  }
  const list = read([null, 3, 'x', [], {}, { package: null }, { package: 'x' }, pkg({ name: 5 }), pkg({ keywords: 'no' }), pkg()])
  assert.deepEqual(list.map((e) => e.name), ['hello-app'])
})

test('the name must be a valid npm name', () => {
  for (const name of ['', 'Upper', '.dot', '_under', 'a b', 'a/b', '@scope', '@scope/', '@/a', '@a/../b', 'a/../../evil', 'a?b', 'a#b', 'a%2fb', '<img>', 'x'.repeat(215), 'é']) {
    assert.deepEqual(read([pkg({ name })]), [], name)
  }
  for (const name of ['a', 'a.b_c-d', '@scope/name', 'x'.repeat(214)]) assert.equal(one({ name }).name, name)
})

test('the package must carry the keyword itself', () => {
  for (const keywords of [[], ['gesture-os'], [`${KEYWORD}s`], undefined, null, { 0: KEYWORD }, KEYWORD]) {
    assert.deepEqual(read([pkg({ keywords })]), [], String(keywords))
  }
})

test('the npm link is built from the name, never taken from the answer', () => {
  assert.equal(one({ links: { npm: 'javascript:alert(1)' } }).npm, 'https://www.npmjs.com/package/hello-app')
  assert.equal(one({ name: '@ada/x', links: undefined }).npm, 'https://www.npmjs.com/package/@ada/x')
})

test('the description is collapsed, trimmed and cut at 160 characters', () => {
  assert.equal(one({ description: '  two \n\n  words\t ' }).description, 'two words')
  assert.equal(one({ description: undefined }).description, '')
  assert.equal(one({ description: { toString: () => 'x' } }).description, '')
  assert.equal(one({ description: 'a'.repeat(160) }).description, 'a'.repeat(160))
  assert.equal(one({ description: 'a'.repeat(161) }).description, `${'a'.repeat(159)}…`)
  assert.equal(Array.from(one({ description: '😀'.repeat(200) }).description).length, 160)
  // HTML stays text (Vue escapes it), characters that reorder or hide text go.
  assert.equal(one({ description: '<img src=x onerror=alert(1)>' }).description, '<img src=x onerror=alert(1)>')
  assert.equal(one({ description: 'a\u202eb\u0000c' }).description, 'abc')
})

test('the version', () => {
  for (const version of ['1.0.0', '0.9.0-rc.8+build.1', 'x'.repeat(32)]) assert.equal(one({ version }).version, version)
  for (const version of ['x'.repeat(33), '1.0 0', '<b>', '', 3, null]) assert.equal(one({ version }).version, '', String(version))
})

test('the date', () => {
  assert.equal(one({ date: '2026-03-01' }).date, '2026-03-01T00:00:00.000Z')
  for (const date of ['yesterday', '2026-13-40T00:00:00Z', 'March 1, 2026', 12345, null, undefined]) assert.equal(one({ date }).date, null, String(date))
})

test('the publisher', () => {
  assert.equal(one({ publisher: { username: 'x'.repeat(40) } }).by, 'x'.repeat(40))
  for (const publisher of [{ username: 'x'.repeat(41) }, { username: 'GitHub Actions' }, { username: 5 }, {}, null, 'ada']) {
    assert.equal(one({ publisher }).by, '', JSON.stringify(publisher))
  }
})

test('the repository: https on the three forges only', () => {
  const repo = (repository: unknown) => one({ links: { repository } }).repository
  assert.equal(repo('https://github.com/a/b'), 'https://github.com/a/b')
  assert.equal(repo('git+https://gitlab.com/a/b.git'), 'https://gitlab.com/a/b')
  assert.equal(repo('https://codeberg.org/a/b/?q=1#x'), 'https://codeberg.org/a/b')
  for (const bad of [
    'javascript:alert(1)', 'git+javascript:alert(1)', 'data:text/html,x', 'http://github.com/a/b', 'git://github.com/a/b.git',
    'git@github.com:a/b.git', 'https://github.com.evil.com/a/b', 'https://evil.com/github.com/a', 'https://github.com@evil.com/a/b',
    'https://user:pw@github.com/a/b', 'https://github.com:8443/a/b', 'https://www.github.com/a/b', 'https://github.com/', 'nonsense',
    `https://github.com/${'a'.repeat(400)}`, 5, null, { url: 'https://github.com/a/b' },
  ]) assert.equal(repo(bad), null, String(bad))
})

test('a name appears once', () => {
  assert.deepEqual(read([pkg(), pkg({ version: '9.9.9' })]).map((e) => e.version), ['1.2.3'])
})

test('hidden packages are left out, featured ones come first, then the newest', () => {
  const objects = [
    pkg({ name: 'old', date: '2024-01-01' }),
    pkg({ name: 'new', date: '2026-01-01' }),
    pkg({ name: 'undated', date: undefined }),
    pkg({ name: 'picked', date: '2020-01-01' }),
    pkg({ name: 'spam', date: '2027-01-01' }),
  ]
  const list = read(objects, { hidden: ['spam'], featured: ['picked', 'not-there'] })
  assert.deepEqual(list.map((e) => [e.name, e.featured]), [['picked', true], ['new', false], ['old', false], ['undated', false]])
})

test('at most 60 entries, the best ones', () => {
  const objects = Array.from({ length: 70 }, (_, i) => pkg({ name: `app-${i}`, date: new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString() }))
  const list = read(objects, { featured: ['app-0'] })
  assert.equal(list.length, 60)
  assert.equal(list[0]!.name, 'app-0')
  assert.equal(list[1]!.name, 'app-69')
})
