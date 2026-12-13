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
    }
    /** Reserved for the panels layer (src/panels/); passed through untouched. */
    panels?: unknown
    marquee?: {
      crossing?: 'leftward-or-shift' | 'leftward' | 'shift' | 'never' | 'always'
      minPx?: number
    }
  }
  export default config
}
