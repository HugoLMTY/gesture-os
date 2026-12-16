// Panels as commands and values: pin, collapse, open, close, reset, save... and the opacity of the active panel.
// Works with the object createPanels() returns, or the core. No DOM.
import type { Commands, CommandEvent } from '../commands.ts'
import type { PanelsConfig } from './config.ts'
import type { PanelCore } from './store.ts'

type PanelLike = Pick<PanelCore, 'id' | 'state' | 'pin' | 'collapse' | 'hide' | 'show' | 'toggle' | 'setOpacity'
  | 'bringToFront' | 'resetPosition' | 'resetSize'>
export interface PanelCommandsTarget {
  list(): PanelLike[]
  get(id: string): PanelLike | undefined
  readonly config: Pick<PanelsConfig, 'minOpacity'>
  save(): unknown
  revert(): void
  rearrange(): void
  /** Optional: `${prefix}s.collapse` is registered when it is there (createPanels and the core have it). */
  collapseAll?(): unknown
  /** Optional: `${prefix}s.close` is registered when it is there (createPanels and the core have it). */
  hideReopenable?(): unknown
}
export interface PanelCommandsOptions { prefix?: string }

/** The visible panel with the highest stacking order. */
export function activePanel(panels: Pick<PanelCommandsTarget, 'list'>): PanelLike | undefined {
  let best: PanelLike | undefined
  for (const p of panels.list()) {
    if (p.state.visible && (!best || p.state.order > best.state.order)) best = p
  }
  return best
}

/** Registers `${prefix}.pin|collapse|close|open|toggle|reset`, `${prefix}s.save|revert|rearrange|collapse|close` and
 *  the value `${prefix}.opacity`. Returns the unregister function. No default bindings: the app binds them. */
export function panelCommands(panels: PanelCommandsTarget, os: Commands, { prefix = 'panel' }: PanelCommandsOptions = {}): () => void {
  /** `args.id` when it is given (unknown id: no target), else the active panel. */
  const target = (e: CommandEvent): PanelLike | undefined => {
    const id = e.args.id
    return typeof id === 'string' ? panels.get(id) : activePanel(panels)
  }
  const on = (e: CommandEvent): boolean | undefined => (typeof e.args.on === 'boolean' ? e.args.on : undefined)
  const each = (fn: (p: PanelLike, e: CommandEvent) => void) => (e: CommandEvent): boolean => {
    const p = target(e)
    if (!p) return false
    fn(p, e)
    return true
  }
  const off = [
    os.command(`${prefix}.pin`, each((p, e) => p.pin(on(e))), { label: 'Pin panel' }),
    os.command(`${prefix}.collapse`, each((p, e) => p.collapse(on(e))), { label: 'Collapse panel' }),
    os.command(`${prefix}.close`, each((p) => p.hide()), { label: 'Close panel' }),
    os.command(`${prefix}.open`, each((p) => { p.show(); p.bringToFront() }), { label: 'Open panel' }),
    os.command(`${prefix}.toggle`, each((p) => { p.toggle(); if (p.state.visible) p.bringToFront() }), { label: 'Toggle panel' }),
    os.command(`${prefix}.reset`, each((p) => { p.resetPosition(); p.resetSize() }), { label: 'Reset panel' }),
    os.command(`${prefix}s.save`, () => { Promise.resolve(panels.save()).catch((err) => console.error(err)) }, { label: 'Save panel layout' }),
    os.command(`${prefix}s.revert`, () => { panels.revert() }, { label: 'Revert panel layout' }),
    os.command(`${prefix}s.rearrange`, () => { panels.rearrange() }, { label: 'Rearrange panels' }),
    ...(panels.collapseAll
      ? [os.command(`${prefix}s.collapse`, () => { panels.collapseAll!() }, { label: 'Collapse every panel' })]
      : []),
    ...(panels.hideReopenable
      ? [os.command(`${prefix}s.close`, () => { panels.hideReopenable!() }, { label: 'Close the panels that can be opened again' })]
      : []),
    os.value(`${prefix}.opacity`, {
      // read at each use, so it follows a live config
      get range(): [number, number] { return [panels.config.minOpacity, 1] },
      get: () => activePanel(panels)?.state.opacity ?? 1,
      set: (v) => { activePanel(panels)?.setOpacity(v) },
      label: 'Opacity',
    }),
  ]
  return () => { for (const u of off) u() }
}
