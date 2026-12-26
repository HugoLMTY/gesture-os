import { defineDemo } from '../define'

export default defineDemo({
  height: 220,
  html: (s) => `
    <p id="label" role="status"></p>
    <button type="button" id="back">${s.t('Back', 'Précédente')}</button>
    <button type="button" id="next">${s.t('Next', 'Suivante')}</button>`,
  css: `
    #demo { text-align: center; }
    #label { min-height: 24px; font-size: 18px; }
    button { min-height: 44px; margin: 0 4px; padding: 0 20px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    button:disabled { opacity: .45; cursor: default; }
  `,
  ambient: (s) => {
    const back = s.root.querySelector<HTMLButtonElement>('#back')!
    const next = s.root.querySelector<HTMLButtonElement>('#next')!
    const label = s.root.querySelector<HTMLElement>('#label')!
    return { back, next, label }
  },
})
