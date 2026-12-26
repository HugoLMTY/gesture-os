import { defineDemo } from '../define'

// What the page had saved, with one window that the example then moves.
const stored = {
  v: 1,
  elements: [{ id: 'notes', kind: 'window', app: 'notes', width: 360, height: 240, at: { to: 'page', corner: 'top-left', x: 24, y: 24 } }],
}

export default defineDemo({
  height: 320,
  html: (s) => `
    <div class="demo">
      <p class="hint">${s.t('No screen is involved: this is what the example prints.', 'Aucun écran n’intervient : voici ce que l’exemple écrit.')}</p>
      <pre aria-label="console.log"></pre>
    </div>`,
  css: `
    .demo { display: flex; flex-direction: column; gap: 10px; height: 100%; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    pre { flex: 1; min-height: 0; margin: 0; padding: 12px; overflow: auto; border: 1px solid var(--border); border-radius: 12px; background: var(--muted); font: 12px/1.7 'IBM Plex Mono', ui-monospace, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
    #say { display: none; }
  `,
  ambient: (s) => {
    const out = s.root.querySelector('pre')!
    console.log = (...parts: unknown[]) => {
      console.info(...parts)
      out.textContent += `${parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ')}\n`
    }
    return { stored }
  },
})
