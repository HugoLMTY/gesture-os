declare module 'virtual:gesture-os-config' {
  /** Parsed `gesture-os.config.json` from the app root (`{}` when missing). Layer it with `resolveConfig`. */
  const config: {
    press?: {
      tapPx?: number
      touchFactor?: number
      clickMs?: number
      holdMs?: number
      doubleMs?: number
      doublePx?: number
      multiTapMs?: number
      multiTapPx?: number
      holdPx?: number | null
      holdTouchPx?: number | null
      holdDragPx?: number | null
    }
    marquee?: {
      crossing?: 'leftward-or-shift' | 'leftward' | 'shift' | 'never' | 'always'
      minPx?: number
    }
    /** Which triggers call which command: `resolveBindings(config.bindings, …)`. */
    bindings?: import('gesture-os').BindingsLayer
    /** Read by the panels layer: `resolvePanelsConfig(config.panels, …)`. */
    panels?: unknown
    /** Read by the grid layer: `resolveGridConfig(config.grid, …)`. */
    grid?: unknown
    /** Read by the pages layer: `resolvePagesConfig(config.pages, …)`. */
    pages?: unknown
    /** Read by the hands layer: `resolveHandsConfig(config.hands, …)`. */
    hands?: unknown
    /** Read by the view layer: `resolveViewConfig(config, …)`. */
    view?: unknown
  }
  export default config
}
