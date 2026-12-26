import { defineDemo } from '../define'

export default defineDemo({
  height: 240,
  html: '<div id="root"></div>',
  css: `
    #root { overflow: hidden; border: 1px solid var(--border); border-radius: 12px; text-align: center; padding-bottom: 8px; }
    #root section { height: 140px; display: grid; place-items: center; font-size: 22px; }
    #root div > div { transition: transform .3s; }
    button { min-height: 44px; padding: 0 20px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
  `,
  ambient: (s) => {
    const root = s.root.querySelector<HTMLElement>('#root')!
    return { root }
  },
})
