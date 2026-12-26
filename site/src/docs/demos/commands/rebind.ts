import { attachKeys, createCommands, resolveBindings } from 'gesture-os'
import type { BindingsLayer } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 400,
  html: (s) => `
    <p class="hint">${s.t('Needs a keyboard. Click a command, then press the new key. Reset goes back to the default. Bind the same key twice to see the warning.', 'Il faut un clavier. Cliquez une commande, puis tapez la nouvelle touche. Reset revient au réglage d’origine. Donnez la même touche à deux commandes pour voir l’avertissement.')}</p>
    <ul id="list"></ul>
    <pre id="problems"></pre>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 12px; }
    #list { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
    #list li { display: flex; gap: 8px; }
    #list button { min-height: 44px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #list button:first-child { flex: 1; text-align: left; }
    #problems { margin: 8px 0 0; color: var(--destructive); font-size: 12px; white-space: pre-wrap; }
  `,
  ambient: (s) => {
    const list = s.root.querySelector<HTMLElement>('#list')!
    const problems = s.root.querySelector<HTMLElement>('#problems')!
    const defaults: BindingsLayer = { save: ['key:Mod+S'], undo: ['key:Mod+Z', 'touch3:tap'], grid: ['key:G'] }
    // Kept the same object: the example took the name `user` once.
    const user: BindingsLayer = {}
    const merged = () => resolveBindings(defaults, user)
    const saveBindings = (next: BindingsLayer) => {
      const copy = { ...next }
      for (const name of Object.keys(user)) delete user[name]
      Object.assign(user, copy)
    }
    const os = createCommands({ bindings: merged })
    attachKeys(window, os)
    os.command('save', () => s.say('save'), { label: s.t('Save', 'Enregistrer') })
    os.command('undo', () => s.say('undo'), { label: s.t('Undo', 'Annuler') })
    os.command('grid', () => s.say('grid'), { label: s.t('Grid', 'Grille') })
    return { os, list, problems, user, merged, saveBindings }
  },
})
