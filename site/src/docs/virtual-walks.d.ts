/** Written at build time from docs/*.md: guide-walk.ts. */
declare module 'virtual:gos-walks' {
  export const guides: Record<string, import('./walk').GuideWalk>
}
