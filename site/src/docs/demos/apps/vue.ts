import { defineDemo } from '../define'

export default defineDemo({
  height: 200,
  html: '<div id="host"></div>',
  css: `
    #host { display: grid; place-items: center; height: 100%; }
    #host button { min-width: 88px; min-height: 64px; border: 1px solid var(--border); border-radius: 16px; background: var(--card); color: var(--foreground); font-size: 24px; cursor: pointer; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    return { host }
  },
  // The component draws the counter; each press adds its `step`.
  mastok: { ambient: () => ({}), height: 432, html: '', css: 'button { display: block; min-width: 88px; min-height: 64px; margin: 24px auto; font-size: 24px; }' },
})
