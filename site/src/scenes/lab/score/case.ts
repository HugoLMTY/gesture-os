// The score of CaseScene.vue: here, not in the scene, so the page knows it before the scene is fetched.
// `short` the board sticks out, in red. `hover` the pointer finds the Fit button of the dock. `click` one click, and the
// mouse is let go. `grow`, `more` Foundry stretches the case by itself. `fit` all in, a snap. `close` the lid settles,
// the pointer goes to Print. `print` a click, the file crosses to the printer. `layers` it grows, yellow. `done`.
// `reset` taken off the bed, and the next one is too short again.
export const score = { beats: ['short', 'hover', 'click', 'grow', 'more', 'fit', 'close', 'print', 'layers', 'done', 'reset'], rest: 'grow', pace: 950, close: true }
