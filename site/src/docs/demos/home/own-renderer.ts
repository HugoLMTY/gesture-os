import { createApps } from 'gesture-os/apps'
import { createHome } from 'gesture-os/home'
import { defineDemo } from '../define'

export default defineDemo({
  height: 400,
  html: '<div id="host"></div>',
  css: `
    #host { height: 100%; }
    #host button { border: 1px solid var(--border); border-radius: 12px; background: var(--card); color: var(--foreground); cursor: pointer; }
    [data-sky] { height: 100%; padding: 8px 12px; text-align: right; color: var(--muted-foreground); }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const apps = createApps()
    for (const id of ['notes', 'sky']) {
      apps.register({ id, name: id, mount(el) { el.textContent = id; el.setAttribute(`data-${id}`, ''); return { unmount() {} } } })
    }
    const home = createHome({
      apps,
      rules: { limits: { columns: 4, rows: 6 } },
      doc: { v: 1, pages: [{ id: 'main', kind: 'grid', backdrop: 'sky', tiles: [
        { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
        { id: 'notes', type: 'app', ref: 'notes', col: 2, row: 0, width: 1, height: 1 },
      ] }] },
    })
    home.on('tile', ({ tile }) => s.say(`activate('${tile.ref}')`))
    apps.on('front', ({ front }) => { if (front) s.say(s.t(`“${front}” is in front`, `« ${front} » est au premier plan`)) })
    return { home, host }
  },
})
