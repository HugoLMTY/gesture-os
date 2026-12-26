import type { Gestures } from 'gesture-os'
import type { Presence } from 'gesture-os/presence'
declare const presence: Presence
declare const gestures: Gestures
declare const viewerEl: HTMLElement
declare function drawAvatars(names: string[]): void
declare function showViewer(): void
// ---8<---
import { attach } from 'gesture-os'
import { createPlaces } from 'gesture-os/presence'

const places = createPlaces({ presence })
const view3d = places.canvas('view3d')                       // a surface of the app, by a stable id
attach(viewerEl, gestures, { canvas: view3d })               // shown while on screen; my pointer over it is my cursor

view3d.on('here', (people) => drawAvatars(people.map((p) => p.name)))   // who shows it, me first
view3d.on('bring', showViewer)                               // the one I follow is there and I am not
