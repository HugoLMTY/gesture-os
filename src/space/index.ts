// gesture-os/space: the model of a free page, the `space` kind of page of gesture-os/home. Windows of applications, zones of
// layout taken out of their window and controls of the page, placed in pixels and anchored to the page, the view or
// another element: the types, the reader that cleans any JSON, the geometry (anchors, resolution into rectangles,
// adaptation to a screen profile, separation, the magnet), the pure operations, the ceilings of what runs, the hooks
// for `HomeRules.kinds`, the controller (`createSpace`: grabs, intentions, the embeds of the windows) and its
// connections (to a home, to a pointer field, to the other screens that show the same page: `connectSpaceLive`, to another screen that takes a window: `spaceWindowView`, `connectSpaceHandoff`), and the DOM stage (`createSpaceStage`: one node per element, the embeds attached,
// the pointers driving the grabs). Only `createSpaceStage` touches a DOM, and nothing happens at import time. This
// package draws no component: a UI kit can put one over the stage.
//
// EXPERIMENTAL: the API of this module may change before gesture-os 0.9.0.
export {
  SPACE_PROFILES, resolveSpaceProfile, checkSpaceProfile, spaceProfileFor,
  emptySpace, sanitizeSpace, sameSpace, layoutOf, hasOwnLayout,
  sizesOf, clampWindowSize, sanitizeInsets, MIN_INSET_ZONE, parseAnchor, fallbackAnchor, closesLoop,
  MAX_SPACE_ELEMENTS, MAX_SPACE_ELEMENTS_LIMIT, MAX_SPACE_BYTES, MAX_SPACE_LAYOUTS, MAX_SPACE_OPTIONS_BYTES, MAX_SPACE_SIZE, MAX_SPACE_COORD,
} from './model.ts'
export type {
  SpaceCorner, SpaceSide, SpaceAlign, SpaceLayer, SpaceAnchor, SpaceWindow, SpaceZone, SpaceControl, SpaceElement,
  SpacePage, SpaceInsets, SpaceSizes, SpaceProfile, SpaceRules,
} from './model.ts'
export * from './geometry.ts'
export * from './ops.ts'
export * from './kind.ts'
export * from './core.ts'
export * from './home.ts'
export * from './field.ts'
export * from './live.ts'
export * from './send.ts'
export * from './dom.ts'
