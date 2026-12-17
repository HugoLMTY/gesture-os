// gesture-os/space: the model of a free page, the `space` kind of page of gesture-os/home. Windows of applications, zones of
// layout taken out of their window and controls of the page, placed in pixels and anchored to the page, the view or
// another element: the types, the reader that cleans any JSON, the geometry (anchors, resolution into rectangles,
// adaptation to a screen profile, separation, the magnet), the pure operations, the ceilings of what runs and the hooks
// for `HomeRules.kinds`. No DOM, no component, no state: the controller and the rendering come in later releases.
//
// EXPERIMENTAL: this module is new and its API may change before gesture-os 0.8.0.
export {
  SPACE_PROFILES, resolveSpaceProfile, checkSpaceProfile, spaceProfileFor,
  emptySpace, sanitizeSpace, sameSpace, layoutOf, hasOwnLayout,
  sizesOf, clampWindowSize, parseAnchor, fallbackAnchor, closesLoop,
  MAX_SPACE_ELEMENTS, MAX_SPACE_ELEMENTS_LIMIT, MAX_SPACE_BYTES, MAX_SPACE_LAYOUTS, MAX_SPACE_OPTIONS_BYTES, MAX_SPACE_SIZE, MAX_SPACE_COORD,
} from './model.ts'
export type {
  SpaceCorner, SpaceSide, SpaceAlign, SpaceLayer, SpaceAnchor, SpaceWindow, SpaceZone, SpaceControl, SpaceElement,
  SpacePage, SpaceSizes, SpaceProfile, SpaceRules,
} from './model.ts'
export * from './geometry.ts'
export * from './ops.ts'
export * from './kind.ts'
