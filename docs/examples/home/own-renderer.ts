import type { Home } from 'gesture-os/home'
declare const home: Home                                     // with applications
declare const host: HTMLElement                              // with a size
// ---8<---
import type { AppEmbed } from 'gesture-os/apps'
import { gridMetrics, tileBox } from 'gesture-os/grid'

const backdrop = document.createElement('div')
const layer = document.createElement('div')
host.style.position = 'relative'
backdrop.style.cssText = 'position: absolute; inset: 0'
layer.style.cssText = 'position: absolute; inset: 0'
host.append(backdrop, layer)

function render() {
  const page = home.pages.current
  const metrics = gridMetrics(host.clientWidth, host.clientHeight, home.limits, 8)
  layer.replaceChildren(...home.tiles().map((tile) => {      // already in the cells of this orientation
    const box = tileBox(tile, metrics)
    const el = document.createElement('button')
    el.textContent = tile.ref
    el.style.cssText = `position: absolute; left: ${box.x}px; top: ${box.y}px; width: ${box.width}px; height: ${box.height}px`
    el.onclick = () => home.activate(page!, tile.id)
    return el
  }))
  const embed = home.embedOf(page ?? '', 'backdrop')         // the home makes embeds, you give each an element
  backdrop.replaceChildren(...(embed ? [surfaceOf(embed)] : []))
  embed?.attach(surfaceOf(embed))                            // nothing happens when it already has this one
}

const surfaces = new WeakMap<AppEmbed, HTMLElement>()
function surfaceOf(embed: AppEmbed): HTMLElement {
  let el = surfaces.get(embed)
  if (!el) surfaces.set(embed, (el = document.createElement('div')))
  return el
}

new ResizeObserver(() => {
  home.setLandscape(host.clientWidth >= host.clientHeight)
  render()
}).observe(host)
home.on('change', render)                                    // doc, view, embeds, opened
render()
