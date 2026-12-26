// Written by examples-vite.ts.
declare module 'virtual:gos-demos' {
  /** Every example that has a harness, by id. `mastokHeight` is there when it has a Mastok demo too. */
  export const demos: Record<string, { height: number; mastokHeight?: number }>
}

declare module 'virtual:gos-demo-examples' {
  type Load = () => Promise<Record<string, unknown>>
  export const examples: Record<string, { gos: Load; mastok?: Load }>
}
