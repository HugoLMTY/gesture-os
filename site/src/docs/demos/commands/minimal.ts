import { defineDemo } from '../define'

export default defineDemo({
  height: 220,
  html: (s) => `
    <div id="box" tabindex="0">${s.t('Click or tap here, then press Ctrl + S (⌘ S on a Mac). It needs a keyboard.', 'Cliquez ou touchez ici, puis faites Ctrl + S (⌘ S sur Mac). Il faut un clavier.')}<b>0</b></div>`,
  css: `
    #box { display: grid; place-content: center; justify-items: center; gap: 8px; height: 100%; padding: 16px; border: 1px dashed var(--border); border-radius: 12px; text-align: center; cursor: pointer; }
    #box b { font-size: 28px; }
  `,
  ambient: (s) => {
    const box = s.root.querySelector<HTMLElement>('#box')!
    const save = () => {
      const count = box.querySelector('b')!
      count.textContent = String(Number(count.textContent) + 1)
      s.say('save()')
    }
    return { save }
  },
})
