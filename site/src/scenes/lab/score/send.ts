/**
 * `plan` the X-ray view; the phone looks for the table. `press` a finger holds it. `lift` the view comes off as a card.
 * `drag` the edges light up. `cross` it goes over. `place` it stands on the real table. `walk`, `near` the phone goes
 * around, to the other side: it stays put. `back` it goes home the way it came.
 */
export const score = { beats: ['plan', 'press', 'lift', 'drag', 'cross', 'place', 'walk', 'near', 'back'], rest: 'walk', pace: 950, close: true }
