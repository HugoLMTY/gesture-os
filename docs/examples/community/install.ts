// ---8<---
import { createApps } from 'gesture-os/apps'
import app from 'my-gesture-app'

const apps = createApps({
  box: (_run, el) => ({ width: el?.offsetWidth ?? 0, height: el?.offsetHeight ?? 0, landscape: (el?.offsetWidth ?? 0) >= (el?.offsetHeight ?? 0) }),
})
apps.register(app)
