/** The application shown in "Make yours". It is checked by `sample.test.ts`. */
export const COUNTER = `import type { AppDefinition } from 'gesture-os/apps'

export const counter: AppDefinition<{ n: number }> = {
  id: 'counter',
  name: 'Counter',
  icon: 'plus',
  mount(el, ctx) {
    let n = ctx.state?.n ?? 0
    const button = el.appendChild(document.createElement('button'))
    button.textContent = String(n)
    button.onclick = () => (button.textContent = String(++n))
    return { snapshot: () => ({ n }), unmount: () => button.remove() }
  },
}`
