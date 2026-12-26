import { createApps } from 'gesture-os/apps'
import { defineDemo } from '../define'

export default defineDemo({
  height: 340,
  html: (s) => `
    <p class="hint">${s.t('One application, two places. The card was suspended, woken, then stopped; the backdrop still runs. No picture here: capture() ran before the mount had finished, and answered null.', 'Une application, deux endroits. La carte a été suspendue, réveillée, puis arrêtée ; le fond tourne toujours. Pas d’image ici : capture() est passée avant la fin du montage et a répondu null.')}</p>
    <div id="row"><div id="card"></div><img id="preview" alt="${s.t('Thumbnail of the card', 'Vignette de la carte')}" /></div>
    <div id="backdrop"></div>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    #row { display: flex; gap: 12px; margin-bottom: 12px; }
    #preview:not([src]) { display: none; }
    #card, #preview { flex: 1; min-width: 0; height: 90px; border: 1px dashed var(--border); border-radius: 12px; }
    #backdrop { position: relative; height: 90px; border: 1px solid var(--border); border-radius: 12px; }
    #backdrop [data-gos-app] { position: absolute; inset: 0; display: grid; place-items: center; font-size: 24px; font-variant-numeric: tabular-nums; }
  `,
  ambient: (s) => {
    const apps = createApps()
    apps.register({ id: 'clock', name: 'Clock', mount(el) {
      const tick = () => (el.textContent = new Date().toLocaleTimeString())
      tick()
      const timer = setInterval(tick, 1000)
      return {
        thumbnail: () => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#345"/><text x="80" y="52" fill="#fff" font-size="20" text-anchor="middle">${el.textContent}</text></svg>`)}`,
        unmount: () => { clearInterval(timer); el.textContent = '' },
      }
    } })
    const card = s.root.querySelector<HTMLElement>('#card')!
    const backdrop = s.root.querySelector<HTMLElement>('#backdrop')!
    const preview = s.root.querySelector<HTMLImageElement>('#preview')!
    return { apps, card, backdrop, preview }
  },
  mastok: { ambient: () => ({}), height: 432, html: '', css: 'p { text-align: center; font-size: 22px; }' },
})
