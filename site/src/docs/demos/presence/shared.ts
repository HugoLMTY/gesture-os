import { createShared } from 'gesture-os/presence'
import { defineDemo } from '../define'
import { KIT_CSS, addLine, find, onAct } from '../handoff/lib/kit'
import { join, pair } from './lib/people'

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('Grace is simulated and shares the same document. What she writes or deletes is rendered here.', 'Grace est simulée et partage le même document. Ce qu’elle écrit ou efface s’affiche ici.')}</p>
      <div class="kit-cols">
        <section class="kit-screen"><strong>${s.t('This screen', 'Cet écran')}</strong><div class="kit-bar"><button type="button" data-act="my-write">${s.t('Write a note here', 'Écrire une note ici')}</button></div><ul data-doc></ul></section>
        <section class="kit-screen kit-other">
          <strong>Grace (${s.t('simulated', 'simulée')})</strong>
          <div class="kit-bar">
            <button type="button" data-act="write">${s.t('Write a note', 'Écrire une note')}</button>
            <button type="button" data-act="delete">${s.t('Delete one', 'En effacer une')}</button>
          </div>
          <p data-theirs></p>
        </section>
      </div>
    </div>`,
  css: KIT_CSS,
  ambient: (s) => {
    const { hub, transport, other } = pair('Desk', 'Grace')
    void transport.close()
    const presence = join(hub, s.t('You', 'Vous'))
    const hers = createShared({ presence: other, name: 'board:42' })
    hers.on('change', () => (find(s.root, '[data-theirs]').textContent = `${s.t('Her notes', 'Ses notes')}: ${hers.keys('note/').length}`))
    let n = 0
    onAct(s.root, 'write', () => hers.set(`note/g${++n}/text`, `${s.t('from Grace', 'de Grace')} ${n}`))
    onAct(s.root, 'delete', () => {
      const [key] = hers.keys('note/').slice(-1)
      if (key) hers.delete(key)
    })
    const list = find(s.root, '[data-doc]')
    return {
      presence,
      render: (key: string, value: unknown) => {
        const item = list.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)
        if (value === undefined) return item?.remove()
        if (!item) {
          addLine(list, '', 40)
          ;(list.lastElementChild as HTMLElement).dataset.key = key
        }
        list.querySelector(`[data-key="${CSS.escape(key)}"]`)!.textContent = `${key}: ${String(value)}`
      },
      warn: (text: string) => s.say(text),
    }
  },
  ready: (s, module) => {
    let mine = 0
    onAct(s.root, 'my-write', () => (module.write as (text: string) => boolean)(`${s.t('from here', 'd’ici')} ${++mine}`))
  },
})
