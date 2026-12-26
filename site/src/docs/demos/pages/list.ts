import { defineDemo } from '../define'

export default defineDemo({
  height: 200,
  html: (s) => `
    <p>${s.t('“Drafts” starts switched off. The example then switches “Home” off and every other page on: “Music” took over as the current page.', '« Drafts » est éteinte au départ. L’exemple éteint ensuite « Home » et allume toutes les autres : « Music » devient la page courante.')}</p>
    <nav id="tabs"></nav>`,
  css: `
    #tabs { display: flex; gap: 8px; }
    #tabs button { min-height: 44px; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #tabs button[aria-current] { background: var(--primary); color: var(--primary-foreground); }
  `,
  ambient: (s) => {
    const tabs = s.root.querySelector<HTMLElement>('#tabs')!
    return { tabs }
  },
  // The component has its own button: press it.
  mastok: { ambient: () => ({}), height: 432, html: '', css: 'button { min-height: 44px; } h2 { text-align: center; user-select: none; -webkit-user-select: none; }' },
})
