/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { stripTypeScriptTypes } from 'node:module'
import { createApps } from 'gesture-os/apps'
import { COUNTER } from './sample.ts'

test('the sample of "Make yours" runs and keeps its count', async () => {
  const code = `${stripTypeScriptTypes(COUNTER).replace('export const', 'const')}\nreturn counter`
  const buttons: { textContent: string; onclick?: () => void }[] = []
  const document = { createElement: () => ({ textContent: '', remove: () => buttons.pop() }) }
  const definition = new Function('document', code)(document)
  const apps = createApps()
  apps.register(definition)
  const open = apps.open('counter')
  apps.attach('counter', { appendChild: (b: (typeof buttons)[number]) => (buttons.push(b), b) } as unknown as HTMLElement)
  assert.equal(await open, true)
  buttons[0]!.onclick!()
  assert.equal(buttons[0]!.textContent, '1')
  assert.deepEqual(apps.snapshot().runs, [{ app: 'counter', state: { n: 1 } }])
  apps.destroy()
})
