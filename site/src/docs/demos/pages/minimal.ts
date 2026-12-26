import { defineDemo } from '../define'

export default defineDemo({
  height: 360,
  html: (s) => `
    <div id="viewport">
      <div id="track">
        <section><h2>Home</h2><p>${s.t('Drag sideways with a mouse, a finger or a pen.', 'Faites glisser sur le côté à la souris, au doigt ou au stylet.')}</p></section>
        <section><h2>Music</h2></section>
        <section><h2>Photos</h2></section>
      </div>
    </div>`,
  css: `
    #viewport { height: 100%; overflow: hidden; border: 1px solid var(--border); border-radius: 12px; cursor: grab; user-select: none; -webkit-user-select: none; }
    #track { display: flex; height: 100%; }
    section { flex: 0 0 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 16px; text-align: center; }
  `,
  ambient: (s) => {
    const viewport = s.root.querySelector<HTMLElement>('#viewport')!
    const track = s.root.querySelector<HTMLElement>('#track')!
    return { viewport, track }
  },
  mastok: { ambient: () => ({}), height: 432, css: 'h2 { text-align: center; user-select: none; -webkit-user-select: none; }' },
})
