declare module 'virtual:gesture-kit-config' {
  /** Parsed `gesture-kit.config.json` from the app root (`{}` when missing). Layer it with `resolveConfig`. */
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
    marquee?: {
      crossing?: 'leftward-or-shift' | 'leftward' | 'shift' | 'never' | 'always'
      minPx?: number
    }
  }
  export default config
}
