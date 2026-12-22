/** The packages listed on npm under the community keyword, read when the site is built (`community-vite.ts`). */
declare module 'virtual:community' {
  const entries: import('./npm.ts').CommunityEntry[]
  export default entries
}
