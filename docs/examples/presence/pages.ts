import type { Presence } from 'gesture-os/presence'
import type { Pages } from 'gesture-os/pages'
import type { Apps } from 'gesture-os/apps'
declare const presence: Presence
declare const pages: Pages
declare const apps: Apps
declare function drawAvatars(names: string[]): void
// ---8<---
import { createPlaces } from 'gesture-os/presence'

const places = createPlaces({ presence, pages, apps })       // either may be left out

places.page('home').on('here', (people) => drawAvatars(people.map((p) => p.name)))
places.app('notes').cursor({ x: 0.2, y: 0.4 })               // on the application: space 'app:notes'
places.on('here', (people) => drawAvatars(people.map((p) => p.name)))   // who shares any surface with me
