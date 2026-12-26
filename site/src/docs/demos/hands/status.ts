import { createSourceBase, type SourceErrorCode } from 'gesture-os/hands'
import { defineDemo } from '../define'
import { KIT_CSS, find, onAct } from '../handoff/lib/kit'

const STATES: [string, 'loading' | 'live' | 'error', SourceErrorCode?][] = [
  ['loading', 'loading'],
  ['live', 'live'],
  ['denied', 'error', 'denied'],
  ['busy', 'error', 'busy'],
  ['insecure', 'error', 'insecure'],
]

export default defineDemo({
  height: 300,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('No camera is opened: the buttons make a stand-in source report each state.', 'Aucune caméra n’est ouverte : les boutons font annoncer chaque état à une source factice.')}</p>
      <div class="kit-bar">${STATES.map(([name]) => `<button type="button" data-act="${name}">${name}</button>`).join('')}</div>
      <p data-status role="status"></p>
    </div>`,
  css: `${KIT_CSS} [data-status] { margin: 0; font-size: 16px; font-weight: 600; }`,
  ambient: (s) => {
    const base = createSourceBase('camera')
    for (const [name, status, code] of STATES) onAct(s.root, name, () => base.set(status, undefined, code))
    const line = find(s.root, '[data-status]')
    return { camera: base.source, showStatus: (text: string) => (line.textContent = text) }
  },
  // The Mastok version creates a real camera in its own setup.
  mastok: false,
})
