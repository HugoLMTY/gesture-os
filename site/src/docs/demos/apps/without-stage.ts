import { createCommands } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 200,
  html: '<div id="stage"></div>',
  css: `#stage { display: grid; place-items: center; height: 100%; border: 1px solid var(--border); border-radius: 12px; font-size: 32px; font-variant-numeric: tabular-nums; }`,
  ambient: (s) => {
    const os = createCommands({})
    const stageEl = s.root.querySelector<HTMLElement>('#stage')!
    return { os, stageEl }
  },
})
