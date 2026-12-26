// What an example imports that does not exist here: a package of the reader's choosing.
declare module 'my-gesture-app' {
  import type { AppDefinition } from 'gesture-os/apps'
  const app: AppDefinition
  export default app
}
