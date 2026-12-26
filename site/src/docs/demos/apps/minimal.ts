import { defineDemo } from '../define'

export default defineDemo({
  height: 240,
  html: '<div id="apps"></div>',
  css: `
    #apps { position: relative; height: 100%; border: 1px solid var(--border); border-radius: 12px; }
    #apps [data-gos-app] { position: absolute; inset: 0; display: grid; place-items: center; font-size: 28px; font-variant-numeric: tabular-nums; }
  `,
  ambient: (s) => {
    const hostEl = s.root.querySelector<HTMLElement>('#apps')!
    return { hostEl }
  },
  mastok: { ambient: () => ({}), height: 432, html: '', css: 'p { text-align: center; font-size: 28px; font-variant-numeric: tabular-nums; }' },
})
