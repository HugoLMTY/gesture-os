/** What the site reads when it is built (`community-vite.ts`). */
declare module 'virtual:community' {
  /** The packages listed on npm under the community keyword. */
  const entries: import('./npm.ts').CommunityEntry[]
  export default entries
  /** The cards of `projects/`, in the order they are shown. */
  export const projects: import('../../../skill/card/card.mjs').ProjectCard[]
}
