import { defineDemo } from '../define'

export default defineDemo({
  height: 512,
  html: '<div id="home"></div>',
  css: `
    #home { position: relative; height: 100%; }
    [data-gos-home-tile] { display: grid; place-items: center; background: #8882; border-radius: 12px; cursor: pointer; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#home')!
    return { host }
  },
  mastok: {
    height: 632,
    ambient: () => ({}),
    css: '[data-mhm-tile] button { width: 100%; height: 100%; border: 0; border-radius: 12px; background: #8882; color: inherit; cursor: pointer; }',
  },
})
