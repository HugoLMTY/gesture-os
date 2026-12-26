// Written by examples-vite.ts.
declare module 'virtual:gos-demos' {
  /**
   * Every example that has a harness, by id. `height` is there when it has a GestureOS demo, `mastokHeight` when it has a
   * Mastok one; `log` and `mastokLog` say that the variant shows lines under itself.
   */
  export const demos: Record<string, { height?: number; log?: boolean; mastokHeight?: number; mastokLog?: boolean }>
}

declare module 'virtual:gos-demo-examples' {
  type Load = () => Promise<Record<string, unknown>>
  export const examples: Record<string, { gos?: Load; mastok?: Load }>
}
